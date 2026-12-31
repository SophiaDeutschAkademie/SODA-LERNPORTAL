/* SODA 수강 신청 서버 (Cloudflare Worker, 이름: soda-anmeldung)

   학원 홈페이지의 수강 신청 페이지(https://www.sophiadeutsch.com/anmeldung.html)가 보낸 신청서(처음 신청 · 재등록)를 받아 저장하고,
   학습 포탈(SODA-LERNPORTAL) 관리자 화면의 「수강 신청」이 그 신청서를 보고 관리하게 합니다.
   통계는 관리자 화면(SODA-LERNPORTAL/anmeldung.js)이 받은 목록으로 계산합니다.

   Cloudflare 설정
   - D1 데이터베이스 soda-anmeldung을 이 Worker에 바인딩합니다. 변수 이름은 DB입니다. 표는 첫 요청 때 자동으로 만듭니다.
   - 그 밖의 설정은 필요 없습니다. 토큰 서명 키는 첫 요청 때 무작위로 만들어 D1(sys 표)에 보관합니다.
   - 홈페이지에서 낸 가능 시간을 학습 포탈 「시간표 집계」에 바로 올립니다(아래 「시간표 집계에 올리기」).
     시간표 집계의 자료가 있는 학습 저장 서버(soda-sync)의 D1을 SYNC라는 이름으로 바인딩합니다. 없으면 올리지 않습니다.
   - 새 신청 알림 메일은 SODA Modelltest 제출 받기(Google Apps Script)로 보냅니다. 배포된 스크립트가 lehrwerk 형식을 모르는 예전 버전이어도 메일이 오게,
     Lehrwerk의 학습 앱처럼 예전 형식의 칸(kind · exam · mt · module)도 함께 넣습니다.
     Worker 변수 MAIL_URL을 넣으면 그 주소를 쓰고, off로 두면 메일을 보내지 않습니다. 메일에는 신청자의 정보를 넣지 않습니다.

   요청 (본문은 JSON)
   - GET  /             상태 확인 {ok, service, db}
   - POST /apply        홈페이지가 신청서를 보냅니다. {v:1, typ:'neu'|'wieder', key, mon:'YYYY-MM', d:{칸: 값}, hp} → {ok, at}
                        key: 브라우저가 만든 무작위 값. 같은 key가 다시 오면(다시 보내기) 한 번만 저장합니다.
                        hp: 사람에게 보이지 않는 칸. 채워져 오면 받은 척만 합니다.
   - POST /admin/token  {sid, k}  학습 포탈 관리자 파일(data/{sid}.bin)이 키 k로 열리고 role이 admin인지 확인하고 토큰을 줍니다(13시간).
   - POST /admin/count  {tok} → {ok, rev, n}  아직 처리하지 않은 새 신청 수(관리자 화면 머리글의 숫자)
   - POST /admin/list   {tok, rev?, off?} → {ok, rev, same:1} 또는 {ok, rev, rows, more}  줄의 d는 JSON 글입니다
   - POST /admin/set    {tok, ids, set:{st?, memo?, mon?, name?, d?}}  상태 · 메모 · 내용 고치기
   - POST /admin/add    {tok, rows}  엑셀 가져오기 · 직접 추가 · 지운 신청 되돌리기. 같은 ref(가져온 응답)는 다시 넣지 않습니다
   - POST /admin/del    {tok, ids}  지우기
   - POST /admin/anon   {tok, ids, num: {id: [np, nx]}}  보관 기간이 지난 신청에서 이름 · 연락처 · 적은 글을 지우고 통계에 쓰는 값만 남깁니다(num은 아래 nums)

   저장하는 것(표 app): 신청자가 적은 내용, 신청 시각, 상태와 메모. IP 주소는 저장하지 않습니다
   (한꺼번에 여러 번 보내는 것을 막으려고 IP를 서명 키로 바꾼 값과 횟수만 한 시간 동안 lim 표에 둡니다). */

