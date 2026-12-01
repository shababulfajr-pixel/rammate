const { db, sanitizeUser, getUserById } = require('./db');
const { sendPushToUser } = require('./push');

const REDIS_CHANNEL = 'rammate:events';

const CODENAME_PREFIXES = [
  'นักสู้ตึก KLB',
  'สายคาเฟ่หน้าม.',
  'เด็กหอหัวหมาก',
  'สายชิลบางนา',
  'เด็กหอสมุดกลาง',
  'สายตลาดนัด กกท.',
  'คนตื่นสายรามคำแหง',
  'สายหมาล่าซอย 24',
  'นักอ่านชีทหน้าราม',
  'สายชาไข่มุกราม 2',
];

function randomCodename() {
  const prefix = CODENAME_PREFIXES[Math.floor(Math.random() * CODENAME_PREFIXES.length)];
  const num = Math.floor(100 + Math.random() * 899);
  return `${prefix} #${num}`;
}

async function isBlockedPair(u1, u2) {
  const row = await db.get(
    'SELECT 1 as ok FROM blocks WHERE (blocker_id = ? AND blocked_id = ?) OR (blocker_id = ? AND blocked_id = ?) LIMIT 1',
    [u1, u2, u2, u1]
  );
  return Boolean(row);
}

async function hasMatchedBefore(u1, u2) {
  const row = await db.get(
    `SELECT 1 as ok FROM rooms
     WHERE (user1_id = ? AND user2_id = ?) OR (user1_id = ? AND user2_id = ?)
     LIMIT 1`,
    [u1, u2, u2, u1]
  );
  return Boolean(row);
}

async function formatRoomForUser(room, currentUserId, onlineUserIds = new Set()) {
  const isUser1 = Number(room.user1_id) === Number(currentUserId);
  const partnerId = isUser1 ? Number(room.user2_id) : Number(room.user1_id);
  const partnerRow = await getUserById(partnerId);
  const partnerFull = sanitizeUser(partnerRow);
  const isBlindLocked = room.type === 'blind' && !room.is_revealed;

  const myCodename = isUser1 ? room.user1_codename : room.user2_codename;
  const partnerCodename = isUser1 ? room.user2_codename : room.user1_codename;
  const myRevealed = Boolean(isUser1 ? room.user1_revealed : room.user2_revealed);
  const partnerRevealed = Boolean(isUser1 ? room.user2_revealed : room.user1_revealed);

  const lastMsg = await db.get(
    'SELECT id, sender_id, content, msg_type, created_at FROM messages WHERE room_id = ? ORDER BY id DESC LIMIT 1',
    [room.id]
  );

  const partner = isBlindLocked
    ? {
        id: partnerFull.id,
        codename: partnerCodename || 'ปริศนา ม.ราม',
        nickname: partnerCodename || 'ปริศนา ม.ราม',
        campus: partnerFull.campus,
        intent: partnerFull.intent,
        interests: partnerFull.interests.slice(0, 3),
        avatar: partnerFull.avatar,
        is_verified: partnerFull.is_verified,
        is_hidden: true,
        is_online: onlineUserIds.has(partnerFull.id),
      }
    : {
        ...partnerFull,
        codename: partnerCodename,
        is_hidden: false,
        is_online: onlineUserIds.has(partnerFull.id),
      };

  return {
    id: Number(room.id),
    type: room.type,
    blind_mode: room.blind_mode,
    status: room.status,
    is_revealed: Boolean(room.is_revealed),
    is_blind_locked: isBlindLocked,
    my_codename: myCodename,
    my_revealed: myRevealed,
    partner_revealed: partnerRevealed,
    partner,
    last_message: lastMsg || null,
    created_at: room.created_at,
    updated_at: room.updated_at,
  };
}

class RealtimeHub {
  constructor() {
    this.clients = new Map(); // userId -> Set<WebSocket>
    this.blindQueue = new Map(); // userId -> { userId, mode, campus, joinedAt }
    this.redisPub = null;
    this.redisSub = null;
    this.redisEnabled = false;
    this.presenceDirty = false;
    this.presenceTimer = null;
  }

