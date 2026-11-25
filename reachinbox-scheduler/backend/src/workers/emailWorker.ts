
import { Worker, DelayedError } from 'bullmq';
import { connection } from '../config/redis';
import { prisma } from '../config/db';
import { sendEmail } from '../services/mailer';
import { sendSlackNotification } from '../services/slackNotifier';
import { indexEmail } from "../services/emailIndexer";

const concurrency = Number(process.env.WORKER_CONCURRENCY || 5);

// Atomic Redis rate limiter:
// 1. Enforces a rolling one-hour limit per sender.
// 2. Enforces minimum time between sends.
// 3. Shares limits across all workers.
const rateLimitScript = `
local now = tonumber(ARGV[1])
local hourlyLimit = tonumber(ARGV[2])
local delayMs = tonumber(ARGV[3])
local emailId = ARGV[4]

local windowStart = now - 3600000

redis.call('ZREMRANGEBYSCORE', KEYS[1], '-inf', windowStart)

local count = redis.call('ZCARD', KEYS[1])
local waitMs = 0

if count >= hourlyLimit then
    local oldest = redis.call('ZRANGE', KEYS[1], 0, 0, 'WITHSCORES')
    if oldest[2] then
        local hourlyWait = tonumber(oldest[2]) + 3600000 - now
        if hourlyWait > waitMs then
            waitMs = hourlyWait
        end
    end
end

local lastSend = redis.call('GET', KEYS[2])

if lastSend then
    local delayWait = tonumber(lastSend) + delayMs - now
    if delayWait > waitMs then
        waitMs = delayWait
    end
end

if waitMs > 0 then
    return math.ceil(waitMs)
end

redis.call('ZADD', KEYS[1], now, emailId)
redis.call('PEXPIRE', KEYS[1], 3600000)
redis.call('SET', KEYS[2], now, 'PX', 3600000)

return 0
`;

export const emailWorker = new Worker(
  'email-queue',
  async (job) => {
    const { emailId, senderId, hourlyLimit, delaySeconds } = job.data;

    const email = await prisma.email.findUnique({
      where: { id: emailId },
      include: { sender: true },
    });

    if (!email) {
      throw new Error(`Email not found: ${emailId}`);
    }

    if (email.status === 'SENT') {
      return { success: true, skipped: true };
    }

    const effectiveSenderId = senderId || email.senderId;
    const effectiveHourlyLimit = Number(
      hourlyLimit || email.sender.hourlyLimit || 100
    );
    const effectiveDelayMs = Number(delaySeconds || 2) * 1000;

    if (
      !Number.isInteger(effectiveHourlyLimit) ||
      effectiveHourlyLimit < 1 ||
      !Number.isFinite(effectiveDelayMs) ||
      effectiveDelayMs < 1000
    ) {
      throw new Error('Invalid email rate-limit settings.');
    }

    const hourlyKey = `reachinbox:rate:${effectiveSenderId}:hourly`;
    const delayKey = `reachinbox:rate:${effectiveSenderId}:last-send`;

    // Reserve a sending slot atomically in Redis.
    const waitMs = Number(
      await connection.eval(
        rateLimitScript,
        2,
        hourlyKey,
        delayKey,
        Date.now().toString(),
        effectiveHourlyLimit.toString(),
        effectiveDelayMs.toString(),
        emailId
      )
    );

    // If a limit is reached, put the job back into the delayed queue.
    if (waitMs > 0) {
      const nextAttempt = Date.now() + waitMs;

      console.log(
        `Rate limit reached for ${email.sender.email}. ` +
        `Rescheduling email ${emailId} in ${Math.ceil(waitMs / 1000)} seconds.`
      );
      await sendSlackNotification(
  `Sender: ${email.sender.email}\n` +
  `Recipient: ${email.recipient}\n` +
  `Email ID: ${emailId}\n` +
  `Rescheduled in: ${Math.ceil(waitMs / 1000)} seconds`
);

      if (!job.token) {
        throw new Error('Missing BullMQ job lock token.');
      }

      await job.moveToDelayed(nextAttempt, job.token);

      throw new DelayedError();
    }

    await prisma.email.update({
      where: { id: emailId },
      data: { status: 'PROCESSING' },
    });

    try {
      const info = await sendEmail(
        email.recipient,
        email.subject,
        email.body
      );

      const updatedEmail = await prisma.email.update({
  where: { id: emailId },
  data: {
    status: 'SENT',
    sentAt: new Date(),
  },
});

await indexEmail({
  ...updatedEmail,
  status: 'SENT',
});

      return {
        success: true,
        messageId: info.messageId,
      };
    } catch (error) {
      const maxAttempts = Number(job.opts.attempts || 1);
      const finalAttempt = job.attemptsMade + 1 >= maxAttempts;

      await prisma.email.update({
        where: { id: emailId },
        data: {
          status: finalAttempt ? 'FAILED' : 'SCHEDULED',
        },
      });

      throw error;
    }
  },
  {
    connection,
    concurrency,
  }
);

emailWorker.on('completed', (job) => {
  console.log(`Email job completed: ${job.id}`);
});

emailWorker.on('failed', (job, error) => {
  console.error(`Email job failed: ${job?.id}`, error.message);
});

console.log(`Email worker concurrency: ${concurrency}`);