const SITE = ['https://www.sophiadeutsch.com', 'https://sophiadeutsch.com'];
const PORTAL = ['https://sophiadeutschakademie.github.io'];
const PORTAL_DATA = 'https://sophiadeutschakademie.github.io/SODA-LERNPORTAL/data/';
const PORTAL_PAGE = 'https://sophiadeutschakademie.github.io/SODA-LERNPORTAL/';
const MAIL_URL = 'https://script.google.com/macros/s/AKfycbxMAWjrhVgLqgKBYa3tZBIxbfnQ7Y1DYzmKO9fOonJbSdHE6_g1TDEXeykziZo1ujTt7g/exec';
const TOKEN_TTL = 13 * 3600000, HOUR = 3600000, DAY = 86400000, KST = 9 * 3600000;
const MAX_APPLY = 20000, MAX_ADMIN = 3000000; // 받는 본문 최대 글자 수
const PER_IP = 20, PER_DAY = 300, MAIL_DAY = 80; // 한 주소가 한 시간에 보낼 수 있는 수, 하루에 받는 수, 하루에 보내는 알림 수
const PAGE = 200; // 목록 한 쪽의 줄 수

/* 신청서의 칸. s(최대 글자 수, 최소 글자 수): 글, a(최대 개수, 최소 개수): 고른 것 여러 개. 고르는 칸의 값은 홈페이지가 정하고 여기서는 길이만 봅니다 */
const s = (max, min = 0) => ({ max, min }), a = (n, min = 0) => ({ n, min });
const SPEC = {
  neu: {
    tel: s(40, 7), kakao: s(60, 1), land: s(40, 1), fach: s(100, 1),
    level: s(40, 1), dauer: s(40), weg: a(12), wegT: s(200), buch: s(500), europ: s(20, 1),
    zweck: a(12, 1), zweckT: s(200), ziel: s(40, 1), zert: a(12), zertT: s(300),
    kurs: a(16, 1), modus: s(40, 1), plan: s(40, 1), std: s(40, 1),
    quelle: s(60, 1), quelleT: s(200), slots: s(46), note: s(1000)
  },
  wieder: { weiter: s(20, 1), kurs: a(16), level: s(40), modus: s(40), slots: s(46), note: s(1000), tel: s(40), kakao: s(60) }
};
/* 통계에 쓰는 칸. 개인정보를 지울 때 이 칸만 남깁니다 */
const KEEP = ['land', 'level', 'dauer', 'weg', 'europ', 'zweck', 'ziel', 'zert', 'kurs', 'modus', 'plan', 'std', 'quelle', 'weiter', 'np', 'nx'];
/* 이름이 없어지면 셀 수 없는 수 두 개를 화면이 미리 세어 보냅니다. np: 그 신청의 사람 수(둘이 함께 적었으면 2), nx: 그 가운데 다음 달에도 계속 수강한다고 답한 사람 수 */
const nums = (d, v) => { if (Array.isArray(v) && v.length === 2 && v.every(n => Number.isInteger(n) && n >= 0 && n <= 9)) { d.np = v[0]; d.nx = v[1]; } return d; };
/* 상태: '' 미분류(옮겨 온 신청), new 새 신청, talk 상담 중, wait 대기, done 등록, no 등록 안 함, cancel 등록 후 취소 */
const STS = ['', 'new', 'talk', 'wait', 'done', 'no', 'cancel'];

const enc = new TextEncoder(), dec = new TextDecoder();
let ready = null, hmacKey = null;

export default {
  async fetch(request, env, ctx) {
    const path = new URL(request.url).pathname.replace(/\/+$/, '') || '/';
    const origin = request.headers.get('Origin') || '';
    const extra = String(env.EXTRA_ORIGINS || '').split(',').map(x => x.trim()).filter(Boolean); // 시험용. 보통은 비워 둡니다
    const allowed = (path === '/apply' ? SITE : PORTAL).concat(extra).includes(origin);
    const cors = allowed ? { 'Access-Control-Allow-Origin': origin, 'Vary': 'Origin' } : {};
    if (request.method === 'OPTIONS') {
      return new Response(null, {
        status: allowed ? 204 : 403,
        headers: { ...cors, 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400' }
      });
    }
    try {
      if (request.method === 'GET' && path === '/') { const o = await health(env); if (o.ok) later(ctx, plans(env)); return json(o, 200, cors); }
      const h = ROUTES[path];
      if (!h || request.method !== 'POST') return json({ error: 'notfound' }, 404, cors);
      if (!allowed) return json({ error: 'origin' }, 403, cors);
      if (!env.DB) return json({ error: 'nodb' }, 500, cors);
      const text = await request.text();
      if (text.length > (path === '/apply' ? MAX_APPLY : MAX_ADMIN)) throw fail(413, 'large');
      let b; try { b = JSON.parse(text); } catch (e) { throw fail(400, 'json'); }
      if (!b || typeof b !== 'object') throw fail(400, 'json');
      await schema(env);
      if (path !== '/apply' && path !== '/admin/token' && !(await tokenSid(b.tok, env))) throw fail(401, 'token');
      return json(await h(b, env, request, ctx), 200, cors);
    } catch (e) {
      const status = (e && e.status) || 500;
      if (status === 500) console.log('error', path, (e && e.message) || e);
      return json({ error: (e && e.code) || 'server', ...(e && e.field ? { field: e.field } : {}) }, status, cors);
    }
  }
};

function json(o, status, cors) {
  return new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...cors } });
}
async function later(ctx, p) { if (ctx && ctx.waitUntil) ctx.waitUntil(p); else await p; }
function fail(status, code, field) { const e = new Error(code); e.status = status; e.code = code; e.field = field; return e; }

