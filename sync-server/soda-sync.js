/* SODA 학습 기록 자동 저장 서버 (Cloudflare Worker, 이름: soda-sync)

   학습 포탈(SODA-LERNPORTAL)에 로그인한 학생이 학습 앱(지금은 VOKALAB)에서 공부한 기록을 저장하고,
   같은 학생이 다른 기기에서 로그인해 앱을 열면 그 기록을 내려 줍니다.

   Cloudflare 설정
   - D1 데이터베이스 하나를 이 Worker에 바인딩합니다. 변수 이름은 DB입니다. 표는 첫 요청 때 자동으로 만듭니다.
   - 그 밖의 설정은 필요 없습니다. 토큰 서명 키는 첫 요청 때 무작위로 만들어 D1(sys 표)에 보관합니다.
     비밀 변수 SYNC_SECRET을 넣으면 그 값을 대신 씁니다(바꾸면 발급한 토큰이 모두 무효가 되고, 앱이 새 토큰을 받습니다).

   요청 (본문은 JSON. 2KB가 넘으면 앱이 gzip으로 압축해 보냅니다)
   - GET  /        상태 확인 {ok, db, kv}
   - POST /token   {sid, k}  학습 포탈 학생 파일(data/{sid}.bin)이 포탈 로그인 키 k로 열리는지 확인하고 저장 토큰을 줍니다.
   - POST /sync    {tok, app, rev, ch:[[키, 값 또는 null, 바꾼 시각]], cur}
                   바뀐 기록을 저장하고, 앱이 마지막으로 받은 번호(rev) 뒤에 다른 기기가 바꾼 기록을 돌려줍니다.
                   값이 null이면 지운 기록입니다. 다른 기기가 먼저 바꾼 기록은 덮어쓰지 않고 돌려주어 앱이 합치게 합니다.
                   (VOKALAB이 씁니다. 기록을 합치는 규칙은 앱에 있습니다)
   - POST /kv      {tok, now, since, cur?, items?:[{k, v, t}]}  → {ok, now, rev, items:[{k, v, t, r}], more, next?, rej?, skip?}
                   그 밖의 모든 학습 앱이 쓰는 학습 저장(SODA-LERNPORTAL/sync.js). 앱이 localStorage에 둔 값을 키마다 그대로 저장합니다.
                   같은 키는 나중에 고친 쪽(t, 기기 시계와 서버 시계의 차이(now)를 맞춘 시각)이 남고, 받아들이지 않은 값은 서버 값을 rej로 돌려줍니다.
                   표 kv(값)와 kvrev(학생별 번호)를 씁니다. VOKALAB의 rec·head와는 따로입니다.
   - POST /woche   {sid, k, von, at:{학생 파일 id:[kv 번호, VOKALAB 번호]}} → {ok, now, tok, rows:[[학생 파일 id, 0 | 1, 키, 값, 번호], …], more, cur, rev, alt}
                   more가 참이면 sid · k 대신 {tok, cur}를 넣어 이어 받습니다.
                   관리자 화면의 학생 목록이 학생마다 「최근 7일 학습」 게이지를 그릴 때 씁니다. 읽기만 합니다(아래 「관리자 화면의 학생 목록」).
                   sid의 파일이 k로 열리고 그 파일이 관리자 파일(role이 admin)일 때만 답합니다. 학생의 저장 토큰으로는 쓸 수 없습니다.

   학생 확인 방법은 말하기 서버와 같습니다. 포탈 로그인 키로 그 학생의 암호화 파일이 실제로 열려야 토큰을 줍니다.
   키는 저장하지 않습니다. 토큰에는 학생 파일 id만 들어 있고 13시간 동안 씁니다.
   저장하는 것: 학생 파일 id, 앱 이름, 기록 키와 내용(앱이 브라우저에 저장하던 값 그대로), 시각. 이름과 비밀번호는 저장하지 않습니다. */

