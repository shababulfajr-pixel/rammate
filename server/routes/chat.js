const express = require('express');
const { db, getUserById } = require('../db');
const { requireAuth } = require('../auth');
const { hub, formatRoomForUser, isBlockedPair, generateDemoReply } = require('../realtime');

const router = express.Router();
const IS_SERVERLESS = Boolean(process.env.VERCEL);

async function getAuthorizedRoom(roomId, userId) {
  const room = await db.get('SELECT * FROM rooms WHERE id = ?', [Number(roomId)]);
  if (!room) return null;
  if (Number(room.user1_id) !== Number(userId) && Number(room.user2_id) !== Number(userId)) {
    return null;
  }
  return room;
}

router.get('/rooms', requireAuth, async (req, res) => {
  const rows = await db.all(
    `SELECT * FROM rooms
     WHERE status = 'active' AND (user1_id = ? OR user2_id = ?)
     ORDER BY updated_at DESC, id DESC LIMIT 60`,
    [req.user.id, req.user.id]
  );

  const online = hub.getOnlineUserIds();
  const rooms = [];
  for (const r of rows) {
    rooms.push(await formatRoomForUser(r, req.user.id, online));
  }
  return res.json({ rooms });
});

router.post('/rooms/direct', requireAuth, async (req, res) => {
  const targetId = Number(req.body?.targetUserId);
  if (!targetId || targetId === Number(req.user.id)) {
    return res.status(400).json({ error: 'ไม่พบผู้ใช้ปลายทาง' });
  }
  if (await isBlockedPair(req.user.id, targetId)) {
    return res.status(403).json({ error: 'ไม่สามารถเริ่มแชทกับผู้ใช้นี้ได้' });
  }
  const target = await getUserById(targetId);
  if (!target || target.is_banned) {
    return res.status(404).json({ error: 'ไม่พบผู้ใช้ปลายทาง' });
  }

  let room = await db.get(
    `SELECT * FROM rooms
     WHERE type = 'direct' AND status = 'active'
       AND ((user1_id = ? AND user2_id = ?) OR (user1_id = ? AND user2_id = ?))`,
    [req.user.id, targetId, targetId, req.user.id]
  );

  if (!room) {
    const now = new Date().toISOString();
    const roomId = await db.insert(
      `INSERT INTO rooms (type, user1_id, user2_id, is_revealed, status, created_at, updated_at)
       VALUES ('direct', ?, ?, 1, 'active', ?, ?)`,
      [req.user.id, targetId, now, now]
    );
    room = await db.get('SELECT * FROM rooms WHERE id = ?', [roomId]);
  }

  return res.json({
    room: await formatRoomForUser(room, req.user.id, hub.getOnlineUserIds()),
  });
});

// Serverless HTTP Blind Chat matchmaking (for Vercel & fallback when WS is unavailable)
router.post('/blind/match', requireAuth, async (req, res) => {
  try {
    const mode = String(req.body?.mode || 'all');
    const campus = String(req.body?.campus || 'all');
    const uid = Number(req.user.id);

    // 1. Check DB blind_queue for another real human waiting
    const waiting = await db.all('SELECT * FROM blind_queue WHERE user_id != ? ORDER BY created_at ASC LIMIT 20', [uid]);
    for (const w of waiting) {
      const modeOk = mode === 'all' || w.mode === 'all' || mode === w.mode;
      const campusOk = campus === 'all' || w.campus === 'all' || campus === w.campus;
      if (!modeOk || !campusOk) continue;
      if (await isBlockedPair(uid, w.user_id)) continue;

      await db.run('DELETE FROM blind_queue WHERE user_id IN (?, ?)', [uid, w.user_id]);
      const room = await hub.createBlindRoom(uid, Number(w.user_id), mode === 'all' ? w.mode : mode);
      return res.json({
        status: 'matched',
        room: await formatRoomForUser(room, uid, hub.getOnlineUserIds()),
      });
    }

    // 2. Fallback to RU demo peer (instant match on serverless or when demo peers enabled)
    const room = await hub.matchWithDemoPeer(uid, { mode, campus });
    if (room) {
      const peer = await getUserById(room.user2_id);
      const now = new Date().toISOString();
      await db.insert(
        "INSERT INTO messages (room_id, sender_id, content, msg_type, created_at) VALUES (?, ?, ?, 'text', ?)",
        [
          room.id,
          peer.id,
          `เฮลโหลลล! ได้สุ่มจับคู่กันแล้ว อวตาร์น่ารักดีนะ อยู่${peer.campus === 'บางนา' ? 'บางนาหรือหัวหมาก' : 'หัวหมากหรือบางนา'}เหรอ? 😊`,
          now,
        ]
      );
      await db.run('UPDATE rooms SET updated_at = ? WHERE id = ?', [now, room.id]);
      const freshRoom = await db.get('SELECT * FROM rooms WHERE id = ?', [room.id]);
      return res.json({
        status: 'matched',
        room: await formatRoomForUser(freshRoom, uid, hub.getOnlineUserIds()),
      });
    }

    return res.status(404).json({ error: 'ยังไม่มีคู่สุ่มว่างในขณะนี้ ลองใหม่อีกครั้ง' });
  } catch (err) {
    console.error('HTTP blind match error:', err);
    return res.status(500).json({ error: 'สุ่มแชทไม่สำเร็จ' });
  }
});

