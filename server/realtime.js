const { db, sanitizeUser, getUserById } = require('./db');

const ENABLE_DEMO_PEERS = process.env.ENABLE_DEMO_PEERS !== 'false';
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
        is_online: onlineUserIds.has(partnerFull.id) || partnerFull.is_demo_peer,
      }
    : {
        ...partnerFull,
        codename: partnerCodename,
        is_hidden: false,
        is_online: onlineUserIds.has(partnerFull.id) || partnerFull.is_demo_peer,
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
    this.blindQueue = new Map(); // userId -> { userId, mode, campus, joinedAt, timer }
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
    // Heartbeat every 30s to clean zombie mobile sockets (critical for 5,000+ connections)
    this.heartbeatTimer = setInterval(() => {
      wss.clients.forEach((ws) => {
        if (ws.isAlive === false) return ws.terminate();
        ws.isAlive = false;
        ws.ping();
      });
    }, 30000);

    // Throttled presence broadcast every 4s (prevents O(N^2) broadcast storm at 5,000+ users)
    this.presenceTimer = setInterval(() => {
      if (!this.presenceDirty) return;
      this.presenceDirty = false;
      const payload = {
        type: 'presence',
        online_count: this.getOnlineCount(),
        queue_count: this.blindQueue.size,
      };
      this.deliverLocalAll(payload);
    }, 4000);
  }

  async shutdown() {
    clearInterval(this.heartbeatTimer);
    clearInterval(this.presenceTimer);
    for (const entry of this.blindQueue.values()) {
      if (entry.timer) clearTimeout(entry.timer);
    }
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

    // Immediately inform the newly connected client of current presence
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

  async joinBlindQueue(userId, { mode = 'all', campus = 'all' } = {}) {
    const uid = Number(userId);
    this.leaveBlindQueue(uid);

    // 1. Always match with another real online human first (excluding blocked pairs!)
    for (const [otherId, entry] of this.blindQueue.entries()) {
      if (otherId === uid) continue;
      const modeOk = mode === 'all' || entry.mode === 'all' || mode === entry.mode;
      const campusOk = campus === 'all' || entry.campus === 'all' || campus === entry.campus;
      if (!modeOk || !campusOk) continue;
      if (await isBlockedPair(uid, otherId)) continue;

      this.leaveBlindQueue(otherId);
      const room = await this.createBlindRoom(uid, otherId, mode === 'all' ? entry.mode : mode);
      await this.notifyBlindMatch(room, false);
      return { status: 'matched', roomId: room.id };
    }

    // 2. Enter queue; optionally fallback to demo RU peer only if ENABLE_DEMO_PEERS is true
    let timer = null;
    if (ENABLE_DEMO_PEERS) {
      timer = setTimeout(async () => {
        if (!this.blindQueue.has(uid)) return;
        this.blindQueue.delete(uid);
        this.presenceDirty = true;
        try {
          const room = await this.matchWithDemoPeer(uid, { mode, campus });
          if (room) {
            await this.notifyBlindMatch(room, true);
          } else {
            this.sendToUser(uid, {
              type: 'blind_timeout',
              message: 'ยังไม่มีคู่สุ่มว่างในขณะนี้ ลองกดสุ่มใหม่อีกครั้งนะ',
            });
          }
        } catch (err) {
          console.error('Demo match error:', err);
        }
      }, 2400);
    }

    this.blindQueue.set(uid, { userId: uid, mode, campus, joinedAt: Date.now(), timer });
    this.presenceDirty = true;
    return { status: 'queued', queue_count: this.blindQueue.size };
  }

  leaveBlindQueue(userId) {
    const uid = Number(userId);
    const entry = this.blindQueue.get(uid);
    if (entry) {
      if (entry.timer) clearTimeout(entry.timer);
      this.blindQueue.delete(uid);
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

  async matchWithDemoPeer(userId, { mode, campus }) {
    const peers = await db.all('SELECT * FROM users WHERE is_demo_peer = 1 AND is_banned = 0 AND id != ?', [userId]);
    if (!peers.length) return null;

    const activeRows = await db.all(
      `SELECT CASE WHEN user1_id = ? THEN user2_id ELSE user1_id END as pid
       FROM rooms WHERE type = 'blind' AND is_revealed = 0 AND status = 'active' AND (user1_id = ? OR user2_id = ?)`,
      [userId, userId, userId]
    );
    const activeSet = new Set(activeRows.map((r) => Number(r.pid)));

    const unblocked = [];
    for (const p of peers) {
      if (!(await isBlockedPair(userId, p.id))) unblocked.push(p);
    }
    if (!unblocked.length) return null;

    let candidates = unblocked.filter((p) => !activeSet.has(Number(p.id)));
    if (!candidates.length) candidates = unblocked;

    const scored = candidates.map((p) => {
      let score = Math.random() * 2;
      if (campus !== 'all' && p.campus === campus) score += 4;
      if (mode !== 'all' && (p.intent === mode || p.intent === 'all')) score += 3;
      return { peer: p, score };
    });
    scored.sort((a, b) => b.score - a.score);
    return this.createBlindRoom(userId, Number(scored[0].peer.id), mode);
  }

  async notifyBlindMatch(room, isDemoPeer = false) {
    const online = this.getOnlineUserIds();
    this.sendToUser(room.user1_id, {
      type: 'blind_matched',
      room: await formatRoomForUser(room, room.user1_id, online),
    });
    this.sendToUser(room.user2_id, {
      type: 'blind_matched',
      room: await formatRoomForUser(room, room.user2_id, online),
    });

    if (isDemoPeer) {
      const peer = await getUserById(room.user2_id);
      const openers = [
        `เฮลโหลลล! ได้จับคู่กันแล้ว อวตาร์น่ารักดีนะ อยู่${peer.campus === 'บางนา' ? 'บางนาหรือหัวหมาก' : 'หัวหมากหรือบางนา'}เหรอ? 😊`,
        'หวัดดีค่า/ครับ! มาสุ่มแชทเจอเด็ก ม.ราม ด้วยกัน 555 ปกติเข้าม.บ่อยไหม?',
        'เย่ เจอคู่คุยแล้ว! ลองทายดูไหมว่าเราอยู่คณะอะไร ใบ้ให้ว่าช่วงสอบอยู่หอสมุดแทบทั้งวัน 😂',
      ];
      this.scheduleDemoPeerReply(room.id, room.user2_id, room.user1_id, openers[Math.floor(Math.random() * openers.length)], 1200);
    }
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

  scheduleDemoPeerReply(roomId, peerId, targetUserId, replyText, delayMs = 1200) {
    setTimeout(() => {
      this.sendToUser(targetUserId, { type: 'typing', room_id: Number(roomId), user_id: Number(peerId), is_typing: true });
    }, 350);

    setTimeout(async () => {
      try {
        this.sendToUser(targetUserId, { type: 'typing', room_id: Number(roomId), user_id: Number(peerId), is_typing: false });
        const currentRoom = await db.get('SELECT * FROM rooms WHERE id = ?', [roomId]);
        if (!currentRoom || currentRoom.status !== 'active') return;

        const now = new Date().toISOString();
        const msgId = await db.insert(
          "INSERT INTO messages (room_id, sender_id, content, msg_type, created_at) VALUES (?, ?, ?, 'text', ?)",
          [roomId, peerId, replyText, now]
        );
        await db.run('UPDATE rooms SET updated_at = ? WHERE id = ?', [now, roomId]);
        const savedMsg = await db.get('SELECT * FROM messages WHERE id = ?', [msgId]);
        const updatedRoom = await db.get('SELECT * FROM rooms WHERE id = ?', [roomId]);
        await this.emitMessage(updatedRoom, savedMsg);
      } catch (err) {
        console.error('Demo reply error:', err);
      }
    }, delayMs);
  }

  async maybeTriggerDemoReply(room, senderId, content, msgType) {
    const partnerId = Number(room.user1_id) === Number(senderId) ? Number(room.user2_id) : Number(room.user1_id);
    const partner = await getUserById(partnerId);
    if (!partner || !partner.is_demo_peer) return;
    const reply = generateDemoReply(partner, room, content, msgType);
    this.scheduleDemoPeerReply(room.id, partnerId, senderId, reply, 1000 + Math.floor(Math.random() * 800));
  }

  async maybeTriggerDemoReveal(room, requesterId) {
    const partnerId = Number(room.user1_id) === Number(requesterId) ? Number(room.user2_id) : Number(room.user1_id);
    const partner = await getUserById(partnerId);
    if (!partner || !partner.is_demo_peer) return;

    setTimeout(async () => {
      try {
        const latest = await db.get('SELECT * FROM rooms WHERE id = ?', [room.id]);
        if (!latest || latest.is_revealed) return;
        const now = new Date().toISOString();
        const isPartnerUser1 = Number(latest.user1_id) === partnerId;
        await db.run(
          `UPDATE rooms SET ${isPartnerUser1 ? 'user1_revealed = 1' : 'user2_revealed = 1'}, is_revealed = 1, updated_at = ? WHERE id = ?`,
          [now, room.id]
        );
        const sysId = await db.insert(
          "INSERT INTO messages (room_id, sender_id, content, msg_type, created_at) VALUES (?, ?, ?, 'system', ?)",
          [room.id, partnerId, `ปลดล็อกโปรไฟล์สำเร็จ! ทั้งคู่ตกลงเปิดเผยตัวตนแล้ว — ยินดีที่ได้รู้จัก ${partner.nickname} (${partner.faculty}) 🎉`, now]
        );
        const updatedRoom = await db.get('SELECT * FROM rooms WHERE id = ?', [room.id]);
        const sysMsg = await db.get('SELECT * FROM messages WHERE id = ?', [sysId]);
        await this.emitMessage(updatedRoom, sysMsg);
        await this.emitRoomUpdate(updatedRoom, 'profile_revealed');
        this.scheduleDemoPeerReply(room.id, partnerId, requesterId, `เปิดโปรไฟล์แล้วน้าา เราชื่อ${partner.nickname} อยู่${partner.faculty} ${partner.campus} ยินดีที่ได้รู้จักอย่างเป็นทางการเลย! ✨`, 1000);
      } catch (err) {
        console.error('Demo reveal error:', err);
      }
    }, 1100);
  }
}

function generateDemoReply(peer, room, content, msgType) {
  const lower = (content || '').toLowerCase();
  const isLocked = room.type === 'blind' && !room.is_revealed;
  if (msgType === 'sticker') return 'สติกเกอร์อวตาร์น่ารักมากก 555 ชุดเข้ากันสุดๆ ✨';
  if (lower.includes('ชื่อ') || lower.includes('คณะ') || lower.includes('ใคร')) {
    return isLocked
      ? 'อุ๊บส์ ยังอยู่ในโหมด Blind Chat อยู่เลย กดปุ่ม "ขอเปิดโปรไฟล์" ข้างบนมาสิ เดี๋ยวเรากดตกลงให้ 🤭'
      : `เราชื่อ${peer.nickname} เรียน${peer.faculty} วิทยาเขต${peer.campus} ค่า/ครับ แล้วเธออยู่คณะอะไรเหรอ?`;
  }
  if (lower.includes('กิน') || lower.includes('หมาล่า') || lower.includes('คาเฟ่') || lower.includes('ร้าน')) {
    return peer.campus === 'บางนา'
      ? 'แถวราม 2 ตลาดนัมเบอร์วันของกินเยอะมาก เราชอบชาไข่มุกกับหมูกระทะหลังเลิกเรียน เธอชอบกินแนวไหน?'
      : 'หน้าม.รามกับซอยราม 24 ของอร่อยเพียบเลย! เราชอบหมาล่ากับคาเฟ่นั่งอ่านหนังสือแถวหลังราม ไว้ไปลองกันนะ 🍜';
  }
  if (lower.includes('สอบ') || lower.includes('ติว') || lower.includes('เรียน') || lower.includes('ตึก')) {
    return 'ช่วงใกล้สอบนี่ชีวิตติดชีทหน้ารามกับหอสมุดสุดๆ 555 เทอมนี้ลงกี่หน่วยกิตเหรอ มาสู้สอบไปด้วยกันนะ 📚';
  }
  const generic = [
    'จริงเหรอ 555 คุยสนุกดีนะเนี่ย ปกติเวลาว่างชอบทำอะไรเหรอ?',
    isLocked ? 'คุยกันถูกคอดีจัง ถ้าพร้อมเมื่อไหร่กด "ขอเปิดโปรไฟล์" ข้างบนได้เลยนะ อยากเห็นโปรไฟล์เต็มๆ แล้ว 🎭✨' : 'คุยเพลินมากเลย ไว้เจอกันที่ม.หรือนัดอ่านหนังสือด้วยกันนะ ✨',
    'เอ้อ น่าสนใจมาก ชอบฟังเพลงหรือดูหนังแนวไหนอะ เผื่อแนวเดียวกัน 🎧🎬',
  ];
  return generic[Math.floor(Math.random() * generic.length)];
}

const hub = new RealtimeHub();

module.exports = {
  hub,
  formatRoomForUser,
  isBlockedPair,
  generateDemoReply,
};