const PORTAL_DATA = 'https://sophiadeutschakademie.github.io/SODA-LERNPORTAL/data/';
const ORIGINS = ['https://sophiadeutschakademie.github.io'];
const APPS = ['vokalab'];
const TOKEN_TTL = 13 * 3600 * 1000;
const MAX_IN = 4 * 1024 * 1024;       // 받는 본문 최대 크기(압축을 푼 뒤)
const MAX_VAL = 1900000;              // 기록 하나의 최대 길이(D1 한 행 2MB 제한)
const MAX_CH = 36;                    // 한 번에 받는 기록 수(D1 무료 요금제의 요청당 쿼리 50개 제한 안쪽)
const PAGE_ROWS = 60, PAGE_CHARS = 500000; // 한 번에 돌려주는 양. 넘으면 more=1과 cur를 주어 이어 받게 함

const enc = new TextEncoder(), dec = new TextDecoder();
let schemaReady = null, hmacKey = null;

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') || '';
    const allowed = allowOrigin(origin, env);
    const cors = allowed ? { 'Access-Control-Allow-Origin': origin, 'Vary': 'Origin' } : {};
    if (request.method === 'OPTIONS') {
      return new Response(null, {
        status: allowed ? 204 : 403,
        headers: { ...cors, 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400' }
      });
    }
    const path = new URL(request.url).pathname.replace(/\/+$/, '') || '/';
    try {
      if (request.method === 'GET' && (path === '/' || path === '/health')) return json(await health(env), 200, cors);
      if (request.method !== 'POST') return json({ error: 'method' }, 405, cors);
      if (origin && !allowed) return json({ error: 'origin' }, 403, cors);
      if (!env.DB) return json({ error: 'nodb', message: 'D1 바인딩(DB)이 없습니다.' }, 500, cors);
      if (path !== '/token' && path !== '/sync' && path !== '/kv' && path !== '/woche') return json({ error: 'notfound' }, 404, cors);
      const body = await readBody(request);
      if (path === '/kv') return await kv(body, env, cors);
      if (path === '/woche') return await woche(body, env, cors);
      return path === '/token' ? await token(body, env, cors) : await sync(body, env, cors);
    } catch (e) {
      const status = (e && e.status) || 500;
      return json({ error: (e && e.code) || 'server', message: status === 500 ? '서버에서 처리하지 못했습니다.' : '' }, status, cors);
    }
  }
};

function allowOrigin(origin, env) {
  if (!origin) return false;
  if (ORIGINS.indexOf(origin) >= 0) return true;
  const extra = String((env && env.EXTRA_ORIGINS) || '').split(',').map(s => s.trim()).filter(Boolean); // 시험용. 보통은 비워 둡니다
  return extra.indexOf(origin) >= 0;
}
function json(o, status, cors) {
  return new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...cors } });
}
function fail(status, code) { const e = new Error(code); e.status = status; e.code = code; return e; }

/* 본문 읽기: gzip(1f 8b로 시작)이면 풀어서 읽습니다. 풀린 크기도 MAX_IN까지만 받습니다 */
async function readBody(request) {
  const raw = new Uint8Array(await request.arrayBuffer());
  if (raw.length > MAX_IN) throw fail(413, 'large');
  let bytes = raw;
  if (raw.length > 2 && raw[0] === 0x1f && raw[1] === 0x8b) {
    const reader = new Response(raw).body.pipeThrough(new DecompressionStream('gzip')).getReader();
    const parts = []; let n = 0;
    for (;;) {
      let r;
      try { r = await reader.read(); } catch (e) { throw fail(400, 'gzip'); }
      if (r.done) break;
      n += r.value.length;
      if (n > MAX_IN) { try { reader.cancel(); } catch (e) {} throw fail(413, 'large'); }
      parts.push(r.value);
    }
    bytes = new Uint8Array(n); let o = 0;
    for (const p of parts) { bytes.set(p, o); o += p.length; }
  }
  try { return JSON.parse(dec.decode(bytes)) || {}; } catch (e) { throw fail(400, 'json'); }
}

async function health(env) {
  if (!env.DB) return { ok: false, service: 'soda-sync', db: 'missing' };
  try { await schema(env); return { ok: true, service: 'soda-sync', db: 'ok', kv: true, woche: true }; } // kv: 학습 저장(/kv)이, woche: 관리자 화면의 학생 목록(/woche)이 있는 코드
  catch (e) { return { ok: false, service: 'soda-sync', db: 'error' }; }
}

