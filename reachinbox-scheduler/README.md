# ReachInbox – Email Scheduling Platform

A full-stack email scheduling application built using React, TypeScript, Node.js, Express, PostgreSQL, Redis and BullMQ.

## Features

- Google OAuth 2.0 authentication
- Email scheduling with configurable start time
- CSV/TXT recipient upload and email extraction
- Configurable delay between emails
- Hourly sending limits
- Persistent delayed jobs using BullMQ and Redis
- Worker concurrency configuration
- Redis-backed rate limiting and job rescheduling
- Ethereal SMTP email testing
- Elasticsearch email indexing
- Slack rate-limit notifications using Incoming Webhooks
- Bull Board queue monitoring
- Scheduled, sent and failed email dashboard

## Tech Stack

- Frontend: React, TypeScript, Vite
- Backend: Node.js, Express, TypeScript
- Database: PostgreSQL, Prisma
- Queue: BullMQ, Redis
- Authentication: Google OAuth 2.0
- Email: Nodemailer, Ethereal SMTP
- Search: Elasticsearch
- Monitoring: Bull Board
- Notifications: Slack Incoming Webhooks

## Run Locally

### Backend

```bash
cd backend
npm install
npx prisma generate
npx prisma migrate deploy
npm run dev
```

### Frontend

```bash
cd frontend
npm install
npm run dev
```

## Dashboard URLs

- Frontend: http://localhost:5173
- Backend: http://localhost:5000
- Bull Board: http://localhost:5000/admin/queues

## Scheduling Architecture

Email scheduling uses BullMQ delayed jobs backed by Redis. Workers process jobs when their delay expires. Jobs are persisted in Redis to support backend restarts.

**No cron jobs or cron libraries are used.**

## Email Testing

Ethereal SMTP is used for development email previews. It does not deliver messages to real recipient inboxes.

## Security

Configure environment variables locally. Never commit database credentials, Redis passwords, Google OAuth secrets or Slack webhook URLs.

Use production-ready session storage, HTTPS and SMTP configuration before deployment.