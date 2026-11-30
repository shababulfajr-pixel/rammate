const crypto = require('crypto');

const IS_PROD = process.env.NODE_ENV === 'production';
const SESSION_SECRET =
  process.env.SESSION_SECRET || 'rammate-dev-secret-change-in-production-2026';
const COOKIE_NAME = 'rammate_session';

if (IS_PROD && SESSION_SECRET.startsWith('rammate-dev-secret')) {
  console.warn('[SECURITY WARNING] Please set a strong SESSION_SECRET in production environment variables!');
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password, storedHash) {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, key] = storedHash.split(':');
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(key, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

function signSession(userId) {
  const payload = Buffer.from(
    JSON.stringify({ uid: Number(userId), iat: Date.now() })
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

function verifySession(token) {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const [payload, sig] = token.split('.');
  const expected = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expBuf)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    return typeof data.uid === 'number' ? data.uid : null;
  } catch {
    return null;
  }
}

function setSessionCookie(res, userId) {
  const token = signSession(userId);
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    secure: IS_PROD && process.env.COOKIE_SECURE !== 'false',
    sameSite: 'lax',
    maxAge: 1000 * 60 * 60 * 24 * 14,
    path: '/',
  });
}

function clearSessionCookie(res) {
  res.clearCookie(COOKIE_NAME, { path: '/' });
}

function parseCookiesFromHeader(cookieHeader) {
  const out = {};
  if (!cookieHeader) return out;
  cookieHeader.split(';').forEach((part) => {
    const idx = part.indexOf('=');
    if (idx > -1) {
      const k = part.slice(0, idx).trim();
      const v = decodeURIComponent(part.slice(idx + 1).trim());
      out[k] = v;
    }
  });
  return out;
}

function requireAuth(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ error: 'กรุณาเข้าสู่ระบบก่อน' });
  }
  if (req.user.is_banned) {
    clearSessionCookie(res);
    return res.status(403).json({
      error: `บัญชีของคุณถูกระงับการใช้งาน${req.user.ban_reason ? `: ${req.user.ban_reason}` : ''}`,
    });
  }
  next();
}

function requireAdmin(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ error: 'กรุณาเข้าสู่ระบบก่อน' });
  }
  if (req.user.is_banned) {
    return res.status(403).json({ error: 'บัญชีถูกระงับการใช้งาน' });
  }
  if (req.user.role !== 'admin') {
    return res.status(403).json({ error: 'เฉพาะผู้ดูแลระบบ (Admin) เท่านั้นที่เข้าถึงส่วนนี้ได้' });
  }
  next();
}

module.exports = {
  COOKIE_NAME,
  hashPassword,
  verifyPassword,
  signSession,
  verifySession,
  setSessionCookie,
  clearSessionCookie,
  parseCookiesFromHeader,
  requireAuth,
  requireAdmin,
};
