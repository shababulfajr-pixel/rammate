const express = require('express');
const { db, DEFAULT_AVATAR, sanitizeUser, getUserById } = require('../db');
const {
  hashPassword,
  verifyPassword,
  setSessionCookie,
  clearSessionCookie,
} = require('../auth');

const router = express.Router();

router.get('/me', async (req, res) => {
  if (!req.user) {
    return res.json({ user: null });
  }
  if (req.user.is_banned) {
    clearSessionCookie(res);
    return res.json({ user: null, banned: true, reason: req.user.ban_reason || '' });
  }
  return res.json({ user: sanitizeUser(req.user, { includePrivate: true }) });
});

router.post('/register', async (req, res) => {
  try {
    const {
      username,
      email,
      password,
      nickname,
      faculty = 'คณะมนุษยศาสตร์',
      campus = 'หัวหมาก',
      year_label = 'รหัส 67',
      intent = 'all',
      avatar,
    } = req.body || {};

    const cleanUser = String(username || '').trim().toLowerCase().replace(/[^a-z0-9_.-]/g, '');
    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanNick = String(nickname || cleanUser).trim();

    if (!cleanUser || cleanUser.length < 3 || cleanUser.length > 30) {
      return res.status(400).json({ error: 'ชื่อผู้ใช้ต้องมี 3–30 ตัวอักษร (ภาษาอังกฤษ/ตัวเลข)' });
    }
    if (!cleanEmail || !cleanEmail.includes('@')) {
      return res.status(400).json({ error: 'กรุณากรอกอีเมลให้ถูกต้อง' });
    }
    if (!password || String(password).length < 4) {
      return res.status(400).json({ error: 'รหัสผ่านต้องมีอย่างน้อย 4 ตัวอักษร' });
    }
    if (!cleanNick) {
      return res.status(400).json({ error: 'กรุณากรอกชื่อเล่น' });
    }

    const exists = await db.get('SELECT id FROM users WHERE lower(username) = ? OR lower(email) = ?', [
      cleanUser,
      cleanEmail,
    ]);
    if (exists) {
      return res.status(409).json({ error: 'ชื่อผู้ใช้หรืออีเมลนี้ถูกใช้งานแล้ว' });
    }

    const now = new Date().toISOString();
    const avatarObj = { ...DEFAULT_AVATAR, ...(avatar && typeof avatar === 'object' ? avatar : {}) };
    const passwordHash = hashPassword(String(password));

    const newUserId = await db.insert(
      `INSERT INTO users (username, email, password_hash, nickname, faculty, campus, year_label, intent, bio, interests, avatar_json, role, is_verified, is_banned, allow_blind_chat, is_demo_peer, last_seen_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'user', 0, 0, 1, 0, ?, ?)`,
      [
        cleanUser,
        cleanEmail,
        passwordHash,
        cleanNick.slice(0, 40),
        String(faculty).slice(0, 60),
        String(campus).slice(0, 40),
        String(year_label).slice(0, 20),
        ['friend', 'dating', 'study', 'all'].includes(intent) ? intent : 'all',
        `สวัสดี! เราชื่อ${cleanNick} เด็ก ม.ราม วิทยาเขต${campus} ยินดีที่ได้รู้จักนะ`,
        JSON.stringify(['หาเพื่อนใหม่', 'คาเฟ่หน้าม.', 'ดูหนัง']),
        JSON.stringify(avatarObj),
        now,
        now,
      ]
    );

    setSessionCookie(res, newUserId);
    const created = await getUserById(newUserId);
    return res.status(201).json({ user: sanitizeUser(created, { includePrivate: true }) });
  } catch (err) {
    console.error('Register error:', err);
    return res.status(500).json({ error: 'สมัครสมาชิกไม่สำเร็จ กรุณาลองใหม่อีกครั้ง' });
  }
});

router.post('/login', async (req, res) => {
  try {
    const { identifier, password } = req.body || {};
    const cleanId = String(identifier || '').trim().toLowerCase();
    if (!cleanId || !password) {
      return res.status(400).json({ error: 'กรุณากรอกชื่อผู้ใช้/อีเมล และรหัสผ่าน' });
    }

    const user = await db.get('SELECT * FROM users WHERE lower(username) = ? OR lower(email) = ?', [
      cleanId,
      cleanId,
    ]);

    if (!user || !verifyPassword(String(password), user.password_hash)) {
      return res.status(401).json({ error: 'ชื่อผู้ใช้/อีเมล หรือรหัสผ่านไม่ถูกต้อง' });
    }
    if (user.is_banned) {
      return res.status(403).json({
        error: `บัญชีนี้ถูกระงับการใช้งาน${user.ban_reason ? `: ${user.ban_reason}` : ''}`,
      });
    }

    await db.run('UPDATE users SET last_seen_at = ? WHERE id = ?', [new Date().toISOString(), user.id]);
    setSessionCookie(res, user.id);
    return res.json({ user: sanitizeUser(user, { includePrivate: true }) });
  } catch (err) {
    console.error('Login error:', err);
    return res.status(500).json({ error: 'เข้าสู่ระบบไม่สำเร็จ' });
  }
});

router.post('/logout', (req, res) => {
  clearSessionCookie(res);
  return res.json({ ok: true });
});

module.exports = router;
