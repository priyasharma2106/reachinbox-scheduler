
import { Router } from 'express';
import { googleClient } from '../config/google';
import { prisma } from '../config/db';

const router = Router();

const FRONTEND_URL = 'http://localhost:5173';

// Start Google login
router.get('/google', (_req, res) => {
  const url = googleClient.generateAuthUrl({
    access_type: 'online',
    scope: ['openid', 'email', 'profile'],
    prompt: 'select_account',
  });

  res.redirect(url);
});

// Google redirects here after login
router.get('/google/callback', async (req, res) => {
  try {
    const code = req.query.code;

    if (typeof code !== 'string') {
      return res.status(400).send('Google authorization code missing.');
    }

    const { tokens } = await googleClient.getToken(code);
    googleClient.setCredentials(tokens);

    if (!tokens.id_token) {
      return res.status(401).send('Google ID token missing.');
    }

    const ticket = await googleClient.verifyIdToken({
      idToken: tokens.id_token,
      audience: process.env.GOOGLE_CLIENT_ID,
    });

    const profile = ticket.getPayload();

    if (!profile?.email || !profile.email_verified) {
      return res.status(401).send('Google email is not verified.');
    }

    const user = await prisma.user.upsert({
      where: { email: profile.email },
      update: {
        name: profile.name || profile.email,
        avatar: profile.picture || null,
      },
      create: {
        name: profile.name || profile.email,
        email: profile.email,
        avatar: profile.picture || null,
      },
    });

    req.session.userId = user.id;

    return res.redirect(`${FRONTEND_URL}/?login=success`);
  } catch (error) {
    console.error('Google authentication error:', error);
    return res.redirect(`${FRONTEND_URL}/?login=failed`);
  }
});

// Get logged-in user
router.get('/me', async (req, res) => {
  try {
    if (!req.session.userId) {
      return res.status(401).json({ error: 'Not authenticated' });
    }

    const user = await prisma.user.findUnique({
      where: { id: req.session.userId },
      select: {
        id: true,
        name: true,
        email: true,
        avatar: true,
      },
    });

    if (!user) {
      return res.status(401).json({ error: 'User not found' });
    }

    return res.json(user);
  } catch (error) {
    console.error('Profile error:', error);
    return res.status(500).json({ error: 'Could not fetch profile' });
  }
});

// Logout
router.post('/logout', (req, res) => {
  req.session.destroy((error) => {
    if (error) {
      return res.status(500).json({ error: 'Logout failed' });
    }

    res.clearCookie('connect.sid');
    return res.json({ message: 'Logged out successfully' });
  });
});

export default router;
