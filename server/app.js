require('dotenv').config();
const path = require('path');
const express = require('express');
const cookieParser = require('cookie-parser');
const helmet = require('helmet');
const compression = require('compression');
const rateLimit = require('express-rate-limit');

const { initDatabase, getUserById, DB_ENGINE } = require('./db');
const { COOKIE_NAME, verifySession } = require('./auth');
const { hub } = require('./realtime');

const authRoutes = require('./routes/auth');
const profileRoutes = require('./routes/profile');
const communityRoutes = require('./routes/community');
const chatRoutes = require('./routes/chat');
const adminRoutes = require('./routes/admin');
const pushRoutes = require('./routes/push');

const app = express();

// Behind reverse proxies (Vercel, Render, Railway, Fly.io, Cloudflare, Nginx)
app.set('trust proxy', 1);

app.use(
  helmet({
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false,
  })
);
app.use(compression());
app.use(express.json({ limit: '512kb' }));
app.use(cookieParser());

// Ensure database is initialized lazily (essential for Vercel serverless cold starts)
app.use('/api', async (req, res, next) => {
  try {
    await initDatabase();
    next();
  } catch (err) {
    console.error('[DB] Lazy init error:', err);
    res.status(500).json({ error: 'ไม่สามารถเชื่อมต่อฐานข้อมูลได้' });
  }
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: Number(process.env.AUTH_RATE_LIMIT) || 50,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'ทำรายการถี่เกินไป กรุณารอสักครู่แล้วลองใหม่' },
});

const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: Number(process.env.API_RATE_LIMIT) || 240,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'คำขอมากเกินไป กรุณารอสักครู่' },
});

app.use('/api/auth/login', authLimiter);
app.use('/api/auth/register', authLimiter);
app.use('/api', apiLimiter);

// Attach authenticated user from signed HttpOnly cookie
app.use('/api', async (req, res, next) => {
  try {
    const token = req.cookies && req.cookies[COOKIE_NAME];
    const uid = verifySession(token);
    if (uid) {
      const user = await getUserById(uid);
      if (user) req.user = user;
    }
  } catch (err) {
    console.error('Session lookup error:', err);
  }
  next();
});

app.get('/api/health', (req, res) => {
  res.json({
    ok: true,
    engine: DB_ENGINE,
    serverless: Boolean(process.env.VERCEL),
    redis: hub.redisEnabled,
    demo_admin_enabled: process.env.NODE_ENV !== 'production' || process.env.ALLOW_DEMO_ADMIN === 'true',
    online_count: hub.getOnlineCount(),
    sockets: hub.getSocketCount(),
    queue_count: hub.blindQueue.size,
    uptime: Math.floor(process.uptime()),
  });
});

app.use('/api/auth', authRoutes);
app.use('/api', profileRoutes);
app.use('/api', communityRoutes);
app.use('/api', chatRoutes);
app.use('/api', pushRoutes);
app.use('/api/admin', adminRoutes);

// Static frontend (served directly in Node/Docker/Render; Vercel also serves public/ via CDN)
const publicDir = path.join(__dirname, '..', 'public');
app.use(
  express.static(publicDir, {
    maxAge: process.env.NODE_ENV === 'production' ? '1d' : 0,
  })
);

app.get('/{*splat}', (req, res) => {
  if (req.path.startsWith('/api/')) {
    return res.status(404).json({ error: 'API endpoint not found' });
  }
  res.sendFile(path.join(publicDir, 'index.html'));
});

module.exports = { app };
