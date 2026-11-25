
import dotenv from 'dotenv';
dotenv.config();

import express from 'express';
import cors from 'cors';
import { createBullBoard } from '@bull-board/api';
import { ExpressAdapter } from '@bull-board/express';
import { BullMQAdapter } from '@bull-board/api/bullMQAdapter';

import emailRoutes from './routes/emailRoutes';
import { emailQueue } from './queues/emailQueue';
import { emailWorker } from './workers/emailWorker';
import session from 'express-session';
import authRoutes from './routes/authRoutes';

const app = express();

app.use(cors({
  origin: 'http://localhost:5173',
  credentials: true,
}));
app.use(express.json());
app.use(session({
  secret: process.env.SESSION_SECRET || 'reachinbox-local-session-secret',
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    secure: false,
    sameSite: 'lax',
    maxAge: 24 * 60 * 60 * 1000,
  },
}));

app.use('/api/auth', authRoutes);

app.get('/health', (_req, res) => {
  res.status(200).json({
    status: 'ReachInbox backend is running',
  });
});


app.use('/api/emails', emailRoutes);

// BullMQ monitoring dashboard
const serverAdapter = new ExpressAdapter();
serverAdapter.setBasePath('/admin/queues');

createBullBoard({
  queues: [new BullMQAdapter(emailQueue)],
  serverAdapter,
});

app.use('/admin/queues', serverAdapter.getRouter());

const PORT = Number(process.env.PORT || 5000);

app.listen(PORT, () => {
  console.log(`ReachInbox backend running at http://localhost:${PORT}`);
  console.log(`BullMQ dashboard: http://localhost:${PORT}/admin/queues`);
  console.log('Email worker started:', emailWorker.name);
});
