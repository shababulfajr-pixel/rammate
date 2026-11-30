const webpush = require('web-push');
const { db } = require('./db');

let vapidPublicKey = null;
let vapidReady = false;
let initPromise = null;

async function initPush() {
  if (vapidReady) return vapidPublicKey;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    try {
      let pub = process.env.VAPID_PUBLIC_KEY || '';
      let priv = process.env.VAPID_PRIVATE_KEY || '';

      if (!pub || !priv) {
        const pubRow = await db.get("SELECT value FROM app_settings WHERE key = 'vapid_public_key'");
        const privRow = await db.get("SELECT value FROM app_settings WHERE key = 'vapid_private_key'");
        if (pubRow?.value && privRow?.value) {
          pub = pubRow.value;
          priv = privRow.value;
        } else {
          const keys = webpush.generateVAPIDKeys();
          pub = keys.publicKey;
          priv = keys.privateKey;
          const now = new Date().toISOString();
          await db.run('DELETE FROM app_settings WHERE key IN (?, ?)', ['vapid_public_key', 'vapid_private_key']);
          await db.run('INSERT INTO app_settings (key, value, updated_at) VALUES (?, ?, ?)', ['vapid_public_key', pub, now]);
          await db.run('INSERT INTO app_settings (key, value, updated_at) VALUES (?, ?, ?)', ['vapid_private_key', priv, now]);
          console.log('[Push] Generated and persisted new VAPID keypair in DB');
        }
      }

      const subject = process.env.VAPID_SUBJECT || 'mailto:admin@rammate.app';
      webpush.setVapidDetails(subject, pub, priv);
      vapidPublicKey = pub;
      vapidReady = true;
      return pub;
    } catch (err) {
      console.error('[Push] Init failed:', err.message);
      initPromise = null;
      return null;
    }
  })();

  return initPromise;
}

async function getPublicKey() {
  if (!vapidReady) await initPush();
  return vapidPublicKey;
}

async function saveSubscription(userId, sub, userAgent = '') {
  if (!sub || !sub.endpoint || !sub.keys?.p256dh || !sub.keys?.auth) {
    throw new Error('ข้อมูลการสมัครรับแจ้งเตือนไม่ครบถ้วน');
  }
  const now = new Date().toISOString();
  const existing = await db.get('SELECT id FROM push_subscriptions WHERE endpoint = ?', [sub.endpoint]);
  if (existing) {
    await db.run(
      'UPDATE push_subscriptions SET user_id = ?, p256dh = ?, auth = ?, user_agent = ?, created_at = ? WHERE id = ?',
      [Number(userId), sub.keys.p256dh, sub.keys.auth, String(userAgent).slice(0, 200), now, existing.id]
    );
  } else {
    await db.insert(
      'INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth, user_agent, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      [Number(userId), sub.endpoint, sub.keys.p256dh, sub.keys.auth, String(userAgent).slice(0, 200), now]
    );
  }
}

async function removeSubscription(userId, endpoint) {
  if (endpoint) {
    await db.run('DELETE FROM push_subscriptions WHERE user_id = ? AND endpoint = ?', [
      Number(userId),
      endpoint,
    ]);
  } else {
    await db.run('DELETE FROM push_subscriptions WHERE user_id = ?', [Number(userId)]);
  }
}

async function sendPushToUser(userId, payload) {
  try {
    if (!vapidReady) await initPush();
    if (!vapidReady) return { sent: 0 };

    const subs = await db.all('SELECT * FROM push_subscriptions WHERE user_id = ?', [Number(userId)]);
    if (!subs.length) return { sent: 0 };

    const bodyStr = JSON.stringify({
      title: payload.title || 'RamMate ม.ราม',
      body: payload.body || 'คุณมีข้อความใหม่',
      url: payload.url || '/',
      tag: payload.tag || 'rammate-msg',
      roomId: payload.roomId || null,
    });

    let sent = 0;
    await Promise.all(
      subs.map(async (s) => {
        try {
          await webpush.sendNotification(
            {
              endpoint: s.endpoint,
              keys: { p256dh: s.p256dh, auth: s.auth },
            },
            bodyStr,
            { TTL: 86400 }
          );
          sent++;
        } catch (err) {
          // 404/410 means user unsubscribed or browser revoked the endpoint
          if (err.statusCode === 404 || err.statusCode === 410) {
            await db.run('DELETE FROM push_subscriptions WHERE id = ?', [s.id]).catch(() => {});
          }
        }
      })
    );
    return { sent };
  } catch (err) {
    console.error('[Push] Send error:', err.message);
    return { sent: 0 };
  }
}

module.exports = {
  initPush,
  getPublicKey,
  saveSubscription,
  removeSubscription,
  sendPushToUser,
};
