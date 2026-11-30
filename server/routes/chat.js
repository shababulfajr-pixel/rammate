const express = require('express');
const { db, getUserById } = require('../db');
const { requireAuth } = require('../auth');
const { hub, formatRoomForUser, isBlockedPair, hasMatchedBefore } = require('../realtime');
const { sendPushToUser } = require('../push');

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

// Real-user HTTP Blind Chat matchmaking — NO repeat matches!
router.post('/blind/match', requireAuth, async (req, res) => {
  try {
    const mode = String(req.body?.mode || 'all');
    const campus = String(req.body?.campus || 'all');
    const uid = Number(req.user.id);

    const waiting = await db.all('SELECT * FROM blind_queue WHERE user_id != ? ORDER BY created_at ASC LIMIT 30', [uid]);
    for (const w of waiting) {
      const modeOk = mode === 'all' || w.mode === 'all' || mode === w.mode;
      const campusOk = campus === 'all' || w.campus === 'all' || campus === w.campus;
      if (!modeOk || !campusOk) continue;
      if (await isBlockedPair(uid, w.user_id)) continue;
      if (await hasMatchedBefore(uid, w.user_id)) continue;

      await db.run('DELETE FROM blind_queue WHERE user_id IN (?, ?)', [uid, w.user_id]);
      const room = await hub.createBlindRoom(uid, Number(w.user_id), mode === 'all' ? w.mode : mode);
      const formatted = await formatRoomForUser(room, uid, hub.getOnlineUserIds());
      sendPushToUser(w.user_id, {
        title: '🎭 จับคู่ Blind Chat สำเร็จ!',
        body: 'มีคู่สุ่มใหม่รอคุณอยู่ในห้องแชท แตะเพื่อเริ่มคุยเลย',
        url: `/?room=${room.id}`,
        tag: `rammate-room-${room.id}`,
        roomId: room.id,
      });
      return res.json({ status: 'matched', room: formatted });
    }

    await db.run('DELETE FROM blind_queue WHERE user_id = ?', [uid]);
    await db.run('INSERT INTO blind_queue (user_id, mode, campus, created_at) VALUES (?, ?, ?, ?)', [
      uid,
      mode,
      campus,
      new Date().toISOString(),
    ]);
    return res.json({ status: 'queued' });
  } catch (err) {
    console.error('HTTP blind match error:', err);
    return res.status(500).json({ error: 'สุ่มแชทไม่สำเร็จ' });
  }
});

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

  const isUser1 = Number(room.user1_id) === Number(req.user.id);
  const partnerId = isUser1 ? Number(room.user2_id) : Number(room.user1_id);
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
  const updatedRoom = await db.get('SELECT * FROM rooms WHERE id = ?', [roomId]);

  if (!IS_SERVERLESS) {
    await hub.emitMessage(updatedRoom, savedMsg);
  }

  // Send real mobile Web Push notification to recipient (respecting Blind Chat privacy!)
  const isBlindLocked = updatedRoom.type === 'blind' && !updatedRoom.is_revealed;
  const senderLabel = isBlindLocked
    ? (isUser1 ? updatedRoom.user1_codename : updatedRoom.user2_codename) || 'คู่สุ่ม Blind Chat'
    : req.user.nickname;
  const pushBody = msgType === 'sticker' ? 'ส่งสติกเกอร์อวตาร์ ✨' : content.slice(0, 120);

  sendPushToUser(partnerId, {
    title: `${senderLabel} • RamMate`,
    body: pushBody,
    url: `/?room=${roomId}`,
    tag: `rammate-room-${roomId}`,
    roomId,
  });

  return res.status(201).json({
    message: savedMsg,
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
    const bothNow = otherRevealed ? 1 : 0;
    const now = new Date().toISOString();

    await db.run(
      `UPDATE rooms
       SET ${isUser1 ? 'user1_revealed = 1' : 'user2_revealed = 1'},
           is_revealed = ?,
           updated_at = ?
       WHERE id = ?`,
      [bothNow, now, roomId]
    );

    const myCode = isUser1 ? room.user1_codename : room.user2_codename;
    const sysText = bothNow
      ? 'ปลดล็อกโปรไฟล์สำเร็จ! ทั้งคู่ตกลงเปิดเผยตัวตนแล้ว สามารถดูโปรไฟล์จริงและคุยต่อได้เต็มที่ 🎉'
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
    }

    sendPushToUser(partnerId, {
      title: bothNow ? '🎉 ปลดล็อกโปรไฟล์สำเร็จ!' : '🔓 มีคำขอเปิดโปรไฟล์!',
      body: bothNow
        ? `คุณกับ ${req.user.nickname} เปิดโปรไฟล์ให้กันแล้ว แตะเพื่อดูเลย`
        : `${myCode || 'คู่สุ่มของคุณ'} ขอเปิดโปรไฟล์ แตะเพื่อกดตกลง`,
      url: `/?room=${roomId}`,
      tag: `rammate-room-${roomId}`,
      roomId,
    });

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
