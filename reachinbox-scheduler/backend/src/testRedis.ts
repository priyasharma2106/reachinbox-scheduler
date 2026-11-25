import dotenv from 'dotenv';
import IORedis from 'ioredis';

dotenv.config();

const redis = new IORedis({
  host: process.env.REDIS_HOST,
  port: Number(process.env.REDIS_PORT || 6379),
  username: process.env.REDIS_USERNAME || 'default',
  password: process.env.REDIS_PASSWORD,
  tls: process.env.REDIS_TLS === 'true' ? {} : undefined,
  maxRetriesPerRequest: null,
});

async function testRedis() {
  try {
    const result = await redis.ping();
    console.log('Redis connection successful:', result);
  } catch (error) {
    console.error('Redis connection failed:', error);
  } finally {
    await redis.quit();
  }
}

testRedis();