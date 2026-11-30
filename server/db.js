const path = require('path');
const fs = require('fs');
const { hashPassword } = require('./auth');

const USE_POSTGRES = Boolean(process.env.DATABASE_URL);
const DB_ENGINE = USE_POSTGRES ? 'postgresql' : 'sqlite';

let pgPool = null;
let sqliteDb = null;

function convertPlaceholdersToPg(sql) {
  let idx = 0;
  return sql.replace(/\?/g, () => `$${++idx}`);
}

const db = {
  engine: DB_ENGINE,

  async get(sql, params = []) {
    if (USE_POSTGRES) {
      const res = await pgPool.query(convertPlaceholdersToPg(sql), params);
      return res.rows[0] || null;
    }
    return sqliteDb.prepare(sql).get(...params) || null;
  },

  async all(sql, params = []) {
    if (USE_POSTGRES) {
      const res = await pgPool.query(convertPlaceholdersToPg(sql), params);
      return res.rows;
    }
    return sqliteDb.prepare(sql).all(...params);
  },

  async run(sql, params = []) {
    if (USE_POSTGRES) {
      const res = await pgPool.query(convertPlaceholdersToPg(sql), params);
      return { changes: res.rowCount || 0 };
    }
    const info = sqliteDb.prepare(sql).run(...params);
    return { changes: info.changes || 0, lastInsertRowid: Number(info.lastInsertRowid || 0) };
  },

  async insert(sql, params = []) {
    if (USE_POSTGRES) {
      const pgSql = convertPlaceholdersToPg(sql) + ' RETURNING id';
      const res = await pgPool.query(pgSql, params);
      return Number(res.rows[0]?.id || 0);
    }
    const info = sqliteDb.prepare(sql).run(...params);
    return Number(info.lastInsertRowid || 0);
  },

  async exec(sql) {
    if (USE_POSTGRES) {
      await pgPool.query(sql);
      return;
    }
    sqliteDb.exec(sql);
  },

  async close() {
    if (pgPool) await pgPool.end();
    if (sqliteDb && typeof sqliteDb.close === 'function') sqliteDb.close();
  },
};

const DEFAULT_AVATAR = {
  bg: 'cream',
  skin: 'warm',
  hairStyle: 'curtain',
  hairColor: 'espresso',
  eyes: 'round',
  mouth: 'smile',
  outfit: 'ru_uniform',
  accessory: 'none',
};

function sanitizeUser(row, options = {}) {
  if (!row) return null;
  const includePrivate = Boolean(options.includePrivate);
  let avatar = DEFAULT_AVATAR;
  let interests = [];
  try {
    avatar = JSON.parse(row.avatar_json || '{}');
  } catch {}
  try {
    interests = JSON.parse(row.interests || '[]');
  } catch {}

  const base = {
    id: Number(row.id),
    username: row.username,
    nickname: row.nickname,
    faculty: row.faculty,
    campus: row.campus,
    year_label: row.year_label,
    intent: row.intent,
    bio: row.bio || '',
    interests,
    social_handle: row.social_handle || '',
    avatar: { ...DEFAULT_AVATAR, ...avatar },
    role: row.role || 'user',
    is_verified: Boolean(row.is_verified),
    is_banned: Boolean(row.is_banned),
    ban_reason: row.ban_reason || '',
    allow_blind_chat: Boolean(row.allow_blind_chat),
    is_demo_peer: Boolean(row.is_demo_peer),
    last_seen_at: row.last_seen_at || row.created_at,
    created_at: row.created_at,
  };
  if (includePrivate) {
    base.email = row.email;
  }
  return base;
}

async function getUserById(id) {
  return db.get('SELECT * FROM users WHERE id = ?', [Number(id)]);
}

let initPromise = null;

async function initDatabase() {
  if (initPromise) return initPromise;
  initPromise = _initDatabaseImpl();
  return initPromise;
}