async function health(env) {
  if (!env.DB) return { ok: false, service: 'soda-anmeldung', db: 'missing' };
  try { await schema(env); return { ok: true, service: 'soda-anmeldung', db: 'ok' }; }
  catch (e) { return { ok: false, service: 'soda-anmeldung', db: 'error' }; }
}
function schema(env) {
  if (!ready) {
    ready = env.DB.batch([
      'CREATE TABLE IF NOT EXISTS sys (k TEXT PRIMARY KEY, v TEXT NOT NULL)',
      'CREATE TABLE IF NOT EXISTS lim (k TEXT PRIMARY KEY, n INTEGER NOT NULL, until INTEGER NOT NULL)',
      /* typ neu 처음 신청 · wieder 재등록, at 신청 시각, mon 시작하는 달 · 수강할 달, src web 홈페이지 · forms Microsoft Forms · hand 직접 추가,
         ref 두 번 넣지 않게 하는 값, d 적은 내용(JSON), st 상태, anon 개인정보를 지운 시각(0이면 그대로) */
      "CREATE TABLE IF NOT EXISTS app (id TEXT PRIMARY KEY, typ TEXT NOT NULL, at INTEGER NOT NULL, mon TEXT NOT NULL, src TEXT NOT NULL, ref TEXT UNIQUE, name TEXT NOT NULL, d TEXT NOT NULL, st TEXT NOT NULL DEFAULT '', memo TEXT NOT NULL DEFAULT '', anon INTEGER NOT NULL DEFAULT 0, up INTEGER NOT NULL)",
      'CREATE INDEX IF NOT EXISTS app_at ON app (at, id)'
    ].map(q => env.DB.prepare(q))).then(async () => {
      /* pl 시간표 집계에 올렸는지: 0 아직, 1 올림, 2 올릴 시간표가 없음. 처음에 만든 표에는 없던 칸이라 없으면 더합니다 */
      if (!(await env.DB.prepare("SELECT COUNT(*) AS n FROM pragma_table_info('app') WHERE name = 'pl'").first('n'))) {
        await env.DB.prepare('ALTER TABLE app ADD COLUMN pl INTEGER NOT NULL DEFAULT 0').run().catch(e => { if (!/duplicate/i.test(String(e && e.message))) throw e; });
      }
      await env.DB.prepare("CREATE INDEX IF NOT EXISTS app_pl ON app (at) WHERE src = 'web' AND pl = 0").run();
    }).catch(e => { ready = null; throw e; });
  }
  return ready;
}

/* ---------- 도우미 ---------- */
const hex = u => Array.from(u, x => x.toString(16).padStart(2, '0')).join('');
const rand = n => crypto.getRandomValues(new Uint8Array(n));
function b64u(u8) { let t = ''; for (const x of u8) t += String.fromCharCode(x); return btoa(t).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
function unb64(t) { return Uint8Array.from(atob(t), c => c.charCodeAt(0)); }
function unb64u(t) { return unb64(t.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((t.length + 3) % 4)); }
function clean(v, max, multi) {
  let t = String(v === null || v === undefined ? '' : v).normalize('NFC').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '');
  t = multi ? t.replace(/\r\n?/g, '\n').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n') : t.replace(/\s+/g, ' ');
  return t.trim().slice(0, max);
}
const isMon = m => /^20\d\d-(0[1-9]|1[0-2])$/.test(String(m || ''));
function monOf(t, add) { const d = new Date(t + KST); return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + (add || 0), 1)).toISOString().slice(0, 7); }
const bump = DB => DB.prepare("INSERT INTO sys (k, v) VALUES ('rev', '1') ON CONFLICT (k) DO UPDATE SET v = CAST(CAST(v AS INTEGER) + 1 AS TEXT)");
async function revOf(DB) { return Number(await DB.prepare("SELECT v FROM sys WHERE k = 'rev'").first('v')) || 0; }

