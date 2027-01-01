// 숙제 녹음 서버 시험. Cloudflare에 올리기 전에 실행합니다.
//   node aufnahme-server/test/worker.test.mjs       (Node 22 이상, python3과 cryptography 패키지 필요)
// 학생 확인은 학습 저장 서버의 실제 코드(sync-server/soda-sync.js)에 시험용 D1과 시험용 학생 파일을 이어 합니다.
import { execFileSync } from 'node:child_process';
import http from 'node:http'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import assert from 'node:assert/strict';
import worker from '../worker.js'; import sync from '../../sync-server/soda-sync.js'; import { makeD1 } from '../../sync-server/test/d1.mjs'; import { makeKV } from './kv.mjs';

const HERE = path.dirname(new URL(import.meta.url).pathname), TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'soda-aufnahme-'));
execFileSync('python3', ['-I', path.join(HERE, '../../sync-server/test/gen-students.py'), TMP, path.join(TMP, 'students.json')]);
const S = JSON.parse(fs.readFileSync(path.join(TMP, 'students.json')));
const srv = http.createServer((q, a) => { const f = path.join(TMP, path.basename(new URL(q.url, 'http://x').pathname)); if (fs.existsSync(f)) a.end(fs.readFileSync(f)); else { a.statusCode = 404; a.end(); } });
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const SE = { DB: makeD1(), PORTAL_DATA: `http://127.0.0.1:${srv.address().port}/` }, SITE = 'https://sophiadeutschakademie.github.io', X = 'https://soda-aufnahme.windschlaf.workers.dev';
const fragen = [], env = { TON: makeKV(), PORTAL: { fetch: (u, i) => { fragen.push([u, JSON.parse(i.body)]); return sync.fetch(new Request(u, i), SE); } } };
const tok = async s => (await (await sync.fetch(new Request('https://x/token', { method: 'POST', headers: { Origin: SITE }, body: JSON.stringify({ sid: s.sid, k: s.k }) }), SE)).json()).tok;
const A = await tok(S[0]), B = await tok(S[1]);

let pass = 0;
async function t(name, fn) { try { await fn(); pass++; console.log('  ok  ' + name); } catch (e) { console.log('FAIL  ' + name + '\n      ' + (e && e.stack || e)); process.exitCode = 1; } }
const WEBM = [0x1a, 0x45, 0xdf, 0xa3], M4A = [0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x36];
const klang = (kopf, n) => { const u = new Uint8Array(n); for (let i = 0; i < n; i++) u[i] = i * 7 % 251; u.set(kopf); return u; };
async function neu(o = {}, e = env) {
  const f = new FormData(), d = { tok: A, n: '테스트학생', t: '개인 수업 2027년 1월 숙제 1', s: '58', f: new Blob([klang(WEBM, 5000)], { type: 'audio/webm' }), ...o.d };
  for (const k in d) if (d[k] !== undefined) f.append(k, d[k]);
  const r = await worker.fetch(new Request(X + '/neu', { method: 'POST', headers: { ...(o.origin === '' ? {} : { Origin: o.origin || SITE }), 'CF-Connecting-IP': '1.2.3.4' }, body: f }), e);
  return { st: r.status, j: await r.json(), h: r.headers };
}
const weg = async (tk, id) => { const r = await worker.fetch(new Request(X + '/weg', { method: 'POST', headers: { Origin: SITE, 'Content-Type': 'text/plain' }, body: JSON.stringify({ tok: tk, id }) }), env); return { st: r.status, j: await r.json() }; };
const get = (p, h = {}, method = 'GET', e = env) => worker.fetch(new Request(X + p, { headers: h, method }), e);

