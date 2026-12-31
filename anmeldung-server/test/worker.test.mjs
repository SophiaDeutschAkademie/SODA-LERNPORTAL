// 수강 신청 서버 시험. 서버 코드를 고치면 올리기 전에 이 폴더에서 실행합니다.
//   node test/worker.test.mjs        (Node 22 이상, python3과 cryptography 패키지 필요)
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';

const HERE = path.dirname(new URL(import.meta.url).pathname), W = process.argv[2] || path.join(HERE, '..', 'worker.js');
const API = 'http://127.0.0.1:18897', SITE = 'http://127.0.0.1:18898';
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'anm-test-'));
execFileSync('python3', ['-I', path.join(HERE, 'gen-files.py'), path.join(TMP, 'SODA-LERNPORTAL', 'data'), path.join(TMP, 'info.json')]);
const P = JSON.parse(fs.readFileSync(path.join(TMP, 'info.json')));
const srv = spawn('node', ['--no-warnings', path.join(HERE, 'serve.mjs'), W, TMP, '18897', '18898'], { stdio: ['ignore', 'pipe', 'inherit'] });
srv.on('exit', c => { if (c) { console.log('시험 서버가 끝났습니다(포트 사용 중?)'); process.exit(2); } });
await new Promise(r => srv.stdout.once('data', r));

let pass = 0;
async function t(name, fn) { try { await fn(); pass++; console.log('  ok  ' + name); } catch (e) { console.log('FAIL  ' + name + '\n      ' + (e && e.stack || e)); process.exitCode = 1; } }
async function post(p, body, o = {}) {
  const r = await fetch(API + p, { method: 'POST', headers: { 'Content-Type': 'text/plain', Origin: o.origin === undefined ? SITE : o.origin, ...(o.ip ? { 'CF-Connecting-IP': o.ip } : {}) }, body: typeof body === 'string' ? body : JSON.stringify(body) });
  let j = null; try { j = await r.json(); } catch (e) {}
  if (j && j.rows) j.rows.forEach(x => { x.d = JSON.parse(x.d); });
  return { st: r.status, j, h: r.headers };
}
const sql = async q => (await fetch(API + '/__sql?q=' + encodeURIComponent(q))).json();
const mon = n => { const d = new Date(Date.now() + 9 * 3600000); return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1)).toISOString().slice(0, 7); };
const key = () => crypto.randomUUID();
const neu = (o = {}, d = {}) => ({ v: 1, typ: 'neu', key: key(), mon: mon(1), hp: '', d: { name: '홍길동', tel: '010-1234-5678', kakao: 'hong', land: '대한민국', fach: '음대 - 피아노', level: 'A2', dauer: '6–9개월', weg: ['독학'], europ: '없음', zweck: ['유학', '업무'], ziel: 'B2', zert: ['없음'], kurs: ['정규 A2'], modus: '온라인', plan: '6개월 이상', std: '1–2시간', quelle: '인스타그램', slots: 'f'.repeat(20) + '0'.repeat(26), note: '첫 줄\n둘째 줄', ...d }, ...o });
const wieder = (o = {}, d = {}) => ({ v: 1, typ: 'wieder', key: key(), mon: mon(1), hp: '', d: { name: '김하늘', weiter: '계속 수강', kurs: ['정규 B1'], modus: '오프라인', slots: 'f'.repeat(20) + '0'.repeat(26), ...d }, ...o });

