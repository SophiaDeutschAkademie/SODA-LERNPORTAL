// 이름 투표 서버 · https://soda-umfrage.windschlaf.workers.dev
// 학습 포탈(../neues.js)의 눈치코치 이름 투표를 받습니다. 저장하는 곳은 D1 「soda-umfrage」입니다. 호출 로그는 켜지 않습니다.
//
//   GET  /          상태 {ok, offen}
//   POST /stand     {sid, k} → {ok, offen 투표를 받는 중인가, da 이미 투표했는가}
//   POST /stimme    {sid, k, w, t} w 고른 것(n1~n5, 기타는 x), t 기타에 적은 이름 → {ok}. 이미 투표했으면 409 da
//   POST /ergebnis  {sid, k} 관리자만 → {ok, n 투표한 사람 수, offen, w:{n1: 표 수, …}, t:[기타에 적은 이름]}. MIN명이 되기 전에는 n만
//
// 익명: 누가 투표했는지와 무엇을 골랐는지를 서로 잇지 않습니다.
//   - da   투표한 사람의 표시. 학생 파일 id를 서버의 비밀 값으로 바꾼 글자뿐입니다(한 사람이 한 번만 투표하게 하려는 것).
//   - zahl 이름마다 표 수. 한 표가 들어오면 수만 1 늘어납니다.
//   - txt  기타에 적은 이름. 무작위 번호로 섞여 있습니다.
//   어느 표에도 시각이 없고, 들어온 차례도 남지 않습니다(WITHOUT ROWID). 그래서 고른 것을 나중에 바꿔 줄 수 없습니다.
//   표가 적을 때 결과를 보면 누구의 표인지 짐작할 수 있으므로 MIN명이 될 때까지 결과를 주지 않습니다.
//
// 학생 확인: 포탈 로그인의 키 k로 학생 파일(data/{sid}.bin)이 열려야 합니다. 키는 저장하지 않습니다.
// 연결: DB = D1. BIS = 투표가 끝나는 때(예: 2027-01-17T23:59:59+09:00). 없으면 투표를 받지 않습니다.
const SITE = 'https://sophiadeutschakademie.github.io', DATA = SITE + '/SODA-LERNPORTAL/data/';
const WAHL = ['n1', 'n2', 'n3', 'n4', 'n5', 'x'], MAX_T = 20, MIN = 5;
const STATUS = { input: 400, login: 401, site: 403, da: 409, zu: 410, again: 503 };
const enc = new TextEncoder(), dec = new TextDecoder();
let bereit = null;

export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname.replace(/\/+$/, '') || '/', origin = request.headers.get('Origin') || '';
    const cors = origin && [SITE, ...String(env.SITES || '').split(' ')].includes(origin) ? { 'Access-Control-Allow-Origin': origin } : null;
    const answer = (o, status = 200) => Response.json(o, { status, headers: { 'Cache-Control': 'no-store', Vary: 'Origin', ...cors } });
    if (request.method === 'OPTIONS') return new Response(null, { status: cors ? 204 : 403, headers: cors ? { ...cors, Vary: 'Origin', 'Access-Control-Allow-Methods': 'GET, POST', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400' } : {} });
    if (request.method === 'GET' && path === '/') return answer({ ok: !!env.DB, service: 'soda-umfrage', offen: offen(env) });
    const fn = { '/stand': stand, '/stimme': stimme, '/ergebnis': ergebnis }[path];
    if (request.method !== 'POST' || !fn) return answer({ ok: false, why: 'input' }, 404);
    if (!cors) return answer({ ok: false, why: 'site' }, 403);
    try {
      let b;
      try { b = JSON.parse((await request.text()).slice(0, 2000)); } catch { throw halt('input'); }
      if (!b || typeof b !== 'object') throw halt('input');
      const d = await datei(b, env);
      await tabellen(env.DB);
      return answer({ ok: true, ...await fn(b, d, env) });
    } catch (e) {
      if (!e || !e.why) console.error(path, e && e.message);
      const why = (e && e.why) || 'again';
      return answer({ ok: false, why }, STATUS[why]);
    }
  }
};

function halt(why) { const e = new Error(why); e.why = why; return e; }
function offen(env) { return Date.now() < Date.parse(env.BIS || ''); }
const bytes = t => Uint8Array.from(atob(t), c => c.charCodeAt(0));

/** 학생 파일이 그 키로 열리면 내용을 돌려줍니다. 파일: salt 16 + iv 12 + 암호문 */
async function datei(b, env) {
  if (!/^[0-9a-f]{20}$/.test(String(b.sid || '')) || !/^[A-Za-z0-9+/]{43}=$/.test(String(b.k || ''))) throw halt('login');
  const r = await fetch((env.PORTAL_DATA || DATA) + b.sid + '.bin');
  if (r.status === 404) throw halt('login');
  if (!r.ok) throw halt('again');
  const u = new Uint8Array(await r.arrayBuffer());
  const key = await crypto.subtle.importKey('raw', bytes(b.k), 'AES-GCM', false, ['decrypt']);
  let t;
  try { t = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: u.subarray(16, 28), additionalData: enc.encode(b.sid) }, key, u.subarray(28)); } catch { throw halt('login'); }
  return JSON.parse(dec.decode(t));
}

