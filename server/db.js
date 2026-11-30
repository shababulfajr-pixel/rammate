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
    // Production indexes for 5,000++ users & fast cursor pagination
    `CREATE INDEX IF NOT EXISTS idx_users_discover ON users(is_banned, campus, intent, id DESC)`,
    `CREATE INDEX IF NOT EXISTS idx_rooms_u1 ON rooms(user1_id, status, updated_at DESC)`,
    `CREATE INDEX IF NOT EXISTS idx_rooms_u2 ON rooms(user2_id, status, updated_at DESC)`,
    `CREATE INDEX IF NOT EXISTS idx_messages_room ON messages(room_id, id DESC)`,
    `CREATE INDEX IF NOT EXISTS idx_posts_cat ON posts(category, id DESC)`,
    `CREATE INDEX IF NOT EXISTS idx_posts_id ON posts(id DESC)`,
    `CREATE INDEX IF NOT EXISTS idx_reports_status ON reports(status, id DESC)`,
    `CREATE INDEX IF NOT EXISTS idx_blocks_blocked ON blocks(blocked_id)`,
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
        'LINE OA: @rammate.ru',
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

  // Seed initial demo students & posts only if DB has <= 1 user (just admin)
  const cntRow = await db.get('SELECT COUNT(*) as cnt FROM users');
  if (Number(cntRow.cnt) > 1) return;

  const demoPass = hashPassword('rammate1234');
  const seedUsers = [
    {
      username: 'mind_humanities',
      email: 'mind@rammate.demo',
      nickname: 'มายด์',
      faculty: 'คณะมนุษยศาสตร์',
      campus: 'หัวหมาก',
      year_label: 'รหัส 67',
      intent: 'all',
      bio: 'เอกอิ๊งหัวหมาก ชอบนั่งอ่านหนังสือคาเฟ่หลังราม หาเพื่อนไปกินหมาล่ากับคนคุยที่คุยกันรู้เรื่อง ☕✨',
      interests: ['คาเฟ่หน้าม.', 'หมาล่า', 'ดูหนัง', 'ฟังเพลงอินดี้', 'ติวสอบ'],
      social_handle: 'IG: @mind.ru67',
      is_verified: 1,
      is_demo_peer: 1,
      avatar: { bg: 'blush', skin: 'ivory', hairStyle: 'long', hairColor: 'chestnut', eyes: 'sparkle', mouth: 'smile', outfit: 'cardigan', accessory: 'ribbon' },
    },
    {
      username: 'non_law',
      email: 'non@rammate.demo',
      nickname: 'นนท์',
      faculty: 'คณะนิติศาสตร์',
      campus: 'หัวหมาก',
      year_label: 'รหัส 66',
      intent: 'friend',
      bio: 'เด็กนิติสายอ่านประมวล ตึก KLB คือบ้านหลังที่สอง เย็นๆ ชอบไปวิ่ง กกท. ใครหาเพื่อนติวกฎหมายทักได้!',
      interests: ['วิ่งกกท.', 'ติวสอบ', 'กาแฟดำ', 'ฟุตบอล'],
      social_handle: 'IG: @non.lawru',
      is_verified: 1,
      is_demo_peer: 1,
      avatar: { bg: 'sky', skin: 'warm', hairStyle: 'curtain', hairColor: 'black', eyes: 'almond', mouth: 'smirk', outfit: 'ru_uniform', accessory: 'glasses' },
    },
    {
      username: 'fern_masscomm',
      email: 'fern@rammate.demo',
      nickname: 'เฟิร์น',
      faculty: 'คณะสื่อสารมวลชน',
      campus: 'หัวหมาก',
      year_label: 'รหัส 67',
      intent: 'dating',
      bio: 'ชอบถ่ายรูปฟิล์ม เดินตลาดนัด กกท. ตอนเย็น อยากเจอคนใจดี ชอบคุยยาวๆ ใน Blind Chat ก่อนเปิดหน้า 📷',
      interests: ['ถ่ายรูปฟิล์ม', 'ตลาดนัดกกท.', 'แมว', 'คาเฟ่หน้าม.'],
      social_handle: 'IG: @fernfilm.ru',
      is_verified: 1,
      is_demo_peer: 1,
      avatar: { bg: 'peach', skin: 'porcelain', hairStyle: 'bob', hairColor: 'caramel', eyes: 'wink', mouth: 'cat', outfit: 'street', accessory: 'headphones' },
    },
    {
      username: 'phum_eng',
      email: 'phum@rammate.demo',
      nickname: 'ภูมิ',
      faculty: 'คณะวิศวกรรมศาสตร์',
      campus: 'หัวหมาก',
      year_label: 'รหัส 66',
      intent: 'dating',
      bio: 'วิศวะคอม ม.ราม สายเขียนโค้ด+เล่นเกมดึกๆ หาคนคุยแก้เหงาช่วงใกล้สอบ หรือชวนไปกินชาบูหน้าม.ก็ได้',
      interests: ['เล่นเกม', 'เขียนโค้ด', 'ชาบู', 'บอร์ดเกม'],
      social_handle: 'IG: @phum.devru',
      is_verified: 0,
      is_demo_peer: 1,
      avatar: { bg: 'navy', skin: 'honey', hairStyle: 'wolf', hairColor: 'navy', eyes: 'chill', mouth: 'grin', outfit: 'workshop', accessory: 'headphones' },
    },
    {
      username: 'praew_bba',
      email: 'praew@rammate.demo',
      nickname: 'แพรว',
      faculty: 'คณะบริหารธุรกิจ',
      campus: 'บางนา',
      year_label: 'รหัส 68',
      intent: 'friend',
      bio: 'เด็กปี 1 ราม 2 บางนา เพิ่งเข้ามายังไม่ค่อยมีเพื่อนเลย มาเป็นเพื่อนเดินหาของกินตลาดนัมเบอร์วันกันเถอะ!',
      interests: ['ราม2บางนา', 'ชาไข่มุก', 'ดูซีรีส์', 'ติวสอบ'],
      social_handle: 'IG: @praew.bangna',
      is_verified: 1,
      is_demo_peer: 1,
      avatar: { bg: 'mint', skin: 'ivory', hairStyle: 'ponytail', hairColor: 'espresso', eyes: 'happy', mouth: 'laugh', outfit: 'hoodie', accessory: 'earring' },
    },
    {
      username: 'guy_econ',
      email: 'guy@rammate.demo',
      nickname: 'กาย',
      faculty: 'คณะเศรษฐศาสตร์',
      campus: 'บางนา',
      year_label: 'รหัส 65',
      intent: 'study',
      bio: 'เรียนด้วยทำงานพาร์ทไทม์ด้วย ลงซัมเมอร์ทุกปี หาเพื่อนแลกชีทสรุปกับเพื่อนคุยชิลๆ ช่วงพักเบรก',
      interests: ['ชีทสรุป', 'ลงทุน', 'บอร์ดเกม', 'ดนตรีสด'],
      social_handle: 'IG: @guy.econru',
      is_verified: 0,
      is_demo_peer: 1,
      avatar: { bg: 'gold', skin: 'tan', hairStyle: 'short', hairColor: 'black', eyes: 'round', mouth: 'smile', outfit: 'denim', accessory: 'cap' },
    },
    {
      username: 'demo_ram',
      email: 'demo@rammate.app',
      nickname: 'ต้นกล้า',
      faculty: 'คณะรัฐศาสตร์',
      campus: 'หัวหมาก',
      year_label: 'รหัส 67',
      intent: 'all',
      bio: 'เด็กสิงห์ทอง ม.ราม หัวหมาก ชอบหาเพื่อนใหม่ คุยง่าย สบายๆ ชวนไปกินข้าวหน้าม.หรือเล่น Blind Chat ได้ตลอด!',
      interests: ['คาเฟ่หน้าม.', 'ดูหนัง', 'วิ่งกกท.', 'ติวสอบ', 'ดนตรีสด'],
      social_handle: 'IG: @tonkla.ru',
      is_verified: 1,
      is_demo_peer: 0,
      avatar: { bg: 'cream', skin: 'warm', hairStyle: 'fringe', hairColor: 'espresso', eyes: 'round', mouth: 'smile', outfit: 'ru_uniform', accessory: 'glasses' },
    },
  ];

  const ids = {};
  for (const u of seedUsers) {
    ids[u.username] = await db.insert(
      `INSERT INTO users (username, email, password_hash, nickname, faculty, campus, year_label, intent, bio, interests, social_handle, avatar_json, role, is_verified, allow_blind_chat, is_demo_peer, last_seen_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'user', ?, 1, ?, ?, ?)`,
      [
        u.username,
        u.email,
        demoPass,
        u.nickname,
        u.faculty,
        u.campus,
        u.year_label,
        u.intent,
        u.bio,
        JSON.stringify(u.interests),
        u.social_handle,
        JSON.stringify(u.avatar),
        u.is_verified,
        u.is_demo_peer,
        now,
        now,
      ]
    );
  }

  // Seed posts
  const p1 = await db.insert(
    'INSERT INTO posts (user_id, category, content, is_anonymous, created_at) VALUES (?, ?, ?, 0, ?)',
    [ids.mind_humanities, 'หัวหมาก', 'เย็นนี้มีใครไปเดินตลาดนัด กกท. หรือหาร้านหมาล่าหน้าม.รามไหมคะ? อ่านหนังสือที่สำนักหอสมุดทั้งวันแล้วอยากพักกินของอร่อยมาก 🍜✨', now]
  );
  const p2 = await db.insert(
    'INSERT INTO posts (user_id, category, content, is_anonymous, created_at) VALUES (?, ?, ?, 0, ?)',
    [ids.praew_bba, 'บางนา', 'เด็กปี 1 ราม 2 บางนา มารายงานตัวหน่อยค่าา หาเพื่อนเดินไปตึกเรียนด้วยกันกับเพื่อนกินชาไข่มุกแถวตลาดนัมเบอร์วัน 🧋💛', now]
  );
  await db.insert(
    'INSERT INTO posts (user_id, category, content, is_anonymous, created_at) VALUES (?, ?, ?, 0, ?)',
    [ids.non_law, 'หาเพื่อนติว', 'ตั้งตี้ติว LAW1101 กับ LAW2101 เสาร์นี้ที่ชั้น 3 หอสมุดกลาง ใครลงเทอมนี้แล้วอยากมารุมท่องมาตราด้วยกัน ทักแชทมาได้เลยครับ 📚⚖️', now]
  );
  await db.insert(
    'INSERT INTO posts (user_id, category, content, is_anonymous, created_at) VALUES (?, ?, ?, 1, ?)',
    [ids.fern_masscomm, 'หาเพื่อน/หาคู่', 'เพิ่งลองเล่นสุ่มแชท Blind Chat ในนี้เมื่อกี้ สนุกกว่าที่คิดมากกก ได้คุยกับคนคณะอื่นแบบไม่ตัดสินจากหน้าตาก่อน ใครเหงาๆ คืนนี้เจอกันในคิวสุ่มแชทนะ 🎭💬', now]
  );

  await db.insert('INSERT INTO post_comments (post_id, user_id, content, created_at) VALUES (?, ?, ?, ?)', [p1, ids.fern_masscomm, 'ไปด้วยยย! เลิกคลาสตึก SBB 5 โมงพอดีเลย', now]);
  await db.insert('INSERT INTO post_comments (post_id, user_id, content, created_at) VALUES (?, ?, ?, ?)', [p2, ids.guy_econ, 'ยินดีต้อนรับสู่ราม 2 ครับ! ของกินตลาดนัมเบอร์วันเยอะมาก 😂', now]);

  // Seed sample report so Admin can immediately test the moderation queue
  await db.insert(
    `INSERT INTO reports (reporter_id, target_user_id, target_post_id, reason, details, status, created_at)
     VALUES (?, ?, NULL, ?, ?, 'open', ?)`,
    [ids.mind_humanities, ids.phum_eng, 'สแปม / รบกวน (ตัวอย่างสำหรับแอดมิน)', 'ตัวอย่างรายการแจ้งรายงาน เพื่อให้แอดมินทดลองกดจัดการหรือยกฟ้องได้ทันที', now]
  );

  // Seed welcome announcement
  await db.insert(
    `INSERT INTO announcements (admin_id, title, message, is_active, created_at)
     VALUES (?, ?, ?, 1, ?)`,
    [adminId, 'ยินดีต้อนรับสู่ RamMate ม.ราม!', 'กิจกรรม Blind Chat คืนนี้เปิดแล้ว กดสุ่มแชทและแต่งอวตาร์กันได้เลย หากพบพฤติกรรมไม่เหมาะสมกดปุ่มแจ้งแอดมินได้ตลอด 24 ชม.', now]
  );

  // Seed direct room for demo_ram
  const rId = await db.insert(
    `INSERT INTO rooms (type, user1_id, user2_id, is_revealed, status, created_at, updated_at)
     VALUES ('direct', ?, ?, 1, 'active', ?, ?)`,
    [ids.demo_ram, ids.mind_humanities, now, now]
  );
  await db.insert(
    `INSERT INTO messages (room_id, sender_id, content, msg_type, created_at) VALUES (?, ?, ?, 'text', ?)`,
    [rId, ids.mind_humanities, 'หวัดดีค่าา เห็นอยู่หัวหมากเหมือนกันเลย ลองเล่นสุ่มแชท Blind Chat หรือแต่งอวตาร์ดูได้เลยนะ 💛', now]
  );
}

module.exports = {
  db,
  DB_ENGINE,
  DEFAULT_AVATAR,
  sanitizeUser,
  getUserById,
  initDatabase,
};
