const express = require('express');
const { db, DEFAULT_AVATAR, sanitizeUser, getUserById } = require('../db');
const { requireAuth } = require('../auth');
const { hub, formatRoomForUser, isBlockedPair } = require('../realtime');

const router = express.Router();

router.get('/announcements/active', async (req, res) => {
  const rows = await db.all(
    'SELECT id, title, message, created_at FROM announcements WHERE is_active = 1 ORDER BY id DESC LIMIT 3'
  );
  return res.json({ announcements: rows });
});

router.put('/profile', requireAuth, async (req, res) => {
  try {
    const {
      nickname,
      faculty,
      campus,
      year_label,
      intent,
      bio,
      interests,
      social_handle,
      allow_blind_chat,
    } = req.body || {};

    const cleanNick = String(nickname || req.user.nickname).trim().slice(0, 40);
    if (!cleanNick) {
      return res.status(400).json({ error: 'กรุณาระบุชื่อเล่น' });
    }

    const cleanInterests = Array.isArray(interests)
      ? interests.map((t) => String(t).trim().slice(0, 24)).filter(Boolean).slice(0, 10)
      : JSON.parse(req.user.interests || '[]');

    await db.run(
      `UPDATE users
       SET nickname = ?, faculty = ?, campus = ?, year_label = ?, intent = ?, bio = ?, interests = ?, social_handle = ?, allow_blind_chat = ?, last_seen_at = ?
       WHERE id = ?`,
      [
        cleanNick,
        String(faculty || req.user.faculty).slice(0, 60),
        String(campus || req.user.campus).slice(0, 40),
        String(year_label || req.user.year_label).slice(0, 20),
        ['friend', 'dating', 'study', 'all'].includes(intent) ? intent : req.user.intent,
        String(bio ?? req.user.bio).trim().slice(0, 280),
        JSON.stringify(cleanInterests),
        String(social_handle ?? req.user.social_handle).trim().slice(0, 60),
        allow_blind_chat === undefined ? req.user.allow_blind_chat : allow_blind_chat ? 1 : 0,
        new Date().toISOString(),
        req.user.id,
      ]
    );

    const updated = await getUserById(req.user.id);
    return res.json({ user: sanitizeUser(updated, { includePrivate: true }) });
  } catch (err) {
    console.error('Update profile error:', err);
    return res.status(500).json({ error: 'บันทึกโปรไฟล์ไม่สำเร็จ' });
  }
});

router.put('/avatar', requireAuth, async (req, res) => {
  try {
    const incoming = req.body && req.body.avatar ? req.body.avatar : req.body;
    if (!incoming || typeof incoming !== 'object') {
      return res.status(400).json({ error: 'ข้อมูลอวตาร์ไม่ถูกต้อง' });
    }

    const merged = { ...DEFAULT_AVATAR };
    for (const k of Object.keys(DEFAULT_AVATAR)) {
      if (typeof incoming[k] === 'string' && incoming[k].length < 30) {
        merged[k] = incoming[k];
      }
    }

    await db.run('UPDATE users SET avatar_json = ? WHERE id = ?', [
      JSON.stringify(merged),
      req.user.id,
    ]);

    const updated = await getUserById(req.user.id);
    return res.json({ user: sanitizeUser(updated, { includePrivate: true }) });
  } catch (err) {
    console.error('Update avatar error:', err);
    return res.status(500).json({ error: 'บันทึกอวตาร์ไม่สำเร็จ' });
  }
});

