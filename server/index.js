require('dotenv').config();
const http = require('http');
const path = require('path');
const express = require('express');
const cookieParser = require('cookie-parser');
const helmet = require('helmet');
const compression = require('compression');
const rateLimit = require('express-rate-limit');
const { WebSocketServer } = require('ws');

const { initDatabase, getUserById, db, DB_ENGINE } = require('./db');
const { COOKIE_NAME, verifySession, parseCookiesFromHeader } = require('./auth');
const { hub } = require('./realtime');

const authRoutes = require('./routes/auth');
const profileRoutes = require('./routes/profile');
const communityRoutes = require('./routes/community');
const chatRoutes = require('./routes/chat');
const adminRoutes = require('./routes/admin');

const app = express();
const PORT = Number(process.env.PORT) || 3000;

// Behind reverse proxies (Render, Railway, Fly.io, Cloudflare, Nginx)
app.set('trust proxy', 1);

// Security headers & gzip compression for fast mobile loading
app.use(
  helmet({
    contentSecurityPolicy: false, // Allows Google Fonts & inline SVG cleanly
    crossOriginEmbedderPolicy: false,
  })
);
app.use(compression());
app.use(express.json({ limit: '512kb' }));
app.use(cookieParser());

// Rate limiters tuned for 5,000++ concurrent users (per-IP protection against abuse)
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: Number(process.env.AUTH_RATE_LIMIT) || 40,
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
app.use(async (req, res, next) => {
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

// Health & readiness probe (for Docker / Kubernetes / Render / Railway)
app.get('/api/health', (req, res) => {
  res.json({
    ok: true,
    engine: DB_ENGINE,
    redis: hub.redisEnabled,
    online_count: hub.getOnlineCount(),
    sockets: hub.getSocketCount(),
    queue_count: hub.blindQueue.size,
    uptime: Math.floor(process.uptime()),
  });
});

// API routes
app.use('/api/auth', authRoutes);
app.use('/api', profileRoutes);
app.use('/api', communityRoutes);
app.use('/api', chatRoutes);
app.use('/api/admin', adminRoutes);

// Static frontend with caching headers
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

const server = http.createServer(app);
server.keepAliveTimeout = 65000;
server.headersTimeout = 66000;

// WebSocket Server engineered for 5,000++ concurrent connections
const wss = new WebSocketServer({
  server,
  path: '/ws',
  maxPayload: 16 * 1024, // 16KB cap per WS frame prevents memory DoS
  perMessageDeflate: false, // Disabled for much lower RAM per socket at 5,000+ connections!
});

wss.on('connection', async (ws, req) => {
  try {
    const cookies = parseCookiesFromHeader(req.headers.cookie);
    const uid = verifySession(cookies[COOKIE_NAME]);
    if (!uid) {
      ws.close(4001, 'Unauthorized');
      return;
    }
    const user = await getUserById(uid);
    if (!user || user.is_banned) {
      ws.close(4003, 'Forbidden');
      return;
    }

    ws.isAlive = true;
    ws.on('pong', () => {
      ws.isAlive = true;
    });

    // Per-socket sliding window anti-spam (max 25 WS events per 10s)
    let eventCount = 0;
    let windowStart = Date.now();

    hub.addClient(uid, ws);

    ws.on('message', async (raw) => {
      const now = Date.now();
      if (now - windowStart > 10000) {
        windowStart = now;
        eventCount = 0;
      }
      if (++eventCount > 25) return;

      try {
        const data = JSON.parse(String(raw));
        if (data.type === 'blind_join') {
          const result = await hub.joinBlindQueue(uid, {
            mode: data.mode || 'all',
            campus: data.campus || 'all',
          });
          if (ws.readyState === 1) {
            ws.send(JSON.stringify({ type: 'blind_queue_status', ...result }));
          }
        } else if (data.type === 'blind_leave') {
          hub.leaveBlindQueue(uid);
          if (ws.readyState === 1) {
            ws.send(JSON.stringify({ type: 'blind_queue_status', status: 'idle' }));
          }
        } else if (data.type === 'typing' && data.room_id) {
          const room = await db.get('SELECT * FROM rooms WHERE id = ?', [Number(data.room_id)]);
          if (room && (Number(room.user1_id) === uid || Number(room.user2_id) === uid)) {
            hub.emitTyping(room, uid, Boolean(data.is_typing));
          }
        }
      } catch {}
    });

    ws.on('close', () => {
      hub.removeClient(uid, ws);
    });
  } catch (err) {
    console.error('WS connection error:', err);
    ws.close(1011, 'Internal error');
  }
});

async function start() {
  await initDatabase();
  await hub.initRedis();
  hub.startTimers(wss);

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`[RamMate v2.0] Server ready on http://0.0.0.0:${PORT} (DB: ${DB_ENGINE}, Redis: ${hub.redisEnabled})`);
  });
}

async function shutdown(signal) {
  console.log(`[RamMate] Received ${signal}, shutting down gracefully...`);
  wss.clients.forEach((ws) => ws.close(1001, 'Server restarting'));
  await hub.shutdown();
  server.close(async () => {
    await db.close();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 5000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

start().catch((err) => {
  console.error('[RamMate] Fatal startup error:', err);
  process.exit(1);
});