  async initRedis() {
    if (!process.env.REDIS_URL) return;
    try {
      const Redis = require('ioredis');
      this.redisPub = new Redis(process.env.REDIS_URL, { maxRetriesPerRequest: 3 });
      this.redisSub = new Redis(process.env.REDIS_URL, { maxRetriesPerRequest: 3 });
      await this.redisSub.subscribe(REDIS_CHANNEL);
      this.redisSub.on('message', (_channel, raw) => {
        try {
          const evt = JSON.parse(raw);
          if (evt.scope === 'user') {
            this.deliverLocalUser(evt.userId, evt.payload);
          } else if (evt.scope === 'all') {
            this.deliverLocalAll(evt.payload);
          } else if (evt.scope === 'kick') {
            this.disconnectLocalUser(evt.userId, evt.reason);
          }
        } catch {}
      });
      this.redisEnabled = true;
      console.log('[Realtime] Redis Pub/Sub enabled for multi-node scaling');
    } catch (err) {
      console.warn('[Realtime] Redis connection failed, falling back to single-node memory hub:', err.message);
      this.redisEnabled = false;
    }
  }

  startTimers(wss) {
    this.heartbeatTimer = setInterval(() => {
      wss.clients.forEach((ws) => {
        if (ws.isAlive === false) return ws.terminate();
        ws.isAlive = false;
        ws.ping();
      });
    }, 30000);

    this.presenceTimer = setInterval(() => {
      if (!this.presenceDirty) return;
      this.presenceDirty = false;
      this.deliverLocalAll({
        type: 'presence',
        online_count: this.getOnlineCount(),
        queue_count: this.blindQueue.size,
      });
    }, 4000);
  }

  async shutdown() {
    clearInterval(this.heartbeatTimer);
    clearInterval(this.presenceTimer);
    this.blindQueue.clear();
    if (this.redisPub) await this.redisPub.quit().catch(() => {});
    if (this.redisSub) await this.redisSub.quit().catch(() => {});
  }

  getOnlineUserIds() {
    return new Set(this.clients.keys());
  }

  getOnlineCount() {
    return this.clients.size;
  }

  getSocketCount() {
    let total = 0;
    for (const set of this.clients.values()) total += set.size;
    return total;
  }

  addClient(userId, ws) {
    const uid = Number(userId);
    if (!this.clients.has(uid)) this.clients.set(uid, new Set());
    this.clients.get(uid).add(ws);
    this.presenceDirty = true;

    if (ws.readyState === 1) {
      ws.send(
        JSON.stringify({
          type: 'presence',
          online_count: this.getOnlineCount(),
          queue_count: this.blindQueue.size,
        })
      );
    }
  }

  removeClient(userId, ws) {
    const uid = Number(userId);
    const set = this.clients.get(uid);
    if (set) {
      set.delete(ws);
      if (set.size === 0) {
        this.clients.delete(uid);
        this.leaveBlindQueue(uid);
      }
    }
    this.presenceDirty = true;
  }

  deliverLocalUser(userId, payload) {
    const set = this.clients.get(Number(userId));
    if (!set) return;
    const raw = JSON.stringify(payload);
    for (const ws of set) {
      if (ws.readyState === 1) ws.send(raw);
    }
  }

  deliverLocalAll(payload) {
    const raw = JSON.stringify(payload);
    for (const set of this.clients.values()) {
      for (const ws of set) {
        if (ws.readyState === 1) ws.send(raw);
      }
    }
  }

  disconnectLocalUser(userId, reason) {
    const set = this.clients.get(Number(userId));
    if (!set) return;
    const raw = JSON.stringify({ type: 'account_banned', reason: reason || 'บัญชีของคุณถูกระงับการใช้งานโดยแอดมิน' });
    for (const ws of set) {
      if (ws.readyState === 1) {
        ws.send(raw);
        ws.close(4003, 'Banned');
      }
    }
    this.clients.delete(Number(userId));
    this.leaveBlindQueue(Number(userId));
  }

  sendToUser(userId, payload) {
    if (this.redisEnabled && this.redisPub) {
      this.redisPub.publish(REDIS_CHANNEL, JSON.stringify({ scope: 'user', userId: Number(userId), payload }));
    } else {
      this.deliverLocalUser(userId, payload);
    }
  }

  broadcastAll(payload) {
    if (this.redisEnabled && this.redisPub) {
      this.redisPub.publish(REDIS_CHANNEL, JSON.stringify({ scope: 'all', payload }));
    } else {
      this.deliverLocalAll(payload);
    }
  }

  forceDisconnectUser(userId, reason) {
    if (this.redisEnabled && this.redisPub) {
      this.redisPub.publish(REDIS_CHANNEL, JSON.stringify({ scope: 'kick', userId: Number(userId), reason }));
    } else {
      this.disconnectLocalUser(userId, reason);
    }
  }