// Scalable paginated Discover for 5,000++ users
router.get('/users/discover', requireAuth, async (req, res) => {
  const { intent = 'all', campus = 'all', q = '' } = req.query;
  const limit = Math.min(Math.max(Number(req.query.limit) || 24, 1), 60);
  const offset = Math.max(Number(req.query.offset) || 0, 0);

  const conditions = [
    'u.id != ?',
    'u.is_banned = 0',
    "u.role != 'admin'",
    'NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.blocker_id = ? AND b.blocked_id = u.id) OR (b.blocker_id = u.id AND b.blocked_id = ?))',
  ];
  const params = [req.user.id, req.user.id, req.user.id];

  if (campus !== 'all') {
    conditions.push('u.campus = ?');
    params.push(String(campus));
  }
  if (intent !== 'all') {
    conditions.push("(u.intent = ? OR u.intent = 'all')");
    params.push(String(intent));
  }
  const cleanQ = String(q || '').trim().toLowerCase();
  if (cleanQ) {
    const like = `%${cleanQ}%`;
    conditions.push('(lower(u.nickname) LIKE ? OR lower(u.faculty) LIKE ? OR lower(u.bio) LIKE ? OR lower(u.interests) LIKE ?)');
    params.push(like, like, like, like);
  }

  const where = conditions.join(' AND ');
  const totalRow = await db.get(`SELECT COUNT(*) as cnt FROM users u WHERE ${where}`, params);
  const rows = await db.all(
    `SELECT u.* FROM users u WHERE ${where} ORDER BY u.is_verified DESC, u.id DESC LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );

  const wavedRows = await db.all('SELECT to_user_id FROM waves WHERE from_user_id = ?', [req.user.id]);
  const wavedSet = new Set(wavedRows.map((r) => Number(r.to_user_id)));
  const onlineIds = hub.getOnlineUserIds();

  const users = rows.map((r) => {
    const u = sanitizeUser(r);
    return {
      ...u,
      waved_by_me: wavedSet.has(u.id),
      is_online: onlineIds.has(u.id),
    };
  });

  return res.json({
    users,
    total: Number(totalRow?.cnt || 0),
    has_more: offset + users.length < Number(totalRow?.cnt || 0),
  });
});

router.post('/users/:id/wave', requireAuth, async (req, res) => {
  try {
    const targetId = Number(req.params.id);
    const mode = ['friend', 'dating', 'study'].includes(req.body?.mode) ? req.body.mode : 'friend';

    if (!targetId || targetId === Number(req.user.id)) {
      return res.status(400).json({ error: 'ไม่สามารถส่งคำทักทายหาตัวเองได้' });
    }
    if (await isBlockedPair(req.user.id, targetId)) {
      return res.status(403).json({ error: 'ไม่สามารถติดต่อผู้ใช้นี้ได้' });
    }
    const target = await getUserById(targetId);
    if (!target || target.is_banned) {
      return res.status(404).json({ error: 'ไม่พบผู้ใช้ที่ต้องการ' });
    }

    const now = new Date().toISOString();
    const existingWave = await db.get(
      'SELECT id FROM waves WHERE from_user_id = ? AND to_user_id = ?',
      [req.user.id, targetId]
    );
    if (existingWave) {
      await db.run('UPDATE waves SET mode = ? WHERE id = ?', [mode, existingWave.id]);
    } else {
      await db.insert(
        'INSERT INTO waves (from_user_id, to_user_id, mode, created_at) VALUES (?, ?, ?, ?)',
        [req.user.id, targetId, mode, now]
      );
    }

    let room = await db.get(
      `SELECT * FROM rooms
       WHERE type = 'direct' AND status = 'active'
         AND ((user1_id = ? AND user2_id = ?) OR (user1_id = ? AND user2_id = ?))`,
      [req.user.id, targetId, targetId, req.user.id]
    );

    const modeLabels = {
      friend: 'อยากเป็นเพื่อนด้วย 👋',
      dating: 'ส่งหัวใจอยากทำความรู้จัก 💛',
      study: 'ชวนเป็นเพื่อนติวสอบด้วยกัน 📚',
    };

    if (!room) {
      const roomId = await db.insert(
        `INSERT INTO rooms (type, user1_id, user2_id, is_revealed, status, created_at, updated_at)
         VALUES ('direct', ?, ?, 1, 'active', ?, ?)`,
        [req.user.id, targetId, now, now]
      );
      room = await db.get('SELECT * FROM rooms WHERE id = ?', [roomId]);

      const greeting = `สวัสดีคุณ ${target.nickname}! เรา${modeLabels[mode]} ยินดีที่ได้รู้จักนะ`;
      const msgId = await db.insert(
        `INSERT INTO messages (room_id, sender_id, content, msg_type, created_at)
         VALUES (?, ?, ?, 'text', ?)`,
        [room.id, req.user.id, greeting, now]
      );
      const savedMsg = await db.get('SELECT * FROM messages WHERE id = ?', [msgId]);
      await hub.emitMessage(room, savedMsg);

      const { sendPushToUser } = require('../push');
      sendPushToUser(targetId, {
        title: `${req.user.nickname} ทักทายคุณใน RamMate!`,
        body: greeting,
        url: `/?room=${room.id}`,
        tag: `rammate-room-${room.id}`,
        roomId: room.id,
      });
    }

    return res.json({
      ok: true,
      room: await formatRoomForUser(room, req.user.id, hub.getOnlineUserIds()),
    });
  } catch (err) {
    console.error('Wave error:', err);
    return res.status(500).json({ error: 'ส่งคำทักทายไม่สำเร็จ' });
  }
});

// Public student profile preview (for Discover & non-anonymous Community authors)
router.get('/users/:id', requireAuth, async (req, res) => {
  const targetId = Number(req.params.id);
  if (!targetId) return res.status(400).json({ error: 'ไม่พบผู้ใช้' });
  if (await isBlockedPair(req.user.id, targetId)) {
    return res.status(404).json({ error: 'ไม่พบผู้ใช้นี้' });
  }
  const row = await getUserById(targetId);
  if (!row || row.is_banned) {
    return res.status(404).json({ error: 'ไม่พบผู้ใช้นี้' });
  }
  const u = sanitizeUser(row);
  u.is_online = hub.getOnlineUserIds().has(u.id);
  return res.json({ user: u });
});

// Safety: Block User
router.post('/users/:id/block', requireAuth, async (req, res) => {
  const targetId = Number(req.params.id);
  if (!targetId || targetId === Number(req.user.id)) {
    return res.status(400).json({ error: 'ไม่พบผู้ใช้' });
  }
  await db.run(
    'INSERT INTO blocks (blocker_id, blocked_id, created_at) VALUES (?, ?, ?) ON CONFLICT (blocker_id, blocked_id) DO NOTHING',
    [req.user.id, targetId, new Date().toISOString()]
  );
  await db.run(
    `UPDATE rooms SET status = 'ended', updated_at = ?
     WHERE (user1_id = ? AND user2_id = ?) OR (user1_id = ? AND user2_id = ?)`,
    [new Date().toISOString(), req.user.id, targetId, targetId, req.user.id]
  );
  return res.json({ ok: true });
});

// Safety: Report User or Post to Admin Moderation Queue
router.post('/reports', requireAuth, async (req, res) => {
  try {
    const targetUserId = req.body?.targetUserId ? Number(req.body.targetUserId) : null;
    const targetPostId = req.body?.targetPostId ? Number(req.body.targetPostId) : null;
    const reason = String(req.body?.reason || '').trim().slice(0, 120);
    const details = String(req.body?.details || '').trim().slice(0, 400);

    if (!reason) {
      return res.status(400).json({ error: 'กรุณาระบุเหตุผลการรายงาน' });
    }
    if (!targetUserId && !targetPostId) {
      return res.status(400).json({ error: 'ไม่พบเป้าหมายที่ต้องการรายงาน' });
    }

    await db.insert(
      `INSERT INTO reports (reporter_id, target_user_id, target_post_id, reason, details, status, created_at)
       VALUES (?, ?, ?, ?, ?, 'open', ?)`,
      [req.user.id, targetUserId, targetPostId, reason, details, new Date().toISOString()]
    );
    return res.status(201).json({ ok: true });
  } catch (err) {
    console.error('Report error:', err);
    return res.status(500).json({ error: 'ส่งรายงานไม่สำเร็จ' });
  }
});

module.exports = router;
