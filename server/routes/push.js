const express = require('express');
const { requireAuth } = require('../auth');
const { getPublicKey, saveSubscription, removeSubscription, sendPushToUser } = require('../push');

const router = express.Router();

router.get('/push/vapid-key', async (req, res) => {
  const key = await getPublicKey();
  if (!key) {
    return res.status(503).json({ error: 'ระบบแจ้งเตือนยังไม่พร้อมใช้งาน' });
  }
  return res.json({ publicKey: key });
});

router.post('/push/subscribe', requireAuth, async (req, res) => {
  try {
    const subscription = req.body?.subscription || req.body;
    await saveSubscription(req.user.id, subscription, req.headers['user-agent'] || '');
    return res.json({ ok: true });
  } catch (err) {
    return res.status(400).json({ error: err.message || 'เปิดรับแจ้งเตือนไม่สำเร็จ' });
  }
});

router.post('/push/unsubscribe', requireAuth, async (req, res) => {
  try {
    await removeSubscription(req.user.id, req.body?.endpoint || null);
    return res.json({ ok: true });
  } catch {
    return res.status(500).json({ error: 'ยกเลิกการแจ้งเตือนไม่สำเร็จ' });
  }
});

router.post('/push/test', requireAuth, async (req, res) => {
  const result = await sendPushToUser(req.user.id, {
    title: '🔔 เปิดแจ้งเตือน RamMate สำเร็จ!',
    body: 'ต่อไปนี้เมื่อมีเพื่อนทักแชทหรือจับคู่ Blind Chat จะมีแจ้งเตือนเด้งขึ้นมือถือคุณทันที',
    url: '/',
    tag: 'rammate-test',
  });
  return res.json({ ok: true, ...result });
});

module.exports = router;
