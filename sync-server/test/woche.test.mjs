// 관리자 화면의 학생 목록에 주는 최근 7일 학습(/woche, SODA-LERNPORTAL/admin.js가 쓰는 부분) 시험. Cloudflare에 올리기 전에 이 폴더에서 실행합니다.
//   node test/woche.test.mjs         (Node 22 이상, python3과 cryptography 패키지 필요)
// kv.test.mjs와 같은 시험 서버(serve.mjs)와 시험용 학생 파일(gen-students.py)을 씁니다. 관리자 파일도 그때 함께 만듭니다.
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';

const HERE = path.dirname(new URL(import.meta.url).pathname);
const W = process.argv[2] || path.join(HERE, '..', 'soda-sync.js');
const API = 'http://127.0.0.1:18807', SITE = 'http://127.0.0.1:18808';
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'soda-woche-test-'));
fs.mkdirSync(path.join(TMP, 'SODA-LERNPORTAL', 'data'), { recursive: true });
execFileSync('python3', ['-I', path.join(HERE, 'gen-students.py'), path.join(TMP, 'SODA-LERNPORTAL', 'data'), path.join(TMP, 'students.json')]);
const S = JSON.parse(fs.readFileSync(path.join(TMP, 'students.json')));
const srv = spawn('node', ['--no-warnings', path.join(HERE, 'serve.mjs'), W, TMP, '18807', '18808'], { stdio: ['ignore', 'pipe', 'inherit'] });
srv.on('exit', (c) => { if (c) { console.log('시험 서버가 끝났습니다(포트 사용 중?)'); process.exit(2); } });
await new Promise((r) => srv.stdout.once('data', r));

let pass = 0;
async function t(name, fn) { try { await fn(); pass++; console.log('  ok  ' + name); } catch (e) { console.log('FAIL  ' + name + '\n      ' + (e && e.stack || e)); process.exitCode = 1; } }
async function post(p, body, opt = {}) {
  const r = await fetch(API + p, { method: 'POST', headers: { 'Content-Type': 'text/plain', Origin: opt.origin === undefined ? SITE : opt.origin }, body: JSON.stringify(body) });
  let j = null; try { j = await r.json(); } catch (e) {}
  return { st: r.status, j, h: r.headers };
}
const sql = async (q) => (await fetch(API + '/__ctl/sql?q=' + encodeURIComponent(q))).json();
const tok = async (s) => (await post('/token', { sid: s.sid, k: s.k })).j.tok;
const DAY = 86400000, now = Date.now(), VON = now - 9 * DAY;

const A = S.find((s) => !s.admin), B = S.filter((s) => !s.admin)[1], AD = S.find((s) => s.admin);
const tA = await tok(A), tB = await tok(B);
const put = (tk, items) => post('/kv', { tok: tk, now: Date.now(), since: 2e9, items: items.map(([k, v, ago = 0]) => ({ k, v, t: Date.now() - ago * DAY - 50 })) });
const voka = async (tk, rev, ch) => (await post('/sync', { tok: tk, app: 'vokalab', rev, ch })).j;
const ask = (o = {}) => post('/woche', { sid: AD.sid, k: AD.k, von: VON, at: { [A.sid]: [0, 0], [B.sid]: [0, 0] }, ...o });
const all = async (o = {}) => { // 끝까지 이어 받기
  let r = await ask(o), rows = [...r.j.rows], n = 1; const first = r.j;
  while (r.j.more) { r = await post('/woche', { tok: r.j.tok, von: o.von ?? VON, at: o.at || { [A.sid]: [0, 0], [B.sid]: [0, 0] }, cur: r.j.cur }); assert.equal(r.st, 200, JSON.stringify(r.j)); rows.push(...r.j.rows); if (++n > 100) throw new Error('끝나지 않음'); }
  return { rows, n, rev: first.rev, alt: first.alt, tok: first.tok };
};
const keys = (rows, s) => rows.filter((x) => x[0] === s.sid).map((x) => x[2]).sort();