function tabellen(DB) {
  return bereit || (bereit = DB.batch([
    'CREATE TABLE IF NOT EXISTS sys (k TEXT PRIMARY KEY, v TEXT NOT NULL) WITHOUT ROWID',
    'CREATE TABLE IF NOT EXISTS da (h TEXT PRIMARY KEY) WITHOUT ROWID',
    'CREATE TABLE IF NOT EXISTS zahl (w TEXT PRIMARY KEY, n INTEGER NOT NULL) WITHOUT ROWID',
    'CREATE TABLE IF NOT EXISTS txt (z TEXT PRIMARY KEY, t TEXT NOT NULL) WITHOUT ROWID'
  ].map(q => DB.prepare(q)).concat(
    DB.prepare("INSERT OR IGNORE INTO sys (k, v) VALUES ('geheim', ?1)").bind(zufall(32))
  )).catch(e => { bereit = null; throw e; }));
}
const hex = u => Array.from(u, x => x.toString(16).padStart(2, '0')).join('');
function zufall(n) { return hex(crypto.getRandomValues(new Uint8Array(n))); }
async function zeichen(DB, sid) {
  const g = await DB.prepare("SELECT v FROM sys WHERE k = 'geheim'").first('v');
  const k = await crypto.subtle.importKey('raw', enc.encode(g), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(new Uint8Array(await crypto.subtle.sign('HMAC', k, enc.encode(sid))));
}

async function stand(b, d, { DB, BIS }) {
  return { offen: offen({ BIS }), da: !!(await DB.prepare('SELECT 1 AS n FROM da WHERE h = ?1').bind(await zeichen(DB, b.sid)).first('n')) };
}

async function stimme(b, d, env) {
  if (d.role === 'admin') throw halt('input'); // 선생님은 투표하지 않습니다
  if (!offen(env)) throw halt('zu');
  const t = b.w === 'x' ? rein(b.t) : '';
  if (!WAHL.includes(b.w) || (b.w === 'x' && !t)) throw halt('input');
  const DB = env.DB, h = await zeichen(DB, b.sid);
  /* 한 묶음으로 실행합니다. 이미 투표했으면 첫 줄이 실패해 표도 늘지 않습니다 */
  try {
    await DB.batch([
      DB.prepare('INSERT INTO da (h) VALUES (?1)').bind(h),
      DB.prepare('INSERT INTO zahl (w, n) VALUES (?1, 1) ON CONFLICT (w) DO UPDATE SET n = n + 1').bind(b.w),
      ...(t ? [DB.prepare('INSERT INTO txt (z, t) VALUES (?1, ?2)').bind(zufall(16), t)] : [])
    ]);
  } catch (e) {
    if (/unique|constraint/i.test(String(e && e.message))) throw halt('da');
    throw e;
  }
  return {};
}

async function ergebnis(b, d, env) {
  if (d.role !== 'admin') throw halt('login');
  const DB = env.DB, n = await DB.prepare('SELECT COUNT(*) AS n FROM da').first('n'), o = { n, min: MIN, offen: offen(env) };
  if (n < MIN) return o;
  const w = {};
  for (const r of (await DB.prepare('SELECT w, n FROM zahl').all()).results) w[r.w] = r.n;
  return { ...o, w, t: (await DB.prepare('SELECT t FROM txt ORDER BY z').all()).results.map(r => r.t) };
}

/** 줄바꿈 같은 숨은 글자를 빼고 20자까지 둡니다. */
function rein(v) {
  return [...String(typeof v === 'string' ? v : '').normalize('NFC').replace(/[\u0000-\u001f\u007f-\u009f\u00ad\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g, ' ').replace(/\s+/g, ' ').trim()].slice(0, MAX_T).join('').trim();
}