function schema(env) {
  if (!schemaReady) {
    const DB = env.DB;
    schemaReady = DB.batch([
      DB.prepare('CREATE TABLE IF NOT EXISTS sys (k TEXT PRIMARY KEY, v TEXT NOT NULL)'),
      DB.prepare('CREATE TABLE IF NOT EXISTS head (sid TEXT NOT NULL, app TEXT NOT NULL, rev INTEGER NOT NULL, up INTEGER NOT NULL, PRIMARY KEY (sid, app))'),
      DB.prepare('CREATE TABLE IF NOT EXISTS rec (sid TEXT NOT NULL, app TEXT NOT NULL, k TEXT NOT NULL, v TEXT, t INTEGER NOT NULL, r INTEGER NOT NULL, up INTEGER NOT NULL, PRIMARY KEY (sid, app, k))'),
      DB.prepare('CREATE INDEX IF NOT EXISTS rec_r ON rec (sid, app, r, k)'),
      DB.prepare('CREATE TABLE IF NOT EXISTS kvrev (sid TEXT PRIMARY KEY, rev INTEGER NOT NULL DEFAULT 0, up INTEGER)'),
      DB.prepare('CREATE TABLE IF NOT EXISTS kv (sid TEXT NOT NULL, k TEXT NOT NULL, v TEXT, t INTEGER NOT NULL, rev INTEGER NOT NULL, sz INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (sid, k))'),
      DB.prepare('CREATE INDEX IF NOT EXISTS kv_rev ON kv (sid, rev, k)')
    ]).catch(e => { schemaReady = null; throw e; });
  }
  return schemaReady;
}

/* ---------- 토큰 ---------- */
function b64u(u8) { let s = ''; for (let i = 0; i < u8.length; i++) s += String.fromCharCode(u8[i]); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
function b64uDec(t) { const s = atob(t.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((t.length + 3) % 4)); const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; }
function b64Dec(t) { const s = atob(t); const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; }

async function signKey(env) {
  if (hmacKey) return hmacKey;
  let raw = env.SYNC_SECRET ? String(env.SYNC_SECRET) : '';
  if (!raw) {
    await schema(env);
    await env.DB.prepare("INSERT OR IGNORE INTO sys (k, v) VALUES ('secret', ?1)").bind(b64u(crypto.getRandomValues(new Uint8Array(32)))).run();
    raw = await env.DB.prepare("SELECT v FROM sys WHERE k = 'secret'").first('v');
    if (!raw) throw fail(500, 'secret');
  }
  hmacKey = await crypto.subtle.importKey('raw', enc.encode(raw), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
  return hmacKey;
}
/* 토큰의 종류(kind): 'v1' 학생의 저장 토큰, 'a1' 관리자 토큰(/woche에서만 씀). 종류도 함께 서명하므로 서로 바꿔 쓸 수 없습니다 */
async function makeToken(sid, env, kind = 'v1', ttl = TOKEN_TTL) {
  const exp = Date.now() + ttl, p = kind + '.' + sid + '.' + exp.toString(36);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', await signKey(env), enc.encode(p)));
  return { tok: p + '.' + b64u(sig), exp };
}
async function tokenSid(tok, env, kind = 'v1') {
  const m = /^(v1|a1)\.([0-9a-f]{20})\.([0-9a-z]{1,12})\.([A-Za-z0-9_-]{43})$/.exec(String(tok || ''));
  if (!m || m[1] !== kind || !(parseInt(m[3], 36) > Date.now())) return null;
  let ok = false;
  try { ok = await crypto.subtle.verify('HMAC', await signKey(env), b64uDec(m[4]), enc.encode(m[1] + '.' + m[2] + '.' + m[3])); } catch (e) { ok = false; }
  return ok ? m[2] : null;
}

/* 학습 포탈 학생 파일이 이 키로 열리는지 확인합니다. 'ok' | 'key'(맞지 않음) | 'nofile' | 'fetch'. admin이 참이면 관리자 파일일 때만 'ok'이고, 아니면 'noadmin' */
async function portalOpens(sid, k, env, admin) {
  let res;
  try { res = await fetch((env.PORTAL_DATA || PORTAL_DATA) + sid + '.bin?v=' + Date.now().toString(36)); }
  catch (e) { return 'fetch'; }
  if (res.status === 404) return 'nofile';
  if (!res.ok) return 'fetch';
  const b = new Uint8Array(await res.arrayBuffer());
  if (b.length < 29) return 'key';
  try {
    const key = await crypto.subtle.importKey('raw', b64Dec(k), { name: 'AES-GCM' }, false, ['decrypt']);
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(16, 28), additionalData: enc.encode(sid) }, key, b.slice(28));
    if (admin && (JSON.parse(dec.decode(pt)) || {}).role !== 'admin') return 'noadmin';
    return 'ok';
  } catch (e) { return 'key'; }
}

