const express = require('express');
const { db, sanitizeUser, getUserById } = require('../db');
const { requireAuth } = require('../auth');

const router = express.Router();

async function hydratePost(postRow, currentUserId) {
  const authorRow = await getUserById(postRow.user_id);
  const authorFull = sanitizeUser(authorRow);
  const isAnon = Boolean(postRow.is_anonymous);

  const likeCountRow = await db.get('SELECT COUNT(*) as cnt FROM post_likes WHERE post_id = ?', [
    postRow.id,
  ]);
  const likedRow = currentUserId
    ? await db.get('SELECT 1 FROM post_likes WHERE post_id = ? AND user_id = ?', [
        postRow.id,
        currentUserId,
      ])
    : null;

  const commentRows = await db.all(
    'SELECT * FROM post_comments WHERE post_id = ? ORDER BY id ASC LIMIT 50',
    [postRow.id]
  );
  const comments = [];
  for (const c of commentRows) {
    const cu = sanitizeUser(await getUserById(c.user_id));
    if (!cu || cu.is_banned) continue;
    comments.push({
      id: Number(c.id),
      content: c.content,
      created_at: c.created_at,
      author: {
        id: cu.id,
        nickname: cu.nickname,
        faculty: cu.faculty,
        campus: cu.campus,
        is_verified: cu.is_verified,
        avatar: cu.avatar,
      },
    });
  }

  return {
    id: Number(postRow.id),
    category: postRow.category,
    content: postRow.content,
    is_anonymous: isAnon,
    created_at: postRow.created_at,
    like_count: Number(likeCountRow?.cnt || 0),
    liked_by_me: Boolean(likedRow),
    can_delete: Number(postRow.user_id) === Number(currentUserId),
    comments,
    author: isAnon
      ? {
          id: Number(postRow.user_id) === Number(currentUserId) ? authorFull.id : null,
          nickname: 'นักศึกษา ม.ราม (ไม่ระบุตัวตน)',
          faculty: 'ซ่อนชื่อคณะ',
          campus: authorFull.campus,
          year_label: '',
          is_verified: false,
          avatar: authorFull.avatar,
          is_anonymous: true,
        }
      : {
          id: authorFull.id,
          nickname: authorFull.nickname,
          faculty: authorFull.faculty,
          campus: authorFull.campus,
          year_label: authorFull.year_label,
          is_verified: authorFull.is_verified,
          avatar: authorFull.avatar,
          is_anonymous: false,
        },
  };
}

// Cursor-paginated Community feed for 5,000++ users
router.get('/posts', requireAuth, async (req, res) => {
  const { category = 'ทั้งหมด' } = req.query;
  const limit = Math.min(Math.max(Number(req.query.limit) || 20, 1), 50);
  const before = req.query.before ? Number(req.query.before) : null;

  const conds = [
    'u.is_banned = 0',
    'NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.blocker_id = ? AND b.blocked_id = p.user_id) OR (b.blocker_id = p.user_id AND b.blocked_id = ?))',
  ];
  const params = [req.user.id, req.user.id];

  if (category && category !== 'ทั้งหมด') {
    conds.push('p.category = ?');
    params.push(String(category));
  }
  if (before) {
    conds.push('p.id < ?');
    params.push(before);
  }

  const rows = await db.all(
    `SELECT p.* FROM posts p
     JOIN users u ON u.id = p.user_id
     WHERE ${conds.join(' AND ')}
     ORDER BY p.id DESC LIMIT ?`,
    [...params, limit + 1]
  );

  const hasMore = rows.length > limit;
  const slice = hasMore ? rows.slice(0, limit) : rows;
  const posts = [];
  for (const r of slice) {
    posts.push(await hydratePost(r, req.user.id));
  }

  return res.json({
    posts,
    has_more: hasMore,
    next_cursor: posts.length ? posts[posts.length - 1].id : null,
  });
});

router.post('/posts', requireAuth, async (req, res) => {
  try {
    const { category = 'ทั่วไป', content, is_anonymous = false } = req.body || {};
    const clean = String(content || '').trim();
    if (!clean || clean.length < 2) {
      return res.status(400).json({ error: 'กรุณาเขียนข้อความอย่างน้อย 2 ตัวอักษร' });
    }

    const allowedCats = ['ทั่วไป', 'หัวหมาก', 'บางนา', 'หาเพื่อนติว', 'หาเพื่อน/หาคู่', 'รีวิววิชา'];
    const safeCat = allowedCats.includes(category) ? category : 'ทั่วไป';

    const postId = await db.insert(
      'INSERT INTO posts (user_id, category, content, is_anonymous, created_at) VALUES (?, ?, ?, ?, ?)',
      [req.user.id, safeCat, clean.slice(0, 600), is_anonymous ? 1 : 0, new Date().toISOString()]
    );

    const row = await db.get('SELECT * FROM posts WHERE id = ?', [postId]);
    return res.status(201).json({ post: await hydratePost(row, req.user.id) });
  } catch (err) {
    console.error('Create post error:', err);
    return res.status(500).json({ error: 'สร้างโพสต์ไม่สำเร็จ' });
  }
});

router.delete('/posts/:id', requireAuth, async (req, res) => {
  const postId = Number(req.params.id);
  const post = await db.get('SELECT * FROM posts WHERE id = ?', [postId]);
  if (!post) return res.status(404).json({ error: 'ไม่พบโพสต์' });
  if (Number(post.user_id) !== Number(req.user.id) && req.user.role !== 'admin') {
    return res.status(403).json({ error: 'ไม่มีสิทธิ์ลบโพสต์นี้' });
  }
  await db.run('DELETE FROM posts WHERE id = ?', [postId]);
  return res.json({ ok: true });
});

router.post('/posts/:id/like', requireAuth, async (req, res) => {
  try {
    const postId = Number(req.params.id);
    const row = await db.get('SELECT * FROM posts WHERE id = ?', [postId]);
    if (!row) return res.status(404).json({ error: 'ไม่พบโพสต์' });

    const existing = await db.get('SELECT 1 FROM post_likes WHERE post_id = ? AND user_id = ?', [
      postId,
      req.user.id,
    ]);
    if (existing) {
      await db.run('DELETE FROM post_likes WHERE post_id = ? AND user_id = ?', [postId, req.user.id]);
    } else {
      await db.run(
        'INSERT INTO post_likes (post_id, user_id) VALUES (?, ?) ON CONFLICT (post_id, user_id) DO NOTHING',
        [postId, req.user.id]
      );
    }
    return res.json({ post: await hydratePost(row, req.user.id) });
  } catch (err) {
    console.error('Like post error:', err);
    return res.status(500).json({ error: 'กดถูกใจไม่สำเร็จ' });
  }
});

router.post('/posts/:id/comments', requireAuth, async (req, res) => {
  const postId = Number(req.params.id);
  const clean = String(req.body?.content || '').trim();
  if (!clean) {
    return res.status(400).json({ error: 'กรุณาพิมพ์ความคิดเห็น' });
  }
  const post = await db.get('SELECT * FROM posts WHERE id = ?', [postId]);
  if (!post) return res.status(404).json({ error: 'ไม่พบโพสต์' });

  await db.insert(
    'INSERT INTO post_comments (post_id, user_id, content, created_at) VALUES (?, ?, ?, ?)',
    [postId, req.user.id, clean.slice(0, 300), new Date().toISOString()]
  );
  return res.status(201).json({ post: await hydratePost(post, req.user.id) });
});

module.exports = router;