let id = '', gross = klang(M4A, 480000), idM = '';
await t('상태 확인', async () => { const r = await get('/'), j = await r.json(); assert.deepEqual(j, { ok: true, service: 'soda-aufnahme', tage: 90 }); assert.equal((await (await get('/', {}, 'GET', {})).json()).ok, false); assert.match(await (await get('/robots.txt')).text(), /Disallow: \//); });
await t('로그인한 학생은 올릴 수 있음', async () => {
  const r = await neu(); assert.equal(r.st, 200); assert.match(r.j.id, /^[A-Za-z0-9_-]{22}$/); assert.equal(r.h.get('access-control-allow-origin'), SITE); id = r.j.id;
  const e = env.TON._m.get(id); assert.equal(e.metadata.sid, S[0].sid); assert.equal(e.metadata.n, '테스트학생'); assert.equal(e.metadata.s, 58); assert.equal(e.metadata.typ, 'webm'); assert.equal(e.metadata.z, 5000);
  assert.ok(Math.abs(e.expiration * 1000 - Date.now() - 90 * 86400000) < 5000, '90일 뒤'); assert.ok(Math.abs(r.j.bis - e.expiration * 1000) < 1);
});
await t('학생 확인은 기록을 바꾸지 않음', async () => { const [u, b] = fragen.at(-1); assert.match(u, /\/kv$/); assert.deepEqual(Object.keys(b).sort(), ['now', 'since', 'tok']); assert.equal(SE.DB._db.prepare('SELECT COUNT(*) AS n FROM kv').get().n, 0); assert.equal(SE.DB._db.prepare('SELECT COUNT(*) AS n FROM kvrev').get().n, 0); });
await t('로그인하지 않았거나 토큰이 틀리면 401', async () => {
  for (const x of [undefined, '', 'v1.x', A.slice(0, -3) + 'xxx', A.replace(S[0].sid, S[1].sid), 'x'.repeat(43)]) { const r = await neu({ d: { tok: x } }); assert.equal(r.st, 401, String(x)); assert.equal(r.j.why, 'login'); }
  assert.equal(env.TON._m.size, 1);
});
await t('다른 사이트에서는 403', async () => { for (const o of ['https://evil.example', '']) { const r = await neu({ origin: o }); assert.equal(r.st, 403); assert.equal(r.h.get('access-control-allow-origin'), null); } });
await t('녹음이 아닌 파일 415, 너무 큰 파일 413, 빈 칸 400', async () => {
  assert.equal((await neu({ d: { f: new Blob(['<html><script>alert(1)</script>'], { type: 'audio/webm' }) } })).st, 415);
  assert.equal((await neu({ d: { f: new Blob([klang(WEBM, 8 * 1048576 + 1)]) } })).st, 413);
  for (const d of [{ f: undefined }, { f: 'text' }, { s: '0' }, { s: 'x' }, { s: undefined }, { s: '99999' }]) assert.equal((await neu({ d })).st, 400, JSON.stringify(d));
  const r = await worker.fetch(new Request(X + '/neu', { method: 'POST', headers: { Origin: SITE, 'Content-Type': 'text/plain' }, body: 'x' }), env); assert.equal(r.status, 400); assert.equal(env.TON._m.size, 1);
});
await t('듣기: 전체와 내려받기', async () => {
  const q = await neu({ d: { f: new Blob([gross]), n: '테스트_학생/"<b>\n', s: '61.4' } }); idM = q.j.id; assert.equal(q.st, 200); assert.equal(env.TON._m.get(idM).metadata.typ, 'm4a');
  let r = await get('/a/' + idM); assert.equal(r.status, 200); assert.equal(r.headers.get('content-type'), 'audio/mp4'); assert.equal(r.headers.get('cross-origin-resource-policy'), 'cross-origin'); assert.equal(r.headers.get('x-content-type-options'), 'nosniff'); assert.deepEqual(new Uint8Array(await r.arrayBuffer()), gross);
  r = await get('/a/' + idM + '?save'); const d = r.headers.get('content-disposition'); assert.match(d, /^attachment/); assert.equal(decodeURIComponent(d.split("UTF-8''")[1]), '테스트 학생 b 개인 수업 2027년 1월 숙제 1 녹음.m4a');
});
await t('듣기: 범위 요청(Safari)', async () => {
  const f = async h => { const r = await get('/a/' + idM, { Range: h }); return [r.status, r.headers.get('content-range'), r.headers.get('content-length'), new Uint8Array(await r.arrayBuffer())]; }, n = gross.length;
  let x = await f('bytes=0-1'); assert.deepEqual(x.slice(0, 3), [206, `bytes 0-1/${n}`, '2']); assert.deepEqual(x[3], gross.slice(0, 2));
  x = await f('bytes=1000-'); assert.deepEqual(x.slice(0, 3), [206, `bytes 1000-${n - 1}/${n}`, String(n - 1000)]); assert.deepEqual(x[3], gross.slice(1000));
  x = await f('bytes=-500'); assert.deepEqual(x[3], gross.slice(-500)); x = await f(`bytes=10-${n * 2}`); assert.equal(x[1], `bytes 10-${n - 1}/${n}`); x = await f(`bytes=${n}-`); assert.deepEqual(x.slice(0, 2), [416, `bytes */${n}`]); assert.equal((await f('bytes=a-b'))[0], 200);
});
await t('HEAD 요청', async () => { const r = await get('/a/' + idM, {}, 'HEAD'); assert.equal(r.status, 200); assert.equal(r.headers.get('content-length'), String(gross.length)); assert.equal((await r.arrayBuffer()).byteLength, 0); });
await t('듣는 화면', async () => {
  let r = await get('/h/' + id), h = await r.text(); assert.equal(r.status, 200); assert.match(h, /개인 수업 2027년 1월 숙제 1 녹음/); assert.match(h, /테스트학생 · 58초/); assert.match(h, /한국 시각/); assert.match(h, new RegExp(`src="/a/${id}"`)); assert.match(h, /에 자동으로 지워집니다/); assert.match(r.headers.get('x-robots-tag'), /noindex/);
  const nonce = /script-src 'nonce-([^']+)'/.exec(r.headers.get('content-security-policy'))[1]; assert.ok(h.includes(`<script nonce="${nonce}">`)); h = await (await get('/h/' + idM)).text(); assert.ok(!h.includes('<b>') && h.includes('1분 1초'), '이름의 기호는 글자로, 길이는 분과 초로');
});
await t('없는 주소 404', async () => { for (const p of ['/h/' + 'x'.repeat(22), '/a/' + 'x'.repeat(22), '/h/abc', '/a/../h', '/x']) { const r = await get(p); assert.equal(r.status, 404, p); } const r = await worker.fetch(new Request(X + '/abc', { method: 'POST', headers: { Origin: SITE } }), env); assert.equal(r.status, 404); });
await t('지우기: 올린 학생만', async () => { assert.equal((await weg(B, id)).st, 200); assert.ok(env.TON._m.has(id), '다른 학생은 지우지 못함'); assert.equal((await weg('x', id)).st, 401); assert.equal((await weg(A, 'zz')).st, 400); assert.equal((await weg(A, id)).st, 200); assert.ok(!env.TON._m.has(id)); assert.equal((await get('/a/' + id)).status, 404); });
await t('90일이 지나면 없어짐', async () => { const q = await neu(), e = env.TON._m.get(q.j.id); e.expiration = Date.now() / 1000 - 1; assert.equal((await get('/h/' + q.j.id)).status, 404); assert.equal((await get('/a/' + q.j.id)).status, 404); });
await t('한 학생이 하루에 30번까지, 모두 300MB까지', async () => {
  const e = { ...env, TON: makeKV(7) }; for (let i = 0; i < 30; i++) assert.equal((await neu({}, e)).st, 200); assert.equal((await neu({}, e)).st, 507); assert.equal((await neu({ d: { tok: B } }, e)).st, 200, '다른 학생은 올릴 수 있음');
  for (const x of e.TON._m.values()) x.metadata.at -= 2 * 86400000; assert.equal((await neu({}, e)).st, 200, '다음 날에는 다시'); [...e.TON._m.values()][0].metadata.z = 300 * 1048576; assert.equal((await neu({}, e)).st, 507);
});
await t('횟수 제한, 닫음, 저장 서버가 답하지 않음', async () => {
  const keys = []; let r = await neu({}, { ...env, LIMIT: { limit: async o => { keys.push(o.key); return { success: false }; } } }); assert.equal(r.st, 429); assert.deepEqual(keys, ['1.2.3.4']); assert.equal((await neu({}, { ...env, CLOSED: '1' })).st, 507);
  assert.equal((await neu({}, { ...env, PORTAL: { fetch: async () => new Response('x', { status: 500 }) } })).st, 503); const c = console.error; console.error = () => {}; r = await neu({}, { ...env, PORTAL: { fetch: async () => { throw new Error('weg'); } } }); console.error = c; assert.equal(r.st, 503); assert.equal(r.j.why, 'again');
});
await t('미리 묻는 요청(OPTIONS)', async () => { let r = await worker.fetch(new Request(X + '/weg', { method: 'OPTIONS', headers: { Origin: SITE } }), env); assert.equal(r.status, 204); assert.equal(r.headers.get('access-control-allow-origin'), SITE); r = await worker.fetch(new Request(X + '/weg', { method: 'OPTIONS', headers: { Origin: 'https://evil.example' } }), env); assert.equal(r.status, 403); });
srv.close(); fs.rmSync(TMP, { recursive: true, force: true });
console.log(`\n${pass}개 통과` + (process.exitCode ? ', 실패 있음' : ''));