async function token(b, env, cors) {
  const sid = String((b && b.sid) || ''), k = String((b && b.k) || '');
  if (!/^[0-9a-f]{20}$/.test(sid) || !/^[A-Za-z0-9+/]{43}=$/.test(k)) return json({ error: 'input' }, 400, cors);
  const r = await portalOpens(sid, k, env);
  if (r === 'nofile') return json({ error: 'nofile' }, 404, cors);
  if (r === 'key') return json({ error: 'key' }, 401, cors);
  if (r !== 'ok') return json({ error: 'portal' }, 502, cors);
  return json(await makeToken(sid, env), 200, cors);
}

/* ---------- 기록 저장·불러오기 ---------- */
async function sync(b, env, cors) {
  const sid = await tokenSid(b.tok, env);
  if (!sid) return json({ error: 'token' }, 401, cors);
  const app = String(b.app || '');
  if (APPS.indexOf(app) < 0) return json({ error: 'app' }, 400, cors);
  let base = Number(b.rev);
  if (!Number.isSafeInteger(base) || base < 0) base = 0;
  const ch = Array.isArray(b.ch) ? b.ch : [];
  if (ch.length > MAX_CH) return json({ error: 'many' }, 413, cors);
  const now = Date.now(), seen = {}, list = [];
  for (let i = ch.length - 1; i >= 0; i--) { // 같은 키가 두 번 오면 뒤의 것
    const c = ch[i];
    if (!Array.isArray(c) || typeof c[0] !== 'string' || !c[0] || c[0].length > 200) return json({ error: 'input' }, 400, cors);
    if (c[1] !== null && typeof c[1] !== 'string') return json({ error: 'input' }, 400, cors);
    if (c[1] && c[1].length > MAX_VAL) return json({ error: 'large', k: c[0] }, 413, cors);
    if (seen[c[0]]) continue;
    seen[c[0]] = 1;
    let t = Number(c[2]);
    if (!Number.isFinite(t) || t < 0) t = now;
    list.push([c[0], c[1], Math.round(Math.min(t, now + 86400000))]);
  }
  await schema(env);
  const DB = env.DB;
  let rev = (await DB.prepare('SELECT rev FROM head WHERE sid = ?1 AND app = ?2').bind(sid, app).first('rev')) || 0;
  if (base > rev) return json({ reset: 1, rev, rows: [], acc: [], more: 0 }, 200, cors); // 서버 기록이 앱이 아는 것보다 뒤처짐(데이터베이스를 새로 만든 경우). 앱이 처음부터 다시 맞춥니다
  const acc = [];
  if (list.length) {
    const st = [DB.prepare('INSERT INTO head (sid, app, rev, up) VALUES (?1, ?2, 1, ?3) ON CONFLICT (sid, app) DO UPDATE SET rev = head.rev + 1, up = excluded.up').bind(sid, app, now)];
    for (const [k, v, t] of list) {
      st.push(DB.prepare('INSERT INTO rec (sid, app, k, v, t, r, up) VALUES (?1, ?2, ?3, ?4, ?5, (SELECT rev FROM head WHERE sid = ?1 AND app = ?2), ?6) ' +
        'ON CONFLICT (sid, app, k) DO UPDATE SET v = excluded.v, t = excluded.t, r = excluded.r, up = excluded.up WHERE rec.r <= ?7 RETURNING k').bind(sid, app, k, v, t, now, base));
    }
    st.push(DB.prepare('SELECT rev FROM head WHERE sid = ?1 AND app = ?2').bind(sid, app));
    const out = await DB.batch(st);
    for (let i = 1; i <= list.length; i++) { const rs = (out[i] && out[i].results) || []; if (rs.length) acc.push(rs[0].k); }
    rev = out[out.length - 1].results[0].rev;
  }
  // rev 뒤에 바뀐 기록(방금 저장한 것과 '~'로 시작하는 보관용 기록은 빼고). (r, k) 순서로 나누어 돌려줍니다
  let cr = base + 1, ck = '';
  if (Array.isArray(b.cur) && Number.isSafeInteger(Number(b.cur[0])) && typeof b.cur[1] === 'string') { cr = Number(b.cur[0]); ck = b.cur[1]; }
  const q = await DB.prepare("SELECT k, v, t, r FROM rec WHERE sid = ?1 AND app = ?2 AND (r > ?3 OR (r = ?3 AND k > ?4)) AND substr(k, 1, 1) <> '~' ORDER BY r, k LIMIT ?5")
    .bind(sid, app, cr, ck, PAGE_ROWS + 1).all();
  const found = q.results || [], rows = [], mine = {};
  acc.forEach(k => { mine[k] = 1; });
  let chars = 0, more = 0, cur = null;
  for (let i = 0; i < found.length; i++) {
    const x = found[i], len = x.v ? x.v.length : 0;
    if (i >= PAGE_ROWS || (rows.length && chars + len > PAGE_CHARS)) { more = 1; break; }
    cur = [x.r, x.k];
    if (mine[x.k] && x.r === rev) continue;
    rows.push([x.k, x.v, x.t, x.r]);
    chars += len;
  }
  return json({ rev, rows, acc, more, cur }, 200, cors);
}

