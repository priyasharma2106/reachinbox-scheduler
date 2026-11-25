
import { Router } from 'express';
import { randomUUID } from 'crypto';
import { prisma } from '../config/db';
import { emailQueue } from '../queues/emailQueue';
import { indexEmail } from '../services/emailIndexer';

const router = Router();

router.post('/schedule', async (req, res) => {
  try {
    const {
      recipient,
      recipients,
      subject,
      body,
      scheduledAt,
      senderEmail,
      delaySeconds = 2,
      hourlyLimit = 100,
    } = req.body;

    const addressList: string[] = recipients
      ? recipients
      : recipient
        ? [recipient]
        : [];

    if (
      !addressList.length ||
      !subject?.trim() ||
      !body?.trim() ||
      !scheduledAt ||
      !senderEmail?.trim()
    ) {
      return res.status(400).json({
        error: 'Recipients, subject, body, scheduledAt and senderEmail are required.',
      });
    }

    if (
      !Number.isInteger(delaySeconds) ||
      delaySeconds < 1 ||
      !Number.isInteger(hourlyLimit) ||
      hourlyLimit < 1
    ) {
      return res.status(400).json({
        error: 'Delay and hourly limit must be positive whole numbers.',
      });
    }

    const scheduleDate = new Date(scheduledAt);

    if (
      Number.isNaN(scheduleDate.getTime()) ||
      scheduleDate.getTime() <= Date.now()
    ) {
      return res.status(400).json({
        error: 'Please provide a valid future scheduledAt date.',
      });
    }

    if (
      addressList.some(
        (address) =>
          typeof address !== 'string' ||
          !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address.trim())
      )
    ) {
      return res.status(400).json({
        error: 'One or more recipient email addresses are invalid.',
      });
    }

    const uniqueAddresses = [
      ...new Set(addressList.map((address) => address.trim())),
    ];

    const user = await prisma.user.upsert({
      where: { email: senderEmail.trim() },
      update: {},
      create: {
        email: senderEmail.trim(),
        name: senderEmail.split('@')[0],
      },
    });

    const sender = await prisma.sender.upsert({
      where: { email: senderEmail.trim() },
      update: {
        hourlyLimit,
      },
      create: {
        email: senderEmail.trim(),
        userId: user.id,
        hourlyLimit,
      },
    });

    const createdEmails = [];

    for (let index = 0; index < uniqueAddresses.length; index++) {
      const address = uniqueAddresses[index];

      // Spread recipients according to the configured delay.
      const emailScheduledAt = new Date(
        scheduleDate.getTime() + index * delaySeconds * 1000
      );

      const email = await prisma.email.create({
        data: {
          recipient: address,
          subject: subject.trim(),
          body,
          scheduledAt: emailScheduledAt,
          senderId: sender.id,
          idempotencyKey: randomUUID(),
        },
      });

      try {
        await emailQueue.add(
          'send-email',
          {
            emailId: email.id,
            senderId: sender.id,
            hourlyLimit,
            delaySeconds,
          },
          {
            jobId: email.id,
            delay: Math.max(
              0,
              emailScheduledAt.getTime() - Date.now()
            ),
          }
        );
      } catch (queueError) {
        await prisma.email.delete({
          where: { id: email.id },
        });
        throw queueError;
      }
            await indexEmail({
        ...email,
        status: 'SCHEDULED',
      });

      createdEmails.push(email);
    }

    return res.status(201).json({
      message: 'Emails scheduled successfully',
      count: createdEmails.length,
      delaySeconds,
      hourlyLimit,
      emails: createdEmails,
    });
  } catch (error) {
    console.error('Scheduling error:', error);

    return res.status(500).json({
      error: 'Could not schedule emails.',
    });
  }
});

router.get('/', async (_req, res) => {
  try {
    const emails = await prisma.email.findMany({
      orderBy: { createdAt: 'desc' },
      include: { sender: true },
    });

    return res.json(emails);
  } catch (error) {
    console.error('Fetch emails error:', error);

    return res.status(500).json({
      error: 'Could not fetch emails.',
    });
  }
});

export default router;