/* 적은 내용 다듬기. strict: 홈페이지에서 온 신청(빠진 칸이 있으면 거절), 아니면 있는 칸만 받습니다 */
function fields(typ, d, strict) {
  const out = {}, spec = SPEC[typ], src = d && typeof d === 'object' ? d : {};
  for (const k of Object.keys(spec)) {
    const f = spec[k], v = src[k];
    if (f.n) {
      const list = Array.isArray(v) ? [...new Set(v.map(x => clean(x, 60)).filter(Boolean))].slice(0, f.n) : [];
      if (strict && list.length < f.min) throw fail(400, 'input', k);
      if (list.length) out[k] = list;
    } else {
      const t = clean(v, f.max, f.max > 100);
      if (strict && t.length < f.min) throw fail(400, 'input', k);
      if (t) out[k] = t;
    }
  }
  if (out.slots && !/^[0-9a-f]{46}$/.test(out.slots)) { if (strict) throw fail(400, 'input', 'slots'); delete out.slots; }
  return out;
}

/* ---------- 신청 받기 ---------- */
async function apply(b, env, request, ctx) {
  const now = Date.now(), DB = env.DB, typ = b.typ;
  if (b.hp) return { ok: true, at: now }; // 사람에게 보이지 않는 칸이 채워져 오면 받은 척만 합니다
  if (b.v !== 1 || (typ !== 'neu' && typ !== 'wieder')) throw fail(400, 'input', 'typ');
  if (!/^[A-Za-z0-9-]{16,64}$/.test(String(b.key || ''))) throw fail(400, 'input', 'key');
  if (!isMon(b.mon) || b.mon < monOf(now) || b.mon > monOf(now, 4)) throw fail(400, 'input', 'mon');
  const name = clean(b.d && b.d.name, 40); if (!name) throw fail(400, 'input', 'name');
  const d = fields(typ, b.d, true), ref = 'web:' + b.key;
  if (typ === 'wieder' && d.weiter === '계속 수강') { if (!d.kurs) throw fail(400, 'input', 'kurs'); if (!d.modus) throw fail(400, 'input', 'modus'); }
  const old = await DB.prepare('SELECT at FROM app WHERE ref = ?1').bind(ref).first('at');
  if (old) return { ok: true, at: old };
  await limit(env, request, now);
  const r = await DB.batch([
    DB.prepare("INSERT OR IGNORE INTO app (id, typ, at, mon, src, ref, name, d, st, memo, anon, up) VALUES (?1, ?2, ?3, ?4, 'web', ?5, ?6, ?7, 'new', '', 0, ?3)")
      .bind(hex(rand(8)), typ, now, b.mon, ref, name, JSON.stringify(d)),
    bump(DB)
  ]);
  if (r[0].meta && r[0].meta.changes) await later(ctx, Promise.all([plans(env), notice(env, typ, now)]));
  return { ok: true, at: now };
}
/* 한 주소에서 한 시간에 PER_IP번, 하루에 모두 PER_DAY번까지 받습니다 */
async function limit(env, request, now) {
  const DB = env.DB, ip = request.headers.get('CF-Connecting-IP') || '', day = 'd:' + new Date(now + KST).toISOString().slice(0, 10);
  const key = ip ? 'i:' + b64u(new Uint8Array(await crypto.subtle.sign('HMAC', await signKey(env), enc.encode('ip|' + ip + '|' + Math.floor(now / HOUR))))).slice(0, 22) : '';
  await DB.prepare('DELETE FROM lim WHERE until < ?1').bind(now).run();
  for (const [k, max, until] of [[key, PER_IP, now + HOUR], [day, PER_DAY, now + DAY]]) {
    if (!k) continue;
    const n = await DB.prepare('INSERT INTO lim (k, n, until) VALUES (?1, 1, ?2) ON CONFLICT (k) DO UPDATE SET n = n + 1 RETURNING n').bind(k, until).first('n');
    if (n > max) throw fail(429, 'many');
  }
}
/* ---------- 시간표 집계에 올리기 ----------
   홈페이지로 들어온 신청서의 가능 시간을 관리자의 「시간표 집계」(SODA-LERNPORTAL/stundenplan.js)에 넣습니다.
   - 시간표 집계의 자료는 soda-sync의 D1 kv 표에 관리자 파일 id(sid)로 있습니다. soda-sync의 /kv와 같은 방법으로 씁니다: kvrev의 번호를 1 올리고 그 번호로 한 줄씩.
     관리자 화면은 그 번호 뒤의 줄을 받아 가므로, 시간표 집계를 열어 두었으면 1분 안에, 아니면 열 때 나옵니다.
   - sid는 관리자가 수강 신청 화면을 열 때(/admin/token) 확인한 값을 sys 표에 적어 두고 씁니다.
   - 바꾼 시각은 신청 시각입니다. 그 뒤에 관리자가 시간표 집계에서 고치거나 지운 것은 덮어쓰지 않습니다. 같은 사람이 같은 달 · 같은 반에 다시 내면 새 시간표로 바뀝니다.
   - 신청마다 한 번만 올립니다(pl). 올리지 못하면 다음 신청이나 신청 페이지가 열릴 때 다시 합니다.
   plansOf는 화면(anmeldung.js)의 plansOf와 같은 규칙입니다. 고치면 두 곳을 함께 고칩니다 */
