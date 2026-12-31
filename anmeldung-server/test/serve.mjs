// 시험 서버: Worker를 시험용 D1과 함께 돌립니다. PORTAL_DATA는 시험용 학습 포탈 파일을 보여 주는 정적 서버 주소입니다.
// 시간표 집계가 있는 학습 저장 서버(sync-server/soda-sync.js)도 진짜 코드로 함께 돌립니다. SYNC_PORT를 주면 그 포트로 엽니다(화면까지 시험할 때).
// 사용: node serve.mjs <worker.js> <사이트 폴더> <API 포트> <사이트 포트> [db 파일]
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { makeD1 } from './d1.mjs';

const [workerPath, siteDir, apiPort, sitePort, dbFile] = process.argv.slice(2);
async function load(file, name) { // .js를 모듈로 읽게 확장자를 바꿔 둡니다
  const tmp = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'anm-w-')), name + '.mjs');
  fs.copyFileSync(file, tmp);
  return (await import(pathToFileURL(tmp).href)).default;
}
const worker = await load(workerPath, 'worker'), sync = await load(path.join(path.dirname(new URL(import.meta.url).pathname), '..', '..', 'sync-server', 'soda-sync.js'), 'sync');
const mails = [], ctl = { down: false, mail: 'ok' };
const DB = makeD1(dbFile || ':memory:'), origins = `http://127.0.0.1:${sitePort},http://localhost:${sitePort}` + (process.env.ORIGINS ? ',' + process.env.ORIGINS : '');
const SYNC = makeD1(':memory:'), senv = { DB: SYNC, PORTAL_DATA: `http://127.0.0.1:${sitePort}/SODA-LERNPORTAL/data/`, EXTRA_ORIGINS: origins };
await sync.fetch(new Request('http://127.0.0.1/'), senv); // 표를 만듭니다
if (process.env.SYNC_PORT) http.createServer(async (req, res) => {
  const chunks = []; for await (const c of req) chunks.push(c);
  const headers = new Headers(); for (const [k, v] of Object.entries(req.headers)) if (typeof v === 'string') headers.set(k, v);
  const r = await sync.fetch(new Request('http://127.0.0.1' + req.url, { method: req.method, headers, body: ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(chunks) }), senv), h = {};
  r.headers.forEach((v, k) => { h[k] = v; }); res.writeHead(r.status, h); res.end(Buffer.from(await r.arrayBuffer()));
}).listen(Number(process.env.SYNC_PORT), '127.0.0.1');
const env = { DB, SYNC, PORTAL_DATA: `http://127.0.0.1:${sitePort}/SODA-LERNPORTAL/data/`, EXTRA_ORIGINS: origins, MAIL_URL: `http://127.0.0.1:${apiPort}/__mail` };

http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x'), chunks = [];
  for await (const c of req) chunks.push(c);
  const body = Buffer.concat(chunks);
  if (u.pathname === '/__mail') { mails.push(JSON.parse(body)); res.end(JSON.stringify({ ok: ctl.mail === 'ok' })); return; }
  if (u.pathname === '/__ctl') {
    for (const [k, v] of u.searchParams) ctl[k] = v === '1' ? true : v === '0' ? false : v;
    res.writeHead(200, { 'Access-Control-Allow-Origin': '*' }); res.end(JSON.stringify({ ctl, mails, q: DB._stats.queries })); return;
  }
  if (u.pathname === '/__sql') {
    let out; try { out = (u.searchParams.get('db') === 'sync' ? SYNC : DB)._db.prepare(u.searchParams.get('q')).all(); } catch (e) { out = { error: String(e.message) }; }
    res.writeHead(200, { 'Access-Control-Allow-Origin': '*' }); res.end(JSON.stringify(out)); return;
  }
  if (ctl.down) { req.socket.destroy(); return; }
  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers)) if (typeof v === 'string') headers.set(k, v);
  const waits = [], q0 = DB._stats.queries;
  const r = await worker.fetch(new Request(`http://127.0.0.1:${apiPort}${req.url}`, { method: req.method, headers, body: ['GET', 'HEAD'].includes(req.method) ? undefined : body }), ctl.nosync ? { ...env, SYNC: { batch() { throw new Error('시험: 연결 없음'); }, prepare: SYNC.prepare } } : env, { waitUntil(p) { waits.push(p); } });
  const h = {}; r.headers.forEach((v, k) => { h[k] = v; });
  res.writeHead(r.status, h); res.end(Buffer.from(await r.arrayBuffer()));
  await Promise.all(waits); ctl.max = Math.max(ctl.max || 0, DB._stats.queries - q0);
}).listen(Number(apiPort), '127.0.0.1');

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(path.resolve(siteDir), p);
  if (!f.startsWith(path.resolve(siteDir))) { res.writeHead(403); res.end(); return; }
  fs.stat(f, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404); res.end('404'); return; }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    fs.createReadStream(f).pipe(res);
  });
}).listen(Number(sitePort), '127.0.0.1', () => console.log('ready'));