// Cursor-paginated messages for long threads
router.get('/rooms/:id/messages', requireAuth, async (req, res) => {
  const roomId = Number(req.params.id);
  const room = await getAuthorizedRoom(roomId, req.user.id);
  if (!room) {
    return res.status(404).json({ error: 'ไม่พบห้องแชท' });
  }

  const limit = Math.min(Math.max(Number(req.query.limit) || 60, 1), 150);
  const before = req.query.before ? Number(req.query.before) : null;

  const rows = before
    ? await db.all(
        'SELECT * FROM messages WHERE room_id = ? AND id < ? ORDER BY id DESC LIMIT ?',
        [roomId, before, limit + 1]
      )
    : await db.all(
        'SELECT * FROM messages WHERE room_id = ? ORDER BY id DESC LIMIT ?',
        [roomId, limit + 1]
      );

  const hasMore = rows.length > limit;
  const slice = (hasMore ? rows.slice(0, limit) : rows).reverse();

  return res.json({
    room: await formatRoomForUser(room, req.user.id, hub.getOnlineUserIds()),
    messages: slice,
    has_more: hasMore,
  });
});

router.post('/rooms/:id/messages', requireAuth, async (req, res) => {
  const roomId = Number(req.params.id);
  const room = await getAuthorizedRoom(roomId, req.user.id);
  if (!room || room.status !== 'active') {
    return res.status(404).json({ error: 'ไม่พบห้องแชทหรือห้องถูกปิดแล้ว' });
  }

  const partnerId = Number(room.user1_id) === Number(req.user.id) ? Number(room.user2_id) : Number(room.user1_id);
  if (await isBlockedPair(req.user.id, partnerId)) {
    return res.status(403).json({ error: 'ไม่สามารถส่งข้อความในห้องนี้ได้' });
  }

  const content = String(req.body?.content || '').trim();
  const msgType = ['text', 'sticker', 'icebreaker'].includes(req.body?.msg_type)
    ? req.body.msg_type
    : 'text';
  if (!content) {
    return res.status(400).json({ error: 'ข้อความต้องไม่ว่าง' });
  }

  const now = new Date().toISOString();
  const msgId = await db.insert(
    'INSERT INTO messages (room_id, sender_id, content, msg_type, created_at) VALUES (?, ?, ?, ?, ?)',
    [roomId, req.user.id, content.slice(0, 1000), msgType, now]
  );
  await db.run('UPDATE rooms SET updated_at = ? WHERE id = ?', [now, roomId]);

  const savedMsg = await db.get('SELECT * FROM messages WHERE id = ?', [msgId]);
  let updatedRoom = await db.get('SELECT * FROM rooms WHERE id = ?', [roomId]);

  let peerReplyMsg = null;
  if (IS_SERVERLESS) {
    const partner = await getUserById(partnerId);
    if (partner && partner.is_demo_peer) {
      const replyText = generateDemoReply(partner, updatedRoom, content, msgType);
      const replyNow = new Date(Date.now() + 100).toISOString();
      const replyId = await db.insert(
        "INSERT INTO messages (room_id, sender_id, content, msg_type, created_at) VALUES (?, ?, ?, 'text', ?)",
        [roomId, partnerId, replyText, replyNow]
      );
      await db.run('UPDATE rooms SET updated_at = ? WHERE id = ?', [replyNow, roomId]);
      peerReplyMsg = await db.get('SELECT * FROM messages WHERE id = ?', [replyId]);
      updatedRoom = await db.get('SELECT * FROM rooms WHERE id = ?', [roomId]);
    }
  } else {
    await hub.emitMessage(updatedRoom, savedMsg);
    hub.maybeTriggerDemoReply(updatedRoom, req.user.id, content, msgType);
  }

  return res.status(201).json({
    message: savedMsg,
    peer_reply: peerReplyMsg,
    room: await formatRoomForUser(updatedRoom, req.user.id, hub.getOnlineUserIds()),
  });
});