async function _initDatabaseImpl() {
  if (USE_POSTGRES) {
    const { Pool } = require('pg');
    const connStr = process.env.DATABASE_URL;
    let host = '';
    try {
      host = new URL(connStr).hostname || '';
    } catch {}
    // Render internal DB hostnames (e.g. dpg-xxx-a) have no dots and reject SSL; external hosts require SSL
    const looksInternal =
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === 'postgres' ||
      !host.includes('.');
    const initialSsl =
      process.env.PG_SSL === 'false'
        ? false
        : process.env.PG_SSL === 'true'
          ? { rejectUnauthorized: false }
          : looksInternal
            ? false
            : { rejectUnauthorized: false };

    const makePool = (sslOpt) =>
      new Pool({
        connectionString: connStr,
        max: Number(process.env.PG_POOL_MAX) || (process.env.VERCEL ? 5 : 30),
        idleTimeoutMillis: 30000,
        connectionTimeoutMillis: 10000,
        ssl: sslOpt,
      });

    pgPool = makePool(initialSsl);
    try {
      await pgPool.query('SELECT 1');
    } catch (err) {
      const msg = String(err.message || '');
      if (msg.includes('SSL') || msg.includes('pg_hba.conf')) {
        await pgPool.end().catch(() => {});
        const fallbackSsl = initialSsl ? false : { rejectUnauthorized: false };
        console.log(`[DB] Retrying PostgreSQL connection with ssl=${Boolean(fallbackSsl)}`);
        pgPool = makePool(fallbackSsl);
        await pgPool.query('SELECT 1');
      } else {
        throw err;
      }
    }
    console.log('[DB] Connected to PostgreSQL pool (production mode)');
  } else {
    const { DatabaseSync } = require('node:sqlite');
    const dataDir = process.env.VERCEL ? '/tmp' : path.join(__dirname, '..', 'data');
    if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
    const dbPath = path.join(dataDir, 'rammate.db');
    sqliteDb = new DatabaseSync(dbPath);
    sqliteDb.exec('PRAGMA journal_mode = WAL;');
    sqliteDb.exec('PRAGMA synchronous = NORMAL;');
    sqliteDb.exec('PRAGMA cache_size = -32000;');
    sqliteDb.exec('PRAGMA foreign_keys = ON;');
    console.log(`[DB] Connected to SQLite WAL (${dbPath})`);
  }

  const pk = USE_POSTGRES ? 'SERIAL PRIMARY KEY' : 'INTEGER PRIMARY KEY AUTOINCREMENT';

  const schemaStatements = [
    `CREATE TABLE IF NOT EXISTS users (
      id ${pk},
      username TEXT UNIQUE NOT NULL,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      nickname TEXT NOT NULL,
      faculty TEXT DEFAULT 'คณะมนุษยศาสตร์',
      campus TEXT DEFAULT 'หัวหมาก',
      year_label TEXT DEFAULT 'รหัส 67',
      intent TEXT DEFAULT 'all',
      bio TEXT DEFAULT '',
      interests TEXT DEFAULT '[]',
      social_handle TEXT DEFAULT '',
      avatar_json TEXT NOT NULL,
      role TEXT DEFAULT 'user',
      is_verified INTEGER DEFAULT 0,
      is_banned INTEGER DEFAULT 0,
      ban_reason TEXT DEFAULT '',
      allow_blind_chat INTEGER DEFAULT 1,
      is_demo_peer INTEGER DEFAULT 0,
      last_seen_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS rooms (
      id ${pk},
      type TEXT NOT NULL,
      blind_mode TEXT DEFAULT NULL,
      user1_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      user2_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      user1_codename TEXT DEFAULT NULL,
      user2_codename TEXT DEFAULT NULL,
      user1_revealed INTEGER DEFAULT 0,
      user2_revealed INTEGER DEFAULT 0,
      is_revealed INTEGER DEFAULT 0,
      status TEXT DEFAULT 'active',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS messages (
      id ${pk},
      room_id INTEGER NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
      sender_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      content TEXT NOT NULL,
      msg_type TEXT DEFAULT 'text',
      created_at TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS posts (
      id ${pk},
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      category TEXT NOT NULL,
      content TEXT NOT NULL,
      is_anonymous INTEGER DEFAULT 0,
      created_at TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS post_likes (
      post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      PRIMARY KEY (post_id, user_id)
    )`,
    `CREATE TABLE IF NOT EXISTS post_comments (
      id ${pk},
      post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      content TEXT NOT NULL,
      created_at TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS waves (
      id ${pk},
      from_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      to_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      mode TEXT NOT NULL,
      created_at TEXT NOT NULL,
      UNIQUE (from_user_id, to_user_id)
    )`,
    `CREATE TABLE IF NOT EXISTS blocks (
      blocker_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      blocked_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL,
      PRIMARY KEY (blocker_id, blocked_id)
    )`,
    `CREATE TABLE IF NOT EXISTS reports (
      id ${pk},
      reporter_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      target_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      target_post_id INTEGER REFERENCES posts(id) ON DELETE SET NULL,
      reason TEXT NOT NULL,
      details TEXT DEFAULT '',
      status TEXT DEFAULT 'open',
      admin_note TEXT DEFAULT '',
      resolved_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL,
      resolved_at TEXT DEFAULT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS announcements (
      id ${pk},
      admin_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      is_active INTEGER DEFAULT 1,
      created_at TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS admin_logs (
      id ${pk},
      admin_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      action TEXT NOT NULL,
      target_info TEXT DEFAULT '',
      created_at TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS blind_queue (
      user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      mode TEXT DEFAULT 'all',
      campus TEXT DEFAULT 'all',
      created_at TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS push_subscriptions (
      id ${pk},
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      endpoint TEXT UNIQUE NOT NULL,
      p256dh TEXT NOT NULL,
      auth TEXT NOT NULL,
      user_agent TEXT DEFAULT '',
      created_at TEXT NOT NULL
    )`,
    // Production indexes for 5,000++ users & fast cursor pagination
    `CREATE INDEX IF NOT EXISTS idx_users_discover ON users(is_banned, campus, intent, id DESC)`,
    `CREATE INDEX IF NOT EXISTS idx_rooms_u1 ON rooms(user1_id, status, updated_at DESC)`,
    `CREATE INDEX IF NOT EXISTS idx_rooms_u2 ON rooms(user2_id, status, updated_at DESC)`,
    `CREATE INDEX IF NOT EXISTS idx_rooms_pair ON rooms(user1_id, user2_id)`,
    `CREATE INDEX IF NOT EXISTS idx_messages_room ON messages(room_id, id DESC)`,
    `CREATE INDEX IF NOT EXISTS idx_posts_cat ON posts(category, id DESC)`,
    `CREATE INDEX IF NOT EXISTS idx_posts_id ON posts(id DESC)`,
    `CREATE INDEX IF NOT EXISTS idx_reports_status ON reports(status, id DESC)`,
    `CREATE INDEX IF NOT EXISTS idx_blocks_blocked ON blocks(blocked_id)`,
    `CREATE INDEX IF NOT EXISTS idx_push_user ON push_subscriptions(user_id)`,
  ];

  for (const stmt of schemaStatements) {
    await db.exec(stmt);
  }

  // Safe migration for existing SQLite DBs created before v2
  if (!USE_POSTGRES) {
    const cols = sqliteDb.prepare('PRAGMA table_info(users)').all().map((c) => c.name);
    const additions = [
      ['role', "TEXT DEFAULT 'user'"],
      ['is_verified', 'INTEGER DEFAULT 0'],
      ['is_banned', 'INTEGER DEFAULT 0'],
      ['ban_reason', "TEXT DEFAULT ''"],
      ['last_seen_at', "TEXT DEFAULT ''"],
    ];
    for (const [col, def] of additions) {
      if (!cols.includes(col)) {
        sqliteDb.exec(`ALTER TABLE users ADD COLUMN ${col} ${def}`);
      }
    }
  }

  await seedInitialData();
}

