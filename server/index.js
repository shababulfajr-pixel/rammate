require('dotenv').config();
const http = require('http');
const { WebSocketServer } = require('ws');

const { app } = require('./app');
const { initDatabase, getUserById, db, DB_ENGINE } = require('./db');
const { initPush } = require('./push');
const { COOKIE_NAME, verifySession, parseCookiesFromHeader } = require('./auth');
const { hub } = require('./realtime');

const PORT = Number(process.env.PORT) || 3000;

const server = http.createServer(app);
server.keepAliveTimeout = 65000;
server.headersTimeout = 66000;

// WebSocket Server engineered for 5,000++ concurrent connections
const wss = new WebSocketServer({
  server,
  path: '/ws',
  maxPayload: 16 * 1024,
  perMessageDeflate: false,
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
  await initPush();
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