router.post('/rooms/:id/reveal', requireAuth, async (req, res) => {
  const roomId = Number(req.params.id);
  const room = await getAuthorizedRoom(roomId, req.user.id);
  if (!room) {
    return res.status(404).json({ error: 'ไม่พบห้องแชท' });
  }
  if (room.type !== 'blind' || room.is_revealed) {
    return res.json({
      room: await formatRoomForUser(room, req.user.id, hub.getOnlineUserIds()),
    });
  }

  const isUser1 = Number(room.user1_id) === Number(req.user.id);
  const partnerId = isUser1 ? Number(room.user2_id) : Number(room.user1_id);
  const alreadyMe = Boolean(isUser1 ? room.user1_revealed : room.user2_revealed);
  const otherRevealed = Boolean(isUser1 ? room.user2_revealed : room.user1_revealed);

  if (!alreadyMe) {
    const partner = await getUserById(partnerId);
    const instantUnlock = otherRevealed || (IS_SERVERLESS && partner && partner.is_demo_peer);
    const bothNow = instantUnlock ? 1 : 0;
    const now = new Date().toISOString();

    await db.run(
      `UPDATE rooms
       SET ${bothNow ? 'user1_revealed = 1, user2_revealed = 1' : isUser1 ? 'user1_revealed = 1' : 'user2_revealed = 1'},
           is_revealed = ?,
           updated_at = ?
       WHERE id = ?`,
      [bothNow, now, roomId]
    );

    const myCode = isUser1 ? room.user1_codename : room.user2_codename;
    const sysText = bothNow
      ? `ปลดล็อกโปรไฟล์สำเร็จ! ทั้งคู่ตกลงเปิดเผยตัวตนแล้ว — ยินดีที่ได้รู้จัก ${partner?.nickname || ''} (${partner?.faculty || ''}) 🎉`
      : `${myCode || 'อีกฝ่าย'} ส่งคำขอเปิดโปรไฟล์แล้ว! รอให้อีกฝ่ายกดตกลงเพื่อปลดล็อกพร้อมกัน 🔓`;

    const sysId = await db.insert(
      "INSERT INTO messages (room_id, sender_id, content, msg_type, created_at) VALUES (?, ?, ?, 'system', ?)",
      [roomId, req.user.id, sysText, now]
    );

    const updatedRoom = await db.get('SELECT * FROM rooms WHERE id = ?', [roomId]);
    const sysMsg = await db.get('SELECT * FROM messages WHERE id = ?', [sysId]);

    if (!IS_SERVERLESS) {
      await hub.emitMessage(updatedRoom, sysMsg);
      await hub.emitRoomUpdate(updatedRoom, bothNow ? 'profile_revealed' : 'room_updated');
      if (!bothNow) {
        hub.maybeTriggerDemoReveal(updatedRoom, req.user.id);
      }
    }

    return res.json({
      room: await formatRoomForUser(updatedRoom, req.user.id, hub.getOnlineUserIds()),
      unlocked_now: Boolean(bothNow),
    });
  }

  return res.json({
    room: await formatRoomForUser(room, req.user.id, hub.getOnlineUserIds()),
  });
});

router.post('/rooms/:id/end', requireAuth, async (req, res) => {
  const roomId = Number(req.params.id);
  const room = await getAuthorizedRoom(roomId, req.user.id);
  if (!room) return res.status(404).json({ error: 'ไม่พบห้องแชท' });
  await db.run("UPDATE rooms SET status = 'ended', updated_at = ? WHERE id = ?", [
    new Date().toISOString(),
    roomId,
  ]);
  const updated = await db.get('SELECT * FROM rooms WHERE id = ?', [roomId]);
  if (!IS_SERVERLESS) await hub.emitRoomUpdate(updated, 'room_ended');
  return res.json({ ok: true });
});

module.exports = router;
