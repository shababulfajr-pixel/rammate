const express = require('express');
const { db, DB_ENGINE, sanitizeUser, getUserById } = require('../db');
const { requireAdmin } = require('../auth');
const { hub } = require('../realtime');

const router = express.Router();
router.use(requireAdmin);

async function logAdminAction(adminId, action, targetInfo = '') {
  await db.insert(
    'INSERT INTO admin_logs (admin_id, action, target_info, created_at) VALUES (?, ?, ?, ?)',
    [adminId, action, String(targetInfo).slice(0, 240), new Date().toISOString()]
  );
}

// 1. Real-time Dashboard Stats & Capacity Telemetry
router.get('/stats', async (req, res) => {
  const [
    totalUsers,
    bannedUsers,
    verifiedUsers,
    totalRooms,
    activeBlindRooms,
    totalMessages,
    totalPosts,
    openReports,
    campusStats,
    facultyStats,
  ] = await Promise.all([
    db.get('SELECT COUNT(*) as cnt FROM users'),
    db.get('SELECT COUNT(*) as cnt FROM users WHERE is_banned = 1'),
    db.get('SELECT COUNT(*) as cnt FROM users WHERE is_verified = 1'),
    db.get("SELECT COUNT(*) as cnt FROM rooms WHERE status = 'active'"),
    db.get("SELECT COUNT(*) as cnt FROM rooms WHERE type = 'blind' AND status = 'active' AND is_revealed = 0"),
    db.get('SELECT COUNT(*) as cnt FROM messages'),
    db.get('SELECT COUNT(*) as cnt FROM posts'),
    db.get("SELECT COUNT(*) as cnt FROM reports WHERE status = 'open'"),
    db.all('SELECT campus, COUNT(*) as cnt FROM users GROUP BY campus ORDER BY cnt DESC'),
    db.all('SELECT faculty, COUNT(*) as cnt FROM users GROUP BY faculty ORDER BY cnt DESC LIMIT 8'),
  ]);

  const mem = process.memoryUsage();
  return res.json({
    metrics: {
      total_users: Number(totalUsers?.cnt || 0),
      online_users: hub.getOnlineCount(),
      active_sockets: hub.getSocketCount(),
      blind_queue: hub.blindQueue.size,
      banned_users: Number(bannedUsers?.cnt || 0),
      verified_users: Number(verifiedUsers?.cnt || 0),
      active_rooms: Number(totalRooms?.cnt || 0),
      active_blind_rooms: Number(activeBlindRooms?.cnt || 0),
      total_messages: Number(totalMessages?.cnt || 0),
      total_posts: Number(totalPosts?.cnt || 0),
      open_reports: Number(openReports?.cnt || 0),
    },
    campus_breakdown: campusStats.map((r) => ({ campus: r.campus, count: Number(r.cnt) })),
    faculty_breakdown: facultyStats.map((r) => ({ faculty: r.faculty, count: Number(r.cnt) })),
    system: {
      db_engine: DB_ENGINE,
      redis_enabled: hub.redisEnabled,
      uptime_seconds: Math.floor(process.uptime()),
      memory_rss_mb: Math.round(mem.rss / 1024 / 1024),
      memory_heap_mb: Math.round(mem.heapUsed / 1024 / 1024),
      node_version: process.version,
    },
  });
});