/* ---------- 학습 저장: 모든 학습 앱의 localStorage 값 (/kv, SODA-LERNPORTAL/sync.js) ----------
   - 학생 확인은 /sync와 같은 저장 토큰입니다.
   - 값 하나(localStorage 키 하나)가 한 줄입니다. 저장할 때마다 학생별 번호(kvrev.rev)가 1씩 오르고,
     기기는 자기가 받은 마지막 번호(since) 뒤의 줄만 받아 갑니다. 한 번호의 줄을 다 주지 못하고 끊기면 cur(키)부터 이어 줍니다.
   - 같은 키를 두 기기가 고치면 나중에 고친 쪽이 남습니다. 기기 시계가 틀려도 요청의 now로 서버 시계에 맞춰 비교합니다.
   - 쿼리는 요청마다 6개 이하입니다(D1 무료 요금제 제한 50개). */
const KV_MAX_ITEMS = 200, KV_MAX_KEY = 400, KV_MAX_VAL = 1000000; // 값 하나의 최대 크기(UTF-8 바이트). 더 크면 저장하지 않고 skip으로 알림
const KV_PAGE_ROWS = 60, KV_PAGE_CHARS = 400000;

function utf8len(s) {
  let n = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c < 0x80) n += 1; else if (c < 0x800) n += 2; else if (c >= 0xd800 && c <= 0xdbff) { n += 4; i++; } else n += 3;
  }
  return n;
}