const TEACH = ['TestDaF 대비반', '생활 회화반']; // 강사가 온라인으로 하는 수업. 시간표 집계에서 저마다 한 반입니다
function plansOf(name, mon, d, at) {
  const nm = String(name || '').normalize('NFC').replace(/[\s:]+/g, ' ').trim().slice(0, 40), out = {};
  if (!nm || !/^[0-9a-f]{46}$/.test(d.slots || '') || /^0*$/.test(d.slots)) return [];
  const lv = { '처음': '문법', 'A1': '문법', 'C2': 'C1' }[d.level] || (/^(A2|B1|B2|C1)$/.test(d.level || '') ? d.level : '문법');
  const place = d.modus === '온라인' || d.modus === '오프라인' ? d.modus : '무관';
  for (const k of d.kurs && d.kurs.length ? d.kurs : ['정규']) {
    const one = /^(개인|아비투어)|개인$/.test(k), own = TEACH.includes(k), note = k === '서울대 그룹' || one ? [k] : [];
    const l = k === '학업 코칭' ? '' : own ? k : /^문법/.test(k) ? '문법' : /^정규 /.test(k) ? k.slice(3).replace('C2', 'C1') : /^자격증 /.test(k) ? k : lv;
    if (!l) continue;
    if (out[l]) { if (!one) out[l].mode = '그룹'; out[l].ks.push(...note); continue; }
    out[l] = { mode: one ? '개인' : '그룹', place: own ? '온라인' : place, ks: note };
  }
  return Object.keys(out).map(l => {
    const x = out[l], note = x.ks.concat(d.modus === '병행' && !TEACH.includes(l) ? ['온라인 · 오프라인 병행'] : [], d.note ? [d.note] : []).join(' · ').slice(0, 400);
    return { k: 'stundenplan:' + mon + ':' + l + ':' + nm, v: JSON.stringify({ v: 1, name: nm, level: l, month: mon, mode: x.mode, place: x.place, slots: d.slots, at, ...(note ? { note } : {}) }), t: at };
  });
}
async function plans(env) {
  if (!env.SYNC) return;
  try {
    const DB = env.DB, L = (await DB.prepare("SELECT id, at, mon, name, d FROM app WHERE src = 'web' AND pl = 0 ORDER BY at LIMIT 5").all()).results || [];
    if (!L.length) return;
    const sid = await DB.prepare("SELECT v FROM sys WHERE k = 'admin'").first('v');
    if (!sid) return;
    for (const x of L) {
      const items = plansOf(x.name, x.mon, dOf(x), x.at), now = Date.now();
      if (items.length) await env.SYNC.batch([
        env.SYNC.prepare('INSERT INTO kvrev (sid, rev, up) VALUES (?1, 1, ?2) ON CONFLICT (sid) DO UPDATE SET rev = kvrev.rev + 1, up = excluded.up').bind(sid, now),
        env.SYNC.prepare('INSERT INTO kv (sid, k, v, t, rev, sz) ' +
          "SELECT ?1, json_extract(value, '$.k'), json_extract(value, '$.v'), json_extract(value, '$.t'), (SELECT rev FROM kvrev WHERE sid = ?1), " +
          "length(CAST(json_extract(value, '$.v') AS BLOB)) FROM json_each(?2) WHERE true " +
          'ON CONFLICT (sid, k) DO UPDATE SET v = excluded.v, t = excluded.t, rev = excluded.rev, sz = excluded.sz WHERE excluded.t >= kv.t').bind(sid, JSON.stringify(items))
      ]);
      await DB.batch([DB.prepare('UPDATE app SET pl = ?2 WHERE id = ?1').bind(x.id, items.length ? 1 : 2), bump(DB)]);
    }
  } catch (e) { console.log('plan', (e && e.message) || e); } // 다음 번에 다시 합니다
}
/* 새 신청 알림. 이름과 연락처는 메일에 쓰지 않고, 관리자 화면에서 보게 합니다 */
async function notice(env, typ, now) {
  const to = env.MAIL_URL === undefined ? MAIL_URL : String(env.MAIL_URL || '').trim();
  if (!to || to === 'off') return false;
  try {
    const sec = new Date(now + KST).toISOString().slice(0, 19).replace('T', ' '), at = sec.slice(0, 16), what = typ === 'neu' ? '처음 신청' : '재등록';
    const n = await env.DB.prepare('INSERT INTO lim (k, n, until) VALUES (?1, 1, ?2) ON CONFLICT (k) DO UPDATE SET n = n + 1 RETURNING n').bind('m:' + at.slice(0, 10), now + DAY).first('n');
    if (n > MAIL_DAY) return false;
    const open = await env.DB.prepare("SELECT COUNT(*) AS n FROM app WHERE st = 'new'").first('n');
    const body = ['홈페이지에서 새 수강 신청이 들어왔습니다.', '', '종류: ' + what, '신청 시각: ' + at + ' (한국 시간)', '아직 처리하지 않은 신청: ' + open + '건', '',
      '신청 내용은 학습 포탈 관리자 화면의 「수강 신청」에서 볼 수 있습니다.', PORTAL_PAGE].join('\n');
    const r = await fetch(to, {
      method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, signal: AbortSignal.timeout(15000),
      body: JSON.stringify({ v: 1, kind: 'modelltest', app: 'lehrwerk', appName: '홈페이지 수강 신청', exam: '홈페이지 수강 신청', mt: '알림', module: '새 신청', name: what, finished: sec, used: '-', byTime: false, body, speaking: null, count: '1', page: PORTAL_PAGE })
    });
    const j = await r.json().catch(() => null), ok = !!(j && j.ok);
    if (!ok) console.log('mail', r.status, (j && j.message) || '답을 읽지 못함');
    return ok;
  } catch (e) { console.log('mail', (e && e.message) || e); return false; }
}

