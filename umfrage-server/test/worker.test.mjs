// 이름 투표 서버 시험. Cloudflare에 올리기 전에 실행합니다.
//   node umfrage-server/test/worker.test.mjs       (Node 22.5 이상, python3과 cryptography 패키지 필요)
import { execFileSync } from 'node:child_process';
import http from 'node:http'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import assert from 'node:assert/strict';
import { makeD1 } from '../../sync-server/test/d1.mjs';

const HERE = path.dirname(new URL(import.meta.url).pathname), TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'soda-umfrage-'));
execFileSync('python3', ['-I', path.join(HERE, '../../sync-server/test/gen-students.py'), TMP, path.join(TMP, 'students.json')]);
const [A, B, CHEF] = JSON.parse(fs.readFileSync(path.join(TMP, 'students.json')));
const srv = http.createServer((q, a) => { const f = path.join(TMP, path.basename(q.url)); if (fs.existsSync(f)) a.end(fs.readFileSync(f)); else { a.statusCode = 404; a.end(); } });
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const SITE = 'https://sophiadeutschakademie.github.io', X = 'https://soda-umfrage.windschlaf.workers.dev', TAG = 86400000;
const { default: worker } = await import('../worker.js');
const env = { DB: makeD1(), PORTAL_DATA: `http://127.0.0.1:${srv.address().port}/`, BIS: new Date(Date.now() + TAG).toISOString() };
const post = async (p, s, o = {}, e = env, origin = SITE) => { const r = await worker.fetch(new Request(X + p, { method: 'POST', headers: origin ? { Origin: origin } : {}, body: JSON.stringify({ sid: s.sid, k: s.k, ...o }) }), e); return [r.status, await r.json()]; };
const rows = t => env.DB._db.prepare('SELECT * FROM ' + t).all().map(r => ({ ...r }));

let pass = 0;
async function t(name, fn) { try { await fn(); pass++; console.log('  ok  ' + name); } catch (e) { console.log('FAIL  ' + name + '\n      ' + (e && e.stack || e)); process.exitCode = 1; } }

await t('로그인하지 않았거나 다른 사이트이면 거절', async () => {
  assert.equal((await post('/stimme', { sid: A.sid, k: B.k }, { w: 'n1' }))[0], 401);
  assert.equal((await post('/stimme', { sid: 'f'.repeat(20), k: A.k }, { w: 'n1' }))[0], 401);
  assert.equal((await post('/stimme', A, { w: 'n1' }, env, ''))[0], 403);
  assert.equal((await post('/stimme', A, { w: 'n1' }, env, 'https://example.com'))[0], 403);
});
await t('후보에 없는 것, 빈 기타, 선생님의 표는 받지 않음', async () => {
  for (const o of [{ w: 'n9' }, {}, { w: 'x', t: ' \u200b ' }]) assert.equal((await post('/stimme', A, o))[0], 400);
  assert.equal((await post('/stimme', CHEF, { w: 'n1' }))[0], 400);
  assert.equal(rows('da').length, 0);
});
await t('끝난 뒤이거나 BIS가 없으면 받지 않음', async () => {
  assert.deepEqual(await post('/stimme', A, { w: 'n1' }, { ...env, BIS: new Date(Date.now() - 1000).toISOString() }), [410, { ok: false, why: 'zu' }]);
  assert.equal((await post('/stimme', A, { w: 'n1' }, { ...env, BIS: undefined }))[0], 410);
});
await t('한 사람이 한 번. 동시에 두 번 눌러도 한 표', async () => {
  assert.deepEqual((await post('/stand', A))[1], { ok: true, offen: true, da: false });
  const r = await Promise.all([post('/stimme', A, { w: 'n2' }), post('/stimme', A, { w: 'n3' })]);
  assert.deepEqual(r.map(x => x[0]).sort(), [200, 409]);
  assert.equal(rows('zahl').reduce((n, x) => n + x.n, 0), 1);
  assert.equal((await post('/stand', A))[1].da, true);
});
await t('익명: 누가 무엇을 골랐는지가 남지 않음', async () => {
  assert.equal((await post('/stimme', B, { w: 'x', t: '  곰돌\n선생  ' + '가'.repeat(40) }))[0], 200);
  assert.deepEqual(rows('da').map(Object.keys), [['h'], ['h']]);
  assert.deepEqual(Object.keys(rows('zahl')[0]), ['w', 'n']); assert.deepEqual(Object.keys(rows('txt')[0]), ['z', 't']);
  const alles = JSON.stringify(['da', 'zahl', 'txt'].map(rows));
  for (const s of [A, B]) assert.ok(!alles.includes(s.sid) && !alles.includes(s.name));
  assert.equal([...rows('txt')[0].t].length, 20); assert.ok(rows('txt')[0].t.startsWith('곰돌 선생 가'));
  for (const q of ['da', 'zahl', 'txt']) assert.throws(() => env.DB._db.prepare('SELECT rowid FROM ' + q).all());
});
await t('결과는 선생님만, 다섯 명부터', async () => {
  assert.equal((await post('/ergebnis', A))[0], 401);
  assert.deepEqual((await post('/ergebnis', CHEF))[1], { ok: true, n: 2, min: 5, offen: true });
  for (const h of ['a', 'b', 'c']) env.DB._db.prepare('INSERT INTO da VALUES (?)').run(h);
  const j = (await post('/ergebnis', CHEF))[1];
  assert.equal(j.n, 5); assert.equal(j.w.x, 1); assert.equal(j.t.length, 1);
});
srv.close(); fs.rmSync(TMP, { recursive: true });
console.log(pass + '개 통과' + (process.exitCode ? ', 실패 있음' : ''));