async function kv(b, env, cors) {
  const sid = await tokenSid(b.tok, env);
  if (!sid) return json({ error: 'token' }, 401, cors);
  await schema(env);
  const DB = env.DB, now = Date.now();
  const off = Number.isFinite(b.now) ? now - b.now : 0;
  const items = [], skip = [];
  if (Array.isArray(b.items)) {
    if (b.items.length > KV_MAX_ITEMS) return json({ error: 'many' }, 413, cors);
    const seen = new Set();
    for (let i = b.items.length - 1; i >= 0; i--) { // 같은 키가 두 번 오면 뒤의 것
      const it = b.items[i];
      if (!it || typeof it.k !== 'string' || !it.k || it.k.length > KV_MAX_KEY || seen.has(it.k)) continue;
      if (it.v !== null && it.v !== undefined && typeof it.v !== 'string') continue;
      const v = typeof it.v === 'string' ? it.v : null;
      if (v !== null && v.length > KV_MAX_VAL / 3 && utf8len(v) > KV_MAX_VAL) { skip.push(it.k); continue; }
      let t = Number(it.t);
      t = Number.isFinite(t) && t > 1 ? Math.round(t + off) : 1;
      if (t > now) t = now;
      if (t < 1) t = 1;
      seen.add(it.k);
      items.push({ k: it.k, v, t });
    }
  }
  const since = Math.max(0, Math.floor(Number(b.since) || 0));
  const cur = typeof b.cur === 'string' ? b.cur : '';
  const keys = JSON.stringify(items.map(x => x.k));
  const S = [];
  if (items.length) {
    S.push(DB.prepare('INSERT INTO kvrev (sid, rev, up) VALUES (?1, 1, ?2) ON CONFLICT (sid) DO UPDATE SET rev = kvrev.rev + 1, up = excluded.up').bind(sid, now));
    S.push(DB.prepare(
      "INSERT INTO kv (sid, k, v, t, rev, sz) " +
      "SELECT ?1, json_extract(value, '$.k'), json_extract(value, '$.v'), json_extract(value, '$.t'), (SELECT rev FROM kvrev WHERE sid = ?1), " +
      "COALESCE(length(CAST(json_extract(value, '$.v') AS BLOB)), 0) FROM json_each(?2) WHERE true " +
      "ON CONFLICT (sid, k) DO UPDATE SET v = excluded.v, t = excluded.t, rev = excluded.rev, sz = excluded.sz WHERE excluded.t >= kv.t"
    ).bind(sid, JSON.stringify(items)));
  }
  S.push(DB.prepare('SELECT COALESCE((SELECT rev FROM kvrev WHERE sid = ?1), 0) AS rev').bind(sid));
  /* 이 요청이 방금 쓴 줄은 빼고 받은 번호 뒤의 줄 */
  S.push(DB.prepare(
    "SELECT k, v, t, rev FROM kv WHERE sid = ?1 AND (rev > ?2 OR (rev = ?2 AND ?3 <> '' AND k > ?3)) " +
    "AND NOT (rev = COALESCE((SELECT rev FROM kvrev WHERE sid = ?1), 0) AND k IN (SELECT value FROM json_each(?4))) " +
    "ORDER BY rev, k LIMIT ?5"
  ).bind(sid, since, cur, keys, KV_PAGE_ROWS + 1));
  /* 서버에 더 나중에 고친 값이 있어 받아들이지 않은 값: 서버의 값을 돌려줍니다 */
  if (items.length) {
    S.push(DB.prepare(
      "SELECT k, v, t, rev FROM kv WHERE sid = ?1 AND k IN (SELECT value FROM json_each(?2)) AND rev <> (SELECT rev FROM kvrev WHERE sid = ?1)"
    ).bind(sid, keys));
  }
  const R = await DB.batch(S);
  const at = items.length ? 2 : 0;
  const rev = R[at].results[0].rev;
  let rows = R[at + 1].results || [], more = false, chars = 0;
  if (rows.length > KV_PAGE_ROWS) { rows = rows.slice(0, KV_PAGE_ROWS); more = true; }
  for (let i = 0; i < rows.length; i++) {
    chars += (rows[i].v ? rows[i].v.length : 0) + rows[i].k.length + 40;
    if (chars > KV_PAGE_CHARS && i > 0) { rows = rows.slice(0, i); more = true; break; }
  }
  const out = { ok: true, now, rev, more, items: rows.map(r => ({ k: r.k, v: r.v, t: r.t, r: r.rev })) };
  if (more) { const last = rows[rows.length - 1]; out.next = { since: last.rev, cur: last.k }; }
  if (items.length) {
    const rej = (R[R.length - 1].results || []).map(r => ({ k: r.k, v: r.v, t: r.t, r: r.rev }));
    if (rej.length) out.rej = rej;
  }
  if (skip.length) out.skip = skip;
  return json(out, 200, cors);
}