/* ---------- 관리자 확인 ---------- */
async function signKey(env) {
  if (hmacKey) return hmacKey;
  await env.DB.prepare("INSERT OR IGNORE INTO sys (k, v) VALUES ('secret', ?1)").bind(b64u(rand(32))).run();
  const raw = await env.DB.prepare("SELECT v FROM sys WHERE k = 'secret'").first('v');
  hmacKey = await crypto.subtle.importKey('raw', enc.encode(raw), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
  return hmacKey;
}
async function tokenSid(tok, env) {
  const m = /^a1\.([0-9a-f]{20})\.([0-9a-z]{1,12})\.([A-Za-z0-9_-]{43})$/.exec(String(tok || ''));
  if (!m || !(parseInt(m[2], 36) > Date.now())) return null;
  try { return (await crypto.subtle.verify('HMAC', await signKey(env), unb64u(m[3]), enc.encode('a1.' + m[1] + '.' + m[2]))) ? m[1] : null; }
  catch (e) { return null; }
}
/* 학습 포탈 파일: salt(16) + iv(12) + 암호문(AES-256-GCM, 추가 데이터 = sid). k로 열리고 role이 admin이어야 토큰을 줍니다. k는 저장하지 않습니다 */
async function token(b, env) {
  const sid = String(b.sid || ''), k = String(b.k || '');
  if (!/^[0-9a-f]{20}$/.test(sid) || !/^[A-Za-z0-9+/]{43}=$/.test(k)) throw fail(400, 'input');
  let r;
  try { r = await fetch((env.PORTAL_DATA || PORTAL_DATA) + sid + '.bin?v=' + Date.now().toString(36)); } catch (e) { throw fail(502, 'portal'); }
  if (r.status === 404) throw fail(404, 'nofile');
  if (!r.ok) throw fail(502, 'portal');
  const u = new Uint8Array(await r.arrayBuffer());
  let d = null;
  try {
    const key = await crypto.subtle.importKey('raw', unb64(k), { name: 'AES-GCM' }, false, ['decrypt']);
    d = JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: u.slice(16, 28), additionalData: enc.encode(sid) }, key, u.slice(28))));
  } catch (e) { throw fail(401, 'key'); }
  if (!d || d.role !== 'admin') throw fail(403, 'role');
  await env.DB.prepare("INSERT INTO sys (k, v) VALUES ('admin', ?1) ON CONFLICT (k) DO UPDATE SET v = excluded.v WHERE sys.v <> excluded.v").bind(sid).run(); // 가능 시간을 이 관리자의 시간표 집계에 올립니다
  const exp = Date.now() + TOKEN_TTL, p = 'a1.' + sid + '.' + exp.toString(36);
  return { ok: true, tok: p + '.' + b64u(new Uint8Array(await crypto.subtle.sign('HMAC', await signKey(env), enc.encode(p)))), exp };
}