await t('상태 확인에 woche 표시', async () => { assert.equal((await (await fetch(API + '/')).json()).woche, true); });
await t('관리자 파일의 키가 있어야 함', async () => {
  assert.equal((await ask()).st, 200);
  const r = await ask({ sid: A.sid, k: A.k }); assert.equal(r.st, 403); assert.equal(r.j.error, 'admin'); assert.equal(r.j.tok, undefined);
  assert.equal((await ask({ k: A.k })).st, 401);
  assert.equal((await ask({ sid: '0'.repeat(20) })).st, 404);
  assert.equal((await ask({ sid: 'x' })).st, 400);
  assert.equal((await ask({ sid: undefined, k: undefined })).st, 400);
});
await t('허용하지 않은 출처는 403', async () => {
  const r = await post('/woche', { sid: AD.sid, k: AD.k, von: VON, at: { [A.sid]: [0, 0] } }, { origin: 'https://evil.example' });
  assert.equal(r.st, 403); assert.equal(r.h.get('access-control-allow-origin'), null);
});
await t('학생의 저장 토큰으로는 쓸 수 없고, 관리자 토큰으로는 저장할 수 없음', async () => {
  const at = { [A.sid]: [0, 0] };
  assert.equal((await post('/woche', { tok: tA, von: VON, at })).st, 401);
  const a1 = (await ask()).j.tok; assert.ok(/^a1\./.test(a1));
  assert.equal((await post('/woche', { tok: a1, von: VON, at })).st, 200);
  assert.equal((await post('/kv', { tok: a1, now: Date.now(), since: 0 })).st, 401);
  assert.equal((await post('/sync', { tok: a1, app: 'vokalab', rev: 0, ch: [] })).st, 401);
  assert.equal((await post('/woche', { tok: 'v1' + a1.slice(2), von: VON, at })).st, 401); // 종류만 바꿔 쓴 토큰
  assert.equal((await post('/kv', { tok: 'v1' + a1.slice(2), now: Date.now(), since: 0 })).st, 401);
  assert.equal((await post('/woche', { tok: 'a1' + tA.slice(2), von: VON, at })).st, 401);
});
await t('형식이 틀린 요청은 400', async () => {
  for (const o of [{ at: {} }, { at: null }, { at: { x: [0, 0] } }, { at: { [A.sid]: 3 } }, { von: 'x' }, { von: undefined }]) assert.equal((await ask(o)).st, 400, JSON.stringify(o));
});
await t('기록이 없는 학생', async () => {
  const r = await all(); assert.deepEqual(r.rows, []); assert.deepEqual(r.rev, { [A.sid]: [0, 0], [B.sid]: [0, 0] }); assert.deepEqual(r.alt, []);
});

await put(tA, [['soda-act:2026-12', '{"v":1}'], ['soda-kurs-act:2026-12', '{"v":1}'], ['unterwegs_stadt_answers_v2_log', '{}'], ['unterwegs_stadt_answers_v2', '{"답":1}'], ['uebung-lektion-03-v2', '{"a":1}'],
  ['sodaGZB1.v1.mt2.lesen.result', '{}'], ['sodaTelcB2.v1.mt1.hoeren.result', '{}'], ['sodaGZB1.v1.mt2.lesen.answers', '{}'], ['soda-lese-log', '[]'], ['soda-act', 'x'], ['soda-kurs-fs2', '1']]);