/* ---------- 관리자 화면의 학생 목록: 최근 7일 학습(/woche, SODA-LERNPORTAL/admin.js의 loadWeek) ----------
   - 학생이 로그인하면 첫 화면에서 보는 게이지를 관리자 화면도 같은 값으로 그릴 수 있게, 공부한 때가 들어 있는 기록만 그대로 돌려줍니다. 셈은 화면이 합니다(index.html의 wgScan · wgCalc).
     0 kv   soda-act · soda-kurs-act(날짜별 학습 시각), 챕터 과제의 …_log, GRAMMATIK 과제 uebung-lektion-…, 모의고사 결과, soda-zone(한국이 아닌 곳에서 쓰는 기기의 시간대)
     1 rec  VOKALAB의 주차별 학습 기록(…-wN-log)
   - at에 적힌 학생마다 적힌 번호 뒤에 바뀐 것만, 그리고 von(보통 9일 전) 뒤에 고친 것만 줍니다(soda-zone은 언제 고쳤든 줌). 지운 기록은 값이 null입니다(번호를 0으로 보낸 학생은 빼고).
   - 첫 답에만 rev(학생마다 지금 번호. 다 받은 뒤 다음 요청의 at으로 씀)와 alt(von 전에 고친 기록이 있는 학생. 처음 쓰는 학생인지 가릴 때 씀)가 있습니다.
   - 줄 것의 목록(키와 길이)을 먼저 고르고 이번 답에 담을 것의 값만 읽으므로, 나누어 받아도 값을 거듭 읽지 않습니다. 쿼리는 요청마다 6개 이하입니다. */