async function seedInitialData() {
  const now = new Date().toISOString();
  const adminUser = process.env.ADMIN_USERNAME || 'admin';
  const adminEmail = process.env.ADMIN_EMAIL || 'admin@rammate.app';
  const adminPass = process.env.ADMIN_PASSWORD || 'adminram1234';

  // Purge any previously seeded bot/demo accounts from existing live databases (cascades fake posts/rooms/messages)
  await db.run("DELETE FROM users WHERE is_demo_peer = 1 OR username = 'demo_ram'");

  // Ensure Admin account always exists
  const existingAdmin = await db.get('SELECT id FROM users WHERE username = ?', [adminUser]);
  let adminId = existingAdmin ? Number(existingAdmin.id) : 0;
  if (!existingAdmin) {
    adminId = await db.insert(
      `INSERT INTO users (username, email, password_hash, nickname, faculty, campus, year_label, intent, bio, interests, social_handle, avatar_json, role, is_verified, allow_blind_chat, is_demo_peer, last_seen_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'admin', 1, 0, 0, ?, ?)`,
      [
        adminUser,
        adminEmail,
        hashPassword(adminPass),
        'แอดมิน RamMate',
        'คณะรัฐศาสตร์',
        'หัวหมาก',
        'Admin',
        'all',
        'ผู้ดูแลระบบคอมมูนิตี้นักศึกษา ม.รามคำแหง ดูแลความปลอดภัยและกิจกรรมในแอป 🛡️',
        JSON.stringify(['ดูแลระบบ', 'กิจกรรมม.ราม', 'หัวหมาก', 'บางนา']),
        '',
        JSON.stringify({
          bg: 'navy',
          skin: 'warm',
          hairStyle: 'short',
          hairColor: 'black',
          eyes: 'almond',
          mouth: 'smile',
          outfit: 'ru_uniform',
          accessory: 'glasses',
        }),
        now,
        now,
      ]
    );
  }

  // Ensure at least one welcome announcement exists on a fresh DB
  const annCount = await db.get('SELECT COUNT(*) as cnt FROM announcements');
  if (Number(annCount?.cnt || 0) === 0 && adminId) {
    await db.insert(
      `INSERT INTO announcements (admin_id, title, message, is_active, created_at)
       VALUES (?, ?, ?, 1, ?)`,
      [
        adminId,
        'ยินดีต้อนรับสู่ RamMate ม.ราม!',
        'พื้นที่หาเพื่อน หาคู่ คอมมู และสุ่มแชท Blind Chat สำหรับนักศึกษา ม.รามคำแหง ตัวจริง 100% (ไม่มีบอท)',
        now,
      ]
    );
  }
}

module.exports = {
  db,
  DB_ENGINE,
  DEFAULT_AVATAR,
  sanitizeUser,
  getUserById,
  initDatabase,
};
