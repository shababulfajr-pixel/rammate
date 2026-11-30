/**
 * Concurrency & WebSocket Load Benchmark for RamMate
 * Simulates concurrent WebSocket connections + HTTP API bursts
 * Usage: node scripts/loadtest.js [socketCount=400] [httpBurst=200]
 */
const WebSocket = require('ws');

const BASE_HTTP = process.env.TARGET_URL || 'http://localhost:3000';
const BASE_WS = BASE_HTTP.replace(/^http/, 'ws') + '/ws';
const SOCKET_COUNT = Number(process.argv[2]) || 400;
const HTTP_BURST = Number(process.argv[3]) || 200;

async function main() {
  console.log(`\n[LoadTest] Target: ${BASE_HTTP}`);
  console.log(`[LoadTest] Opening ${SOCKET_COUNT} concurrent WebSockets + ${HTTP_BURST} parallel HTTP requests...\n`);

  // Obtain demo user session cookie
  const loginRes = await fetch(`${BASE_HTTP}/api/auth/demo`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{}',
  });
  if (!loginRes.ok) throw new Error('Demo login failed: ' + loginRes.status);
  const cookie = loginRes.headers.get('set-cookie').split(';')[0];

  // 1. Open SOCKET_COUNT concurrent WebSockets
  const wsStart = Date.now();
  const sockets = [];
  let opened = 0;
  let failed = 0;

  await new Promise((resolve) => {
    for (let i = 0; i < SOCKET_COUNT; i++) {
      const ws = new WebSocket(BASE_WS, { headers: { Cookie: cookie } });
      sockets.push(ws);
      ws.on('open', () => {
        opened++;
        if (opened + failed === SOCKET_COUNT) resolve();
      });
      ws.on('error', () => {
        failed++;
        if (opened + failed === SOCKET_COUNT) resolve();
      });
    }
  });
  const wsElapsed = Date.now() - wsStart;
  console.log(`1. WebSocket Ramp-Up: ${opened}/${SOCKET_COUNT} connected in ${wsElapsed}ms (${failed} failed)`);

  // 2. Parallel HTTP API Burst (/api/users/discover + /api/posts)
  const httpStart = Date.now();
  const latencies = [];
  let httpOk = 0;

  await Promise.all(
    Array.from({ length: HTTP_BURST }, async (_, i) => {
      const t0 = Date.now();
      const url = i % 2 === 0 ? `${BASE_HTTP}/api/users/discover?limit=24` : `${BASE_HTTP}/api/posts?limit=20`;
      const res = await fetch(url, { headers: { Cookie: cookie } });
      latencies.push(Date.now() - t0);
      if (res.ok) httpOk++;
    })
  );

  const httpElapsed = Date.now() - httpStart;
  latencies.sort((a, b) => a - b);
  const p50 = latencies[Math.floor(latencies.length * 0.5)] || 0;
  const p95 = latencies[Math.floor(latencies.length * 0.95)] || 0;
  const rps = Math.round((HTTP_BURST / Math.max(httpElapsed, 1)) * 1000);

  console.log(`2. HTTP Burst: ${httpOk}/${HTTP_BURST} succeeded in ${httpElapsed}ms (~${rps} req/s, p50=${p50}ms, p95=${p95}ms)`);

  // 3. Check Server Health Telemetry while all sockets are open
  const health = await fetch(`${BASE_HTTP}/api/health`).then((r) => r.json());
  console.log('3. Live Health while connected:', health);

  // Clean up sockets
  sockets.forEach((ws) => ws.close());
  console.log('\n[LoadTest] Completed cleanly!');
}

main().catch((err) => {
  console.error('[LoadTest] Failed:', err);
  process.exit(1);
});