const WOCHE_TTL = 20 * 60000, WOCHE_SIDS = 400;
const WOCHE_KV = "(kv.k GLOB 'soda-act:[0-9]*' OR kv.k GLOB 'soda-kurs-act:[0-9]*' OR kv.k GLOB '*_log' OR kv.k GLOB 'uebung-lektion-*' OR kv.k GLOB 'sodaGZ*.result' OR kv.k GLOB 'sodaTelc*.result')";
const WOCHE_REC = "rec.app = 'vokalab' AND rec.k GLOB 'voka-*-w[0-9]*-log'";
async function woche(b, env, cors) {
  let tok = '';
  if (b.tok) {
    if (!(await tokenSid(b.tok, env, 'a1'))) return json({ error: 'token' }, 401, cors);
    tok = b.tok;
  } else {
    const sid = String(b.sid || ''), k = String(b.k || '');
    if (!/^[0-9a-f]{20}$/.test(sid) || !/^[A-Za-z0-9+/]{43}=$/.test(k)) return json({ error: 'input' }, 400, cors);
    const r = await portalOpens(sid, k, env, true);
    if (r === 'noadmin') return json({ error: 'admin' }, 403, cors);
    if (r === 'nofile') return json({ error: 'nofile' }, 404, cors);
    if (r === 'key') return json({ error: 'key' }, 401, cors);
    if (r !== 'ok') return json({ error: 'portal' }, 502, cors);
    tok = (await makeToken(sid, env, 'a1', WOCHE_TTL)).tok;
  }
  const now = Date.now(), von = Math.round(Number(b.von)), at = {}, src = b.at && typeof b.at === 'object' ? b.at : {}, sids = Object.keys(src);
  if (!Number.isSafeInteger(von) || !sids.length || sids.length > WOCHE_SIDS) return json({ error: 'input' }, 400, cors);
  for (const s of sids) {
    if (!/^[0-9a-f]{20}$/.test(s) || !Array.isArray(src[s])) return json({ error: 'input' }, 400, cors);
    at[s] = [0, 1].map(i => { const n = Number(src[s][i]); return Number.isSafeInteger(n) && n > 0 ? n : 0; });
  }
  const cur = Array.isArray(b.cur) && b.cur.length === 4 ? [Number(b.cur[0]) || 0, String(b.cur[1]), Number(b.cur[2]) || 0, String(b.cur[3])] : null;
  await schema(env);
  const DB = env.DB, J = JSON.stringify(at);
  /* 이어 받을 때는 벌써 다 준 학생을 다시 찾지 않습니다. 줄의 순서는 (0 kv · 1 rec), 학생 파일 id, 번호, 키입니다 */
  const rest = w => !cur || w > cur[0] ? J : w < cur[0] ? '{}' : JSON.stringify(Object.fromEntries(Object.entries(at).filter(([s]) => s >= cur[1])));
  /* rec은 서버가 받은 때(up)로 고릅니다. VOKALAB의 t는 기기 시계라, 시계가 틀린 기기의 기록이 빠질 수 있습니다 */
  const S = [
    DB.prepare("SELECT 0 AS w, kv.sid AS s, kv.k AS k, kv.rev AS r, kv.sz AS n FROM json_each(?1) AS j CROSS JOIN kv ON kv.sid = j.key AND kv.rev > json_extract(j.value, '$[0]') " +
      "WHERE (kv.k = 'soda-zone' OR (kv.t >= ?2 AND " + WOCHE_KV + ")) AND (kv.v IS NOT NULL OR json_extract(j.value, '$[0]') > 0) ORDER BY s, r, k").bind(rest(0), von),
    DB.prepare("SELECT 1 AS w, rec.sid AS s, rec.k AS k, rec.r AS r, length(rec.v) AS n FROM json_each(?1) AS j CROSS JOIN rec ON rec.sid = j.key AND rec.r > json_extract(j.value, '$[1]') " +
      "WHERE rec.up >= ?2 AND " + WOCHE_REC + " AND (rec.v IS NOT NULL OR json_extract(j.value, '$[1]') > 0) ORDER BY s, r, k").bind(rest(1), von)
  ];
  if (!cur) {
    S.push(DB.prepare("SELECT j.key AS s, COALESCE((SELECT rev FROM kvrev WHERE sid = j.key), 0) AS a, COALESCE((SELECT rev FROM head WHERE sid = j.key AND app = 'vokalab'), 0) AS b FROM json_each(?1) AS j").bind(J));
    S.push(DB.prepare('SELECT j.key AS s FROM json_each(?1) AS j WHERE EXISTS (SELECT 1 FROM kv WHERE kv.sid = j.key AND kv.v IS NOT NULL AND kv.t < ?2 AND ' + WOCHE_KV + ') ' +
      'OR EXISTS (SELECT 1 FROM rec WHERE rec.sid = j.key AND rec.v IS NOT NULL AND rec.up < ?2 AND ' + WOCHE_REC + ')').bind(J, von));
  }
  const R = await DB.batch(S);
  const after = x => !cur || x.w > cur[0] || (x.w === cur[0] && (x.s > cur[1] || (x.s === cur[1] && (x.r > cur[2] || (x.r === cur[2] && x.k > cur[3])))));
  const list = (R[0].results || []).concat(R[1].results || []).filter(after), part = [], rows = [];
  let chars = 0;
  for (const x of list) {
    if (part.length && (part.length >= PAGE_ROWS || chars + (x.n || 0) > PAGE_CHARS)) break;
    part.push(x); chars += x.n || 0;
  }
  if (part.length) {
    const want = w => JSON.stringify(part.filter(x => x.w === w).map(x => [x.s, x.k]));
    const V = await DB.batch([
      DB.prepare("SELECT 0 AS w, kv.sid AS s, kv.k AS k, kv.v AS v, kv.rev AS r FROM json_each(?1) AS j CROSS JOIN kv ON kv.sid = json_extract(j.value, '$[0]') AND kv.k = json_extract(j.value, '$[1]')").bind(want(0)),
      DB.prepare("SELECT 1 AS w, rec.sid AS s, rec.k AS k, rec.v AS v, rec.r AS r FROM json_each(?1) AS j CROSS JOIN rec ON rec.sid = json_extract(j.value, '$[0]') AND rec.app = 'vokalab' AND rec.k = json_extract(j.value, '$[1]')").bind(want(1))
    ]);
    for (const q of V) for (const x of q.results || []) rows.push([x.s, x.w, x.k, x.v, x.r]);
  }
  const out = { ok: true, now, tok, rows, more: part.length < list.length };
  if (out.more) { const l = part[part.length - 1]; out.cur = [l.w, l.s, l.r, l.k]; }
  if (!cur) {
    out.rev = {};
    for (const x of R[2].results || []) out.rev[x.s] = [x.a, x.b];
    out.alt = (R[3].results || []).map(x => x.s);
  }
  return json(out, 200, cors);
}