  // Real users only — no bots and NO repeat matches!
  async joinBlindQueue(userId, { mode = 'all', campus = 'all' } = {}) {
    const uid = Number(userId);
    this.leaveBlindQueue(uid);

    for (const [otherId, entry] of this.blindQueue.entries()) {
      if (otherId === uid) continue;
      const modeOk = mode === 'all' || entry.mode === 'all' || mode === entry.mode;
      const campusOk = campus === 'all' || entry.campus === 'all' || campus === entry.campus;
      if (!modeOk || !campusOk) continue;
      if (await isBlockedPair(uid, otherId)) continue;
      if (await hasMatchedBefore(uid, otherId)) continue;

      this.leaveBlindQueue(otherId);
      const room = await this.createBlindRoom(uid, otherId, mode === 'all' ? entry.mode : mode);
      await this.notifyBlindMatch(room);
      return { status: 'matched', roomId: room.id, queue_count: this.blindQueue.size };
    }

    this.blindQueue.set(uid, { userId: uid, mode, campus, joinedAt: Date.now() });
    this.presenceDirty = true;
    return { status: 'queued', queue_count: this.blindQueue.size };
  }

  leaveBlindQueue(userId) {
    const uid = Number(userId);
    if (this.blindQueue.delete(uid)) {
      this.presenceDirty = true;
    }
  }

  async createBlindRoom(user1Id, user2Id, blindMode) {
    const c1 = randomCodename();
    let c2 = randomCodename();
    if (c2 === c1) c2 = `${c2}B`;
    const now = new Date().toISOString();

    const roomId = await db.insert(
      `INSERT INTO rooms (type, blind_mode, user1_id, user2_id, user1_codename, user2_codename, user1_revealed, user2_revealed, is_revealed, status, created_at, updated_at)
       VALUES ('blind', ?, ?, ?, ?, ?, 0, 0, 0, 'active', ?, ?)`,
      [blindMode || 'all', user1Id, user2Id, c1, c2, now, now]
    );

    await db.insert(
      `INSERT INTO messages (room_id, sender_id, content, msg_type, created_at)
       VALUES (?, ?, ?, 'system', ?)`,
      [
        roomId,
        user1Id,
        'จับคู่สุ่มแชทสำเร็จ! ตอนนี้ทั้งคู่จะเห็นแค่อวตาร์และโค้ดเนม คุยกันให้คลิกแล้วค่อยกด "ขอเปิดโปรไฟล์" เพื่อปลดล็อกตัวตนจริงนะ 🎭',
        now,
      ]
    );

    return db.get('SELECT * FROM rooms WHERE id = ?', [roomId]);
  }

  async notifyBlindMatch(room) {
    const online = this.getOnlineUserIds();
    const r1 = await formatRoomForUser(room, room.user1_id, online);
    const r2 = await formatRoomForUser(room, room.user2_id, online);

    this.sendToUser(room.user1_id, { type: 'blind_matched', room: r1 });
    this.sendToUser(room.user2_id, { type: 'blind_matched', room: r2 });

    sendPushToUser(room.user1_id, {
      title: '🎭 จับคู่ Blind Chat สำเร็จ!',
      body: `พบกับ ${r1.partner.nickname} แตะเพื่อเริ่มแชทเลย`,
      url: `/?room=${room.id}`,
      tag: `rammate-room-${room.id}`,
      roomId: room.id,
    });
    sendPushToUser(room.user2_id, {
      title: '🎭 จับคู่ Blind Chat สำเร็จ!',
      body: `พบกับ ${r2.partner.nickname} แตะเพื่อเริ่มแชทเลย`,
      url: `/?room=${room.id}`,
      tag: `rammate-room-${room.id}`,
      roomId: room.id,
    });
  }

  async emitMessage(room, message) {
    const online = this.getOnlineUserIds();
    for (const uid of [Number(room.user1_id), Number(room.user2_id)]) {
      this.sendToUser(uid, {
        type: 'new_message',
        room_id: Number(room.id),
        message,
        room: await formatRoomForUser(room, uid, online),
      });
    }
  }

  emitTyping(room, fromUserId, isTyping) {
    const targetId = Number(room.user1_id) === Number(fromUserId) ? Number(room.user2_id) : Number(room.user1_id);
    this.sendToUser(targetId, {
      type: 'typing',
      room_id: Number(room.id),
      user_id: Number(fromUserId),
      is_typing: Boolean(isTyping),
    });
  }

  async emitRoomUpdate(room, eventType = 'room_updated') {
    const online = this.getOnlineUserIds();
    for (const uid of [Number(room.user1_id), Number(room.user2_id)]) {
      this.sendToUser(uid, {
        type: eventType,
        room: await formatRoomForUser(room, uid, online),
      });
    }
  }
}

const hub = new RealtimeHub();

module.exports = {
  hub,
  formatRoomForUser,
  isBlockedPair,
  hasMatchedBefore,
};