await put(tA, [['soda-act:2026-10', '{"v":1,"alt":1}', 40], ['soda-zone', 'Europe/Berlin', 60]]);
await put(tB, [['soda-act:2026-12', '{"v":1,"b":1}', 2]]);
let vr = await voka(tA, 0, [['voka-b1n-w3-log', '[{"ts":1}]', now], ['voka-b1n-w3-state', '{}', now], ['voka-name', '"x"', now], ['voka-ex-a12-w11-log', '[]', now - 300 * DAY]]);
await t('공부한 때가 든 기록만 줌(답은 주지 않음)', async () => {
  const r = await all();
  assert.deepEqual(keys(r.rows, A), ['soda-act:2026-12', 'soda-kurs-act:2026-12', 'soda-zone', 'sodaGZB1.v1.mt2.lesen.result', 'sodaTelcB2.v1.mt1.hoeren.result', 'uebung-lektion-03-v2', 'unterwegs_stadt_answers_v2_log', 'voka-b1n-w3-log', 'voka-ex-a12-w11-log']);
  assert.deepEqual(keys(r.rows, B), ['soda-act:2026-12']);
  const x = r.rows.find((q) => q[2] === 'voka-b1n-w3-log'); assert.equal(x[1], 1); assert.equal(x[3], '[{"ts":1}]');
  assert.equal(r.rows.find((q) => q[2] === 'soda-zone')[3], 'Europe/Berlin'); // 언제 고쳤든 줌
});
await t('기기 시계가 틀린 VOKALAB 기록도 받은 때로 고름', async () => { assert.ok(keys((await all()).rows, A).includes('voka-ex-a12-w11-log')); });
await t('von 전에 고친 기록이 있는 학생은 alt로 알림', async () => {
  const r = await all(); assert.deepEqual(r.alt, [A.sid]);
  assert.ok(!keys(r.rows, A).includes('soda-act:2026-10'));
  assert.ok(keys((await all({ von: 0 })).rows, A).includes('soda-act:2026-10')); // von을 0으로 물으면 모두
  assert.deepEqual((await all({ von: 0 })).alt, []);
});
await t('rev를 at으로 보내면 그 뒤에 바뀐 것만', async () => {
  const r0 = await all(), at = r0.rev;
  assert.deepEqual((await all({ at })).rows, []);
  await put(tB, [['soda-act:2026-12', '{"v":1,"b":2}']]);
  vr = await voka(tA, vr.rev, [['voka-b1n-w3-log', '[{"ts":2}]', now], ['voka-b1n-w4-log', '[]', now]]);
  const r = await all({ at });
  assert.deepEqual(r.rows.map((x) => [x[0], x[2], x[3]]).sort(), [[A.sid, 'voka-b1n-w3-log', '[{"ts":2}]'], [A.sid, 'voka-b1n-w4-log', '[]'], [B.sid, 'soda-act:2026-12', '{"v":1,"b":2}']].sort());
  assert.deepEqual((await all({ at: r.rev })).rows, []);
});
await t('지운 기록은 값 없이 알리고, 처음 받는 화면에는 주지 않음', async () => {
  const at = (await all()).rev;
  await put(tA, [['unterwegs_stadt_answers_v2_log', null]]);
  vr = await voka(tA, vr.rev, [['voka-b1n-w4-log', null, now]]);
  assert.deepEqual((await all({ at })).rows.map((x) => [x[2], x[3]]).sort(), [['unterwegs_stadt_answers_v2_log', null], ['voka-b1n-w4-log', null]]);
  const k = keys((await all()).rows, A); assert.ok(!k.includes('unterwegs_stadt_answers_v2_log') && !k.includes('voka-b1n-w4-log'));
});
await t('물은 학생의 것만', async () => {
  const r = await all({ at: { [B.sid]: [0, 0] } }); assert.ok(r.rows.length && r.rows.every((x) => x[0] === B.sid)); assert.deepEqual(Object.keys(r.rev), [B.sid]);
});
await t('여러 쪽으로 나누어 받기(줄 수와 크기)', async () => {
  const many = []; for (let i = 0; i < 130; i++) many.push(['kap' + String(i).padStart(3, '0') + '_log', '{"n":' + i + '}']);
  await put(tB, many.slice(0, 100)); await put(tB, many.slice(100));
  let rv = 0; for (let i = 0; i < 6; i++) rv = (await voka(tB, rv, [['voka-b2n-w' + i + '-log', 'z'.repeat(200000) + i, now]])).rev;
  const r = await all(), ks = r.rows.map((x) => x[0] + '|' + x[2]);
  assert.equal(new Set(ks).size, ks.length, '같은 기록이 두 번 옴');
  assert.equal(keys(r.rows, B).length, 131 + 6); assert.ok(r.n >= 5, String(r.n));
  assert.equal(r.rows.find((x) => x[2] === 'voka-b2n-w5-log')[3].length, 200001);
});
await t('받는 동안 바뀐 기록은 다음에 받음', async () => {
  const a = await ask(); assert.ok(a.j.more);
  await put(tA, [['soda-kurs-act:2026-12', '{"v":1,"neu":1}']]);
  const at = { [A.sid]: [0, 0], [B.sid]: [0, 0] }; let r = a; const rows = [...a.j.rows];
  for (let i = 0; r.j.more; i++) { assert.ok(i < 100, '끝나지 않음'); r = await post('/woche', { tok: r.j.tok, von: VON, at, cur: r.j.cur }); rows.push(...r.j.rows); }
  const n = await all({ at: a.j.rev }); assert.deepEqual(n.rows.map((x) => x[2]), ['soda-kurs-act:2026-12']); assert.equal(n.rows[0][3], '{"v":1,"neu":1}');
});
await t('읽기만 함', async () => {
  const c = async () => JSON.stringify([await sql('select * from kvrev order by sid'), await sql('select sid,rev,up from head order by sid'), await sql('select count(*) n, max(up) u from rec'), await sql('select count(*) n, max(t) t from kv')]);
  const a = await c(); await all(); await all({ von: 0 }); assert.equal(await c(), a);
});
await t('찾을 때 표를 처음부터 끝까지 읽지 않음(색인을 씀)', async () => {
  const J = JSON.stringify({ [A.sid]: [0, 0] }).replace(/'/g, "''");
  for (const q of ["SELECT kv.k FROM json_each('" + J + "') AS j CROSS JOIN kv ON kv.sid = j.key AND kv.rev > json_extract(j.value, '$[0]')", "SELECT rec.k FROM json_each('" + J + "') AS j CROSS JOIN rec ON rec.sid = j.key AND rec.r > json_extract(j.value, '$[1]') WHERE rec.app = 'vokalab'"]) {
    const p = (await sql('EXPLAIN QUERY PLAN ' + q)).map((x) => x.detail).join(' / '); assert.ok(/SEARCH (kv|rec) USING/.test(p) && !/SCAN (kv|rec)\b/.test(p), p);
  }
});
await t('요청당 D1 쿼리 수가 50개 이하', async () => {
  const c = await (await fetch(API + '/__ctl')).json(); console.log('      (요청당 최대 쿼리 ' + c.maxQueries + '개)'); assert.ok(c.maxQueries <= 50);
});

srv.kill();
fs.rmSync(TMP, { recursive: true, force: true });
console.log('\n' + pass + '개 통과');