/* ---------- 관리자 화면 ---------- */
const COLS = 'id, typ, at, mon, src, ref, name, d, st, memo, anon, up, pl';
/* 줄의 d(적은 내용)는 저장한 JSON 글 그대로 돌려주고 화면이 풉니다(서버의 계산 시간을 줄임) */
function dOf(x) { try { return JSON.parse(x.d) || {}; } catch (e) { return {}; } }
function idsOf(v, max) {
  const l = Array.isArray(v) ? [...new Set(v.map(String))].filter(x => /^[0-9a-f]{16}$/.test(x)) : [];
  if (!l.length) throw fail(400, 'input', 'ids');
  if (l.length > max) throw fail(413, 'many');
  return l;
}
async function count(b, env) {
  const n = await env.DB.prepare("SELECT COUNT(*) AS n FROM app WHERE st = 'new'").first('n');
  return { ok: true, rev: await revOf(env.DB), n: Number(n) || 0 };
}
async function list(b, env) {
  const DB = env.DB, rev = await revOf(DB), off = Math.max(0, Math.floor(Number(b.off) || 0));
  if (!off && b.rev !== undefined && Number(b.rev) === rev) return { ok: true, rev, same: 1 };
  const r = (await DB.prepare('SELECT ' + COLS + ' FROM app ORDER BY at, id LIMIT ?1 OFFSET ?2').bind(PAGE + 1, off).all()).results || [];
  return { ok: true, rev, rows: r.slice(0, PAGE), more: r.length > PAGE ? 1 : 0 };
}
async function rowsBy(DB, ids) {
  return ((await DB.prepare('SELECT ' + COLS + ' FROM app WHERE id IN (SELECT value FROM json_each(?1))').bind(JSON.stringify(ids)).all()).results || []);
}
async function set(b, env) {
  const DB = env.DB, ids = idsOf(b.ids, 500), v = b.set && typeof b.set === 'object' ? b.set : {}, now = Date.now(), q = [], js = JSON.stringify(ids);
  if (v.st !== undefined) {
    if (!STS.includes(v.st)) throw fail(400, 'input', 'st');
    q.push(DB.prepare('UPDATE app SET st = ?2, up = ?3 WHERE id IN (SELECT value FROM json_each(?1))').bind(js, v.st, now));
  }
  if (v.memo !== undefined || v.mon !== undefined || v.name !== undefined || v.d !== undefined) {
    if (ids.length !== 1) throw fail(400, 'input', 'ids');
    const x = (await rowsBy(DB, ids))[0]; if (!x) throw fail(404, 'gone');
    const memo = v.memo === undefined ? x.memo : clean(v.memo, 3000, true);
    const mon = v.mon === undefined ? x.mon : String(v.mon); if (!isMon(mon)) throw fail(400, 'input', 'mon');
    const name = v.name === undefined ? x.name : clean(v.name, 40); if (!name && !x.anon) throw fail(400, 'input', 'name');
    const d = dOf(x);
    if (v.d !== undefined && !x.anon) {
      const p = fields(x.typ, v.d, false);
      for (const k of Object.keys(v.d || {})) if (SPEC[x.typ][k]) { if (p[k] === undefined) delete d[k]; else d[k] = p[k]; }
    }
    q.push(DB.prepare('UPDATE app SET memo = ?2, mon = ?3, name = ?4, d = ?5, up = ?6 WHERE id = ?1').bind(ids[0], memo, mon, name, JSON.stringify(d), now));
  }
  if (!q.length) throw fail(400, 'input', 'set');
  await DB.batch(q.concat(bump(DB)));
  return { ok: true, rev: await revOf(DB), rows: await rowsBy(DB, ids) };
}
async function add(b, env) {
  const DB = env.DB, now = Date.now(), L = Array.isArray(b.rows) ? b.rows : [];
  if (!L.length) throw fail(400, 'input', 'rows');
  if (L.length > 100) throw fail(413, 'many');
  const ids = [], data = L.map(x => {
    const typ = x && x.typ, name = clean(x && x.name, 40), at = Math.round(Number(x && x.at));
    if (typ !== 'neu' && typ !== 'wieder') throw fail(400, 'input', 'typ');
    if (!isMon(x.mon)) throw fail(400, 'input', 'mon');
    if (!(at > 1.4e12) || at > now + DAY) throw fail(400, 'input', 'at');
    if (!name && !x.anon) throw fail(400, 'input', 'name');
    const d = fields(typ, x.d, false);
    /* 가져온 응답 가운데 맞는 칸이 없는 질문과 답(q) */
    if (x.d && Array.isArray(x.d.q)) d.q = x.d.q.filter(p => Array.isArray(p)).slice(0, 60).map(p => [clean(p[0], 400), clean(p[1], 4000, true)]);
    if (x.anon && x.d) nums(d, [x.d.np, x.d.nx]); // 개인정보를 지운 신청을 지웠다가 되돌릴 때
    const id = /^[0-9a-f]{16}$/.test(String(x.id || '')) ? x.id : hex(rand(8));
    ids.push(id);
    return { id, typ, at, mon: x.mon, src: ['web', 'forms', 'hand'].includes(x.src) ? x.src : 'hand', ref: x.ref ? clean(x.ref, 200) : null, name, d: JSON.stringify(d), st: STS.includes(x.st) ? x.st : '', memo: clean(x.memo, 3000, true), anon: Math.round(Number(x.anon)) || 0, pl: x.src === 'web' ? 1 : 0 }; // 지웠다가 되돌린 신청은 시간표 집계에 다시 올리지 않습니다
  });
  /* D1 무료 요금제는 요청 하나에 쿼리를 50개까지 받으므로, 여러 줄을 JSON 하나로 넘겨 한 번에 넣습니다 */
  const F = ['id', 'typ', 'at', 'mon', 'src', 'ref', 'name', 'd', 'st', 'memo', 'anon', 'pl'];
  await DB.batch([
    DB.prepare('INSERT OR IGNORE INTO app (' + F.join(', ') + ', up) SELECT ' + F.map(k => "json_extract(value, '$." + k + "')").join(', ') + ', ?2 FROM json_each(?1)').bind(JSON.stringify(data), now),
    bump(DB)
  ]);
  const rows = await rowsBy(DB, ids);
  return { ok: true, rev: await revOf(DB), rows, skip: ids.length - rows.length };
}
async function del(b, env) {
  const DB = env.DB, ids = idsOf(b.ids, 500);
  await DB.batch([DB.prepare('DELETE FROM app WHERE id IN (SELECT value FROM json_each(?1))').bind(JSON.stringify(ids)), bump(DB)]);
  return { ok: true, rev: await revOf(DB), ids };
}
async function anon(b, env) {
  const DB = env.DB, ids = idsOf(b.ids, 300), now = Date.now(), rows = await rowsBy(DB, ids), keep = {}, num = b.num && typeof b.num === 'object' ? b.num : {};
  rows.forEach(x => { const d = {}, o = dOf(x); KEEP.forEach(k => { if (o[k] !== undefined) d[k] = o[k]; }); keep[x.id] = JSON.stringify(nums(d, num[x.id])); });
  if (rows.length) await DB.batch([
    DB.prepare("UPDATE app SET name = '', memo = '', d = (SELECT value FROM json_each(?1) WHERE key = app.id), anon = ?2, up = ?2 WHERE id IN (SELECT key FROM json_each(?1))").bind(JSON.stringify(keep), now),
    bump(DB)
  ]);
  return { ok: true, rev: await revOf(DB), rows: await rowsBy(DB, ids) };
}

const ROUTES = { '/apply': apply, '/admin/token': token, '/admin/count': count, '/admin/list': list, '/admin/set': set, '/admin/add': add, '/admin/del': del, '/admin/anon': anon };