await t('상태 확인', async () => { const j = await (await fetch(API + '/')).json(); assert.deepEqual(j, { ok: true, service: 'soda-anmeldung', db: 'ok' }); });
await t('처음 신청 저장: 적은 내용 그대로, 상태는 새 신청', async () => {
  const r = await post('/apply', neu()); assert.equal(r.st, 200, JSON.stringify(r.j)); assert.equal(r.j.ok, true); assert.equal(r.h.get('access-control-allow-origin'), SITE);
  const x = (await sql('SELECT * FROM app'))[0]; assert.equal(x.typ, 'neu'); assert.equal(x.st, 'new'); assert.equal(x.src, 'web'); assert.equal(x.name, '홍길동'); assert.equal(x.mon, mon(1));
  const d = JSON.parse(x.d); assert.deepEqual(d.zweck, ['유학', '업무']); assert.equal(d.note, '첫 줄\n둘째 줄'); assert.equal(d.name, undefined);
});
await t('알림 메일에 이름과 연락처가 없음', async () => {
  const { mails } = await (await fetch(API + '/__ctl')).json(); assert.equal(mails.length, 1);
  assert.equal(mails[0].app, 'lehrwerk'); assert.equal(mails[0].v, 1); assert.ok(mails[0].body.includes('처음 신청'));
  assert.ok(!/홍길동|1234|hong/.test(JSON.stringify(mails[0])));
});
await t('같은 key로 다시 보내면 한 번만 저장', async () => {
  const b = neu(); const a = await post('/apply', b), c = await post('/apply', b);
  assert.equal(a.j.ok && c.j.ok, true); assert.equal(a.j.at, c.j.at); assert.equal((await sql('SELECT COUNT(*) AS n FROM app'))[0].n, 2);
});
await t('빠진 칸이 있으면 저장하지 않음', async () => {
  for (const [d, f] of [[{ name: ' ' }, 'name'], [{ tel: '010' }, 'tel'], [{ zweck: [] }, 'zweck'], [{ kurs: undefined }, 'kurs'], [{ modus: '' }, 'modus'], [{ slots: 'zz' }, 'slots']]) {
    const r = await post('/apply', neu({}, d)); assert.equal(r.st, 400, f); assert.equal(r.j.field, f);
  }
  for (const m of ['2020-01', mon(-1), mon(5), '2027-13', '']) assert.equal((await post('/apply', neu({ mon: m }))).j.field, 'mon');
  assert.equal((await sql('SELECT COUNT(*) AS n FROM app'))[0].n, 2);
});
await t('재등록: 계속 수강이면 과정과 방식이 있어야 하고, 휴학 · 종료는 이름만으로 됨', async () => {
  assert.equal((await post('/apply', wieder({}, { kurs: [] }))).j.field, 'kurs');
  assert.equal((await post('/apply', wieder({}, { modus: '' }))).j.field, 'modus');
  assert.equal((await post('/apply', wieder())).st, 200);
  assert.equal((await post('/apply', wieder({}, { name: '박서준', weiter: '일시 휴학', kurs: undefined, modus: undefined, slots: undefined }))).st, 200);
});
await t('사람에게 보이지 않는 칸이 채워지면 받은 척만 함', async () => {
  const n = (await sql('SELECT COUNT(*) AS n FROM app'))[0].n, r = await post('/apply', neu({ hp: 'x' })); assert.equal(r.st, 200); assert.equal((await sql('SELECT COUNT(*) AS n FROM app'))[0].n, n);
});
await t('다른 사이트 · 큰 본문 · 깨진 본문은 거절', async () => {
  assert.equal((await post('/apply', neu(), { origin: 'https://evil.example' })).st, 403);
  assert.equal((await post('/apply', neu(), { origin: '' })).st, 403);
  assert.equal((await post('/apply', '{"v":1,"x":"' + 'a'.repeat(21000) + '"}')).st, 413);
  assert.equal((await post('/apply', 'nope')).st, 400);
});
await t('한 주소에서 한 시간에 20번까지. IP는 저장하지 않음', async () => {
  let st = 0; for (let i = 0; i < 21; i++) st = (await post('/apply', wieder({}, { name: '연속' + i }), { ip: '203.0.113.9' })).st;
  assert.equal(st, 429); assert.ok(!JSON.stringify(await sql('SELECT * FROM lim')).includes('203.0.113.9'));
  assert.equal((await post('/apply', wieder(), { ip: '203.0.113.10' })).st, 200);
});
let tok = '';
await t('관리자 파일의 키로만 토큰을 줌', async () => {
  const A = P['시험관리자'], B = P['김하늘'];
  const r = await post('/admin/token', { sid: A.sid, k: A.k }); assert.equal(r.st, 200, JSON.stringify(r.j)); tok = r.j.tok;
  assert.equal((await post('/admin/token', { sid: B.sid, k: B.k })).st, 403);
  assert.equal((await post('/admin/token', { sid: A.sid, k: B.k })).st, 401);
  assert.equal((await post('/admin/token', { sid: '0'.repeat(20), k: A.k })).st, 404);
  assert.equal((await post('/admin/list', { tok: tok.slice(0, -3) + 'abc' })).st, 401);
  assert.equal((await post('/admin/list', {})).st, 401);
});
let rows = [];
await t('목록: 모두 받고, 바뀐 것이 없으면 same', async () => {
  const r = await post('/admin/list', { tok }); assert.equal(r.st, 200); rows = r.j.rows; assert.equal(rows.length, (await sql('SELECT COUNT(*) AS n FROM app'))[0].n);
  assert.equal(rows[0].d.fach, '음대 - 피아노'); assert.equal((await post('/admin/list', { tok, rev: r.j.rev })).j.same, 1);
  assert.equal((await post('/admin/count', { tok })).j.n, rows.length);
});
await t('상태 여러 건 · 메모 · 내용 고치기', async () => {
  const [x, y] = rows; let r = await post('/admin/set', { tok, ids: [x.id, y.id], set: { st: 'done' } }); assert.equal(r.st, 200); assert.ok(r.j.rows.every(z => z.st === 'done'));
  r = await post('/admin/set', { tok, ids: [x.id], set: { memo: '전화함\n2월부터', mon: mon(2), name: '홍길순', d: { tel: '010-9999-0000', note: '' } } });
  const z = r.j.rows[0]; assert.equal(z.memo, '전화함\n2월부터'); assert.equal(z.mon, mon(2)); assert.equal(z.name, '홍길순'); assert.equal(z.d.tel, '010-9999-0000'); assert.equal(z.d.note, undefined); assert.equal(z.d.kakao, 'hong');
  assert.equal((await post('/admin/set', { tok, ids: [x.id], set: { st: '이상' } })).st, 400);
  assert.equal((await post('/admin/set', { tok, ids: [x.id, y.id], set: { memo: 'a' } })).st, 400);
});
await t('가져오기: 같은 응답은 한 번만, 맞는 칸이 없는 질문과 답은 그대로 둠', async () => {
  const row = { typ: 'neu', at: Date.now() - 9e9, mon: '2026-09', src: 'forms', ref: 'forms:neu:12:46014.5', name: '옛 신청', d: { level: 'B1', kurs: ['정규 B1'], q: [['성함', '옛 신청'], ['전공', '']] } };
  let r = await post('/admin/add', { tok, rows: [row, { ...row, ref: 'forms:neu:13:46015.5' }] }); assert.equal(r.st, 200, JSON.stringify(r.j)); assert.equal(r.j.rows.length, 2); assert.equal(r.j.skip, 0);
  assert.equal(r.j.rows[0].st, ''); assert.deepEqual(r.j.rows[0].d.q[0], ['성함', '옛 신청']);
  r = await post('/admin/add', { tok, rows: [row] }); assert.equal(r.j.rows.length, 0); assert.equal(r.j.skip, 1);
});
await t('지우기와 되돌리기', async () => {
  const x = (await post('/admin/list', { tok })).j.rows[2]; await post('/admin/del', { tok, ids: [x.id] });
  let l = (await post('/admin/list', { tok })).j.rows; assert.ok(!l.some(r => r.id === x.id));
  await post('/admin/add', { tok, rows: [x] }); l = (await post('/admin/list', { tok })).j.rows; const z = l.find(r => r.id === x.id); assert.ok(z); assert.equal(z.st, x.st); assert.equal(z.at, x.at); assert.deepEqual(z.d, x.d);
});
await t('개인정보 지우기: 통계에 쓰는 값만 남음', async () => {
  const x = (await post('/admin/list', { tok })).j.rows.find(r => r.name === '홍길순'); const r = await post('/admin/anon', { tok, ids: [x.id] }), z = r.j.rows[0];
  assert.equal(z.name, ''); assert.equal(z.memo, ''); assert.ok(z.anon > 0); assert.equal(z.d.quelle, '인스타그램'); assert.deepEqual(z.d.kurs, ['정규 A2']);
  for (const k of ['tel', 'kakao', 'fach', 'slots', 'note', 'q']) assert.equal(z.d[k], undefined, k);
});
await t('여러 쪽 목록', async () => {
  for (let i = 0; i < 5; i++) await post('/admin/add', { tok, rows: Array.from({ length: 100 }, (_, n) => ({ typ: 'wieder', at: Date.now() - 1e9 + i * 100 + n, mon: '2026-10', src: 'hand', name: '많음' + i + '-' + n, d: {} })) });
  let off = 0, all = [], r; do { r = (await post('/admin/list', { tok, off })).j; all = all.concat(r.rows); off = all.length; } while (r.more);
  assert.equal(all.length, (await sql('SELECT COUNT(*) AS n FROM app'))[0].n); assert.equal(new Set(all.map(x => x.id)).size, all.length);
});
await t('개인정보 지우기: 여러 건 한꺼번에, 다른 신청은 그대로', async () => {
  const L = (await post('/admin/list', { tok })).j.rows, S = L.filter(x => /^많음0/.test(x.name)).slice(0, 80), other = L.find(x => /^많음1/.test(x.name));
  const r = await post('/admin/anon', { tok, ids: S.map(x => x.id) }); assert.equal(r.j.rows.length, 80); assert.ok(r.j.rows.every(x => x.name === '' && x.anon > 0));
  assert.equal((await sql(`SELECT name FROM app WHERE id = '${other.id}'`))[0].name, other.name);
});
await t('개인정보 지우기: 이름으로 세던 수(np · nx)를 남기고, 지웠다가 되돌려도 그대로', async () => {
  const S = (await post('/admin/list', { tok })).j.rows.filter(x => /^많음1-5/.test(x.name)).slice(0, 4), num = { [S[0].id]: [2, 1], [S[1].id]: [1, 0], [S[2].id]: [1, 99], [S[3].id]: 'x' };
  const by = Object.fromEntries((await post('/admin/anon', { tok, ids: S.map(x => x.id), num })).j.rows.map(x => [x.id, x]));
  assert.deepEqual([by[S[0].id].d.np, by[S[0].id].d.nx], [2, 1]); assert.deepEqual([by[S[1].id].d.np, by[S[1].id].d.nx], [1, 0]); assert.equal(by[S[2].id].d.np, undefined); assert.equal(by[S[3].id].d.np, undefined);
  const again = (await post('/admin/anon', { tok, ids: [S[0].id] })).j.rows[0]; assert.deepEqual([again.d.np, again.d.nx], [2, 1]);
  await post('/admin/del', { tok, ids: [S[0].id] }); const back = (await post('/admin/add', { tok, rows: [again] })).j.rows[0]; assert.deepEqual([back.d.np, back.d.nx], [2, 1]); assert.equal(back.name, '');
  const f = (await post('/admin/add', { tok, rows: [{ typ: 'wieder', at: Date.now(), mon: '2026-11', src: 'hand', name: '이름있음', d: { np: 5, nx: 5 } }] })).j.rows[0]; assert.equal(f.d.np, undefined);
});
await t('요청 하나가 쓰는 쿼리가 D1 무료 요금제 제한(50개) 안', async () => { const c = await (await fetch(API + '/__ctl')).json(); assert.ok(c.ctl.max <= 50, String(c.ctl.max)); console.log('      가장 많이 쓴 요청: ' + c.ctl.max + '개'); });
await t('메일 서버가 없어도 신청은 저장됨', async () => {
  await fetch(API + '/__ctl?mail=no'); assert.equal((await post('/apply', wieder({}, { name: '메일없음' }))).st, 200); await fetch(API + '/__ctl?mail=ok');
});
srv.removeAllListeners('exit'); srv.kill(); fs.rmSync(TMP, { recursive: true, force: true });
console.log(pass + '개 통과');