// 2. User Management (Search & Pagination for 5,000++ users)
router.get('/users', async (req, res) => {
  const { q = '', filter = 'all' } = req.query;
  const page = Math.max(Number(req.query.page) || 1, 1);
  const limit = Math.min(Math.max(Number(req.query.limit) || 25, 1), 100);
  const offset = (page - 1) * limit;

  const conds = ['1 = 1'];
  const params = [];

  if (filter === 'banned') conds.push('is_banned = 1');
  else if (filter === 'verified') conds.push('is_verified = 1');
  else if (filter === 'admin') conds.push("role = 'admin'");

  const cleanQ = String(q || '').trim().toLowerCase();
  if (cleanQ) {
    const like = `%${cleanQ}%`;
    conds.push('(lower(username) LIKE ? OR lower(email) LIKE ? OR lower(nickname) LIKE ? OR lower(faculty) LIKE ?)');
    params.push(like, like, like, like);
  }

  const where = conds.join(' AND ');
  const totalRow = await db.get(`SELECT COUNT(*) as cnt FROM users WHERE ${where}`, params);
  const rows = await db.all(
    `SELECT * FROM users WHERE ${where} ORDER BY id DESC LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );

  const onlineIds = hub.getOnlineUserIds();
  const users = rows.map((r) => ({
    ...sanitizeUser(r, { includePrivate: true }),
    is_online: onlineIds.has(Number(r.id)),
  }));

  return res.json({
    users,
    total: Number(totalRow?.cnt || 0),
    page,
    total_pages: Math.max(Math.ceil(Number(totalRow?.cnt || 0) / limit), 1),
  });
});

router.post('/users/:id/ban', async (req, res) => {
  const targetId = Number(req.params.id);
  if (targetId === Number(req.user.id)) {
    return res.status(400).json({ error: 'ไม่สามารถแบนบัญชีตัวเองได้' });
  }
  const target = await getUserById(targetId);
  if (!target) return res.status(404).json({ error: 'ไม่พบผู้ใช้' });

  const ban = Boolean(req.body?.ban);
  const reason = String(req.body?.reason || '').trim().slice(0, 200);

  await db.run('UPDATE users SET is_banned = ?, ban_reason = ? WHERE id = ?', [
    ban ? 1 : 0,
    ban ? reason : '',
    targetId,
  ]);

  if (ban) {
    hub.forceDisconnectUser(targetId, reason || 'บัญชีของคุณถูกระงับการใช้งานโดยแอดมิน');
  }

  await logAdminAction(
    req.user.id,
    ban ? 'BAN_USER' : 'UNBAN_USER',
    `@${target.username} (${target.nickname})${ban && reason ? ' — ' + reason : ''}`
  );

  const updated = await getUserById(targetId);
  return res.json({ user: sanitizeUser(updated, { includePrivate: true }) });
});

router.post('/users/:id/verify', async (req, res) => {
  const targetId = Number(req.params.id);
  const target = await getUserById(targetId);
  if (!target) return res.status(404).json({ error: 'ไม่พบผู้ใช้' });

  const verified = Boolean(req.body?.verified);
  await db.run('UPDATE users SET is_verified = ? WHERE id = ?', [verified ? 1 : 0, targetId]);

  await logAdminAction(
    req.user.id,
    verified ? 'VERIFY_STUDENT' : 'UNVERIFY_STUDENT',
    `@${target.username} (${target.nickname})`
  );

  const updated = await getUserById(targetId);
  return res.json({ user: sanitizeUser(updated, { includePrivate: true }) });
});

router.post('/users/:id/role', async (req, res) => {
  const targetId = Number(req.params.id);
  if (targetId === Number(req.user.id)) {
    return res.status(400).json({ error: 'ไม่สามารถเปลี่ยนสิทธิ์ของตัวเองได้' });
  }
  const target = await getUserById(targetId);
  if (!target) return res.status(404).json({ error: 'ไม่พบผู้ใช้' });

  const role = req.body?.role === 'admin' ? 'admin' : 'user';
  await db.run('UPDATE users SET role = ? WHERE id = ?', [role, targetId]);

  await logAdminAction(
    req.user.id,
    role === 'admin' ? 'PROMOTE_ADMIN' : 'DEMOTE_ADMIN',
    `@${target.username} -> ${role}`
  );

  const updated = await getUserById(targetId);
  return res.json({ user: sanitizeUser(updated, { includePrivate: true }) });
});

// 3. Reports Moderation Queue
router.get('/reports', async (req, res) => {
  const status = req.query.status || 'open';
  const rows =
    status === 'all'
      ? await db.all('SELECT * FROM reports ORDER BY id DESC LIMIT 100')
      : await db.all('SELECT * FROM reports WHERE status = ? ORDER BY id DESC LIMIT 100', [status]);

  const hydrated = [];
  for (const r of rows) {
    const reporter = await getUserById(r.reporter_id);
    const targetUser = r.target_user_id ? await getUserById(r.target_user_id) : null;
    const targetPost = r.target_post_id ? await db.get('SELECT id, category, content FROM posts WHERE id = ?', [r.target_post_id]) : null;
    hydrated.push({
      id: Number(r.id),
      reason: r.reason,
      details: r.details,
      status: r.status,
      admin_note: r.admin_note,
      created_at: r.created_at,
      resolved_at: r.resolved_at,
      reporter: reporter ? { id: Number(reporter.id), username: reporter.username, nickname: reporter.nickname } : null,
      target_user: targetUser ? sanitizeUser(targetUser, { includePrivate: true }) : null,
      target_post: targetPost || null,
    });
  }
  return res.json({ reports: hydrated });
});

router.post('/reports/:id/resolve', async (req, res) => {
  const reportId = Number(req.params.id);
  const report = await db.get('SELECT * FROM reports WHERE id = ?', [reportId]);
  if (!report) return res.status(404).json({ error: 'ไม่พบรายการแจ้งรายงาน' });

  const action = req.body?.action || 'resolve'; // 'dismiss' | 'resolve' | 'ban_user' | 'delete_post'
  const note = String(req.body?.note || '').trim().slice(0, 240);
  const now = new Date().toISOString();

  if (action === 'ban_user' && report.target_user_id) {
    await db.run('UPDATE users SET is_banned = 1, ban_reason = ? WHERE id = ?', [
      note || report.reason,
      report.target_user_id,
    ]);
    hub.forceDisconnectUser(report.target_user_id, note || report.reason);
  }
  if (action === 'delete_post' && report.target_post_id) {
    await db.run('DELETE FROM posts WHERE id = ?', [report.target_post_id]);
  }

  const finalStatus = action === 'dismiss' ? 'dismissed' : 'resolved';
  await db.run(
    'UPDATE reports SET status = ?, admin_note = ?, resolved_by = ?, resolved_at = ? WHERE id = ?',
    [finalStatus, note || action, req.user.id, now, reportId]
  );

  await logAdminAction(req.user.id, `REPORT_${action.toUpperCase()}`, `Report #${reportId} (${report.reason})`);
  return res.json({ ok: true });
});

// 4. Community Post Moderation (Reveals anonymous author to Admins for safety)
router.get('/posts', async (req, res) => {
  const rows = await db.all('SELECT * FROM posts ORDER BY id DESC LIMIT 60');
  const posts = [];
  for (const p of rows) {
    const author = await getUserById(p.user_id);
    posts.push({
      id: Number(p.id),
      category: p.category,
      content: p.content,
      is_anonymous: Boolean(p.is_anonymous),
      created_at: p.created_at,
      real_author: author ? { id: Number(author.id), username: author.username, nickname: author.nickname, campus: author.campus } : null,
    });
  }
  return res.json({ posts });
});

router.delete('/posts/:id', async (req, res) => {
  const postId = Number(req.params.id);
  const post = await db.get('SELECT id, content FROM posts WHERE id = ?', [postId]);
  if (!post) return res.status(404).json({ error: 'ไม่พบโพสต์' });
  await db.run('DELETE FROM posts WHERE id = ?', [postId]);
  await logAdminAction(req.user.id, 'DELETE_POST', `Post #${postId}: ${post.content.slice(0, 60)}`);
  return res.json({ ok: true });
});

// 5. Campus-Wide Live Broadcast Announcements
router.get('/announcements', async (req, res) => {
  const rows = await db.all('SELECT * FROM announcements ORDER BY id DESC LIMIT 20');
  return res.json({ announcements: rows });
});

router.post('/announcements', async (req, res) => {
  const title = String(req.body?.title || '').trim().slice(0, 120);
  const message = String(req.body?.message || '').trim().slice(0, 400);
  if (!title || !message) {
    return res.status(400).json({ error: 'กรุณากรอกหัวข้อและข้อความประกาศ' });
  }
  const now = new Date().toISOString();
  const id = await db.insert(
    'INSERT INTO announcements (admin_id, title, message, is_active, created_at) VALUES (?, ?, ?, 1, ?)',
    [req.user.id, title, message, now]
  );
  const created = await db.get('SELECT * FROM announcements WHERE id = ?', [id]);

  // Push live to all connected users!
  hub.broadcastAll({ type: 'announcement', announcement: created });
  await logAdminAction(req.user.id, 'PUBLISH_ANNOUNCEMENT', title);
  return res.status(201).json({ announcement: created });
});

router.delete('/announcements/:id', async (req, res) => {
  const id = Number(req.params.id);
  await db.run('UPDATE announcements SET is_active = 0 WHERE id = ?', [id]);
  hub.broadcastAll({ type: 'announcement_removed', id });
  await logAdminAction(req.user.id, 'DISABLE_ANNOUNCEMENT', `Announcement #${id}`);
  return res.json({ ok: true });
});

// 6. Admin Audit Logs
router.get('/logs', async (req, res) => {
  const rows = await db.all(
    `SELECT l.*, u.username as admin_username, u.nickname as admin_nickname
     FROM admin_logs l
     LEFT JOIN users u ON u.id = l.admin_id
     ORDER BY l.id DESC LIMIT 60`
  );
  return res.json({ logs: rows });
});

module.exports = router;
