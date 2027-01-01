// 숙제 녹음 · https://soda-aufnahme.windschlaf.workers.dev
// 학습 포탈의 개인 수업(einzel/)에서 학생이 화면에서 녹음한 숙제를 받아 둡니다. 학생은 자기 화면에서, 선생님은 제출 메일에 적힌 주소로 듣습니다.
// 저장하는 곳은 KV 「soda-aufnahme」(유럽연합)입니다. 올린 날부터 90일 뒤에 자동으로 지워집니다. 호출 로그는 켜지 않습니다.
//
//   GET  /         상태 {ok, tage}
//   POST /neu      녹음 하나 올리기. multipart/form-data: tok 저장 토큰, n 학생 이름, t 숙제 이름, s 길이(초), f 녹음 → {ok, id, bis 지워지는 때}
//   POST /weg      {tok, id} 올린 학생이 자기 녹음 지우기 → {ok}
//   GET  /h/번호    듣는 화면. 선생님 메일에 적히는 주소
//   GET  /a/번호    녹음(범위 요청을 받음. Safari가 씀). ?save를 붙이면 내려받기
//
// 학생 확인: 저장 토큰은 학습 저장 서버(soda-sync)가 포탈 로그인을 확인하고 준 것입니다. 그 서버의 /kv에 빈 요청을 보내 맞는 토큰인지 봅니다(기록은 바꾸지 않음).
// 번호는 무작위 22자라 주소를 아는 사람만 들을 수 있습니다. 학생 이름은 화면이 보낸 것을 듣는 화면과 파일 이름에만 씁니다.
// 연결: TON = KV, PORTAL = Worker soda-sync, LIMIT = 횟수 제한(한 곳에서 1분에 20번). CLOSED = 적어 두면 녹음을 받지 않습니다.
const SITE = 'https://sophiadeutschakademie.github.io';
const MB = 1024 * 1024, DAY = 86400000;
const KEEP = 90;              // 보관하는 날 수
const MAX_SIZE = 8 * MB;      // 녹음 하나
const MAX_TOTAL = 300 * MB;   // 모두 합쳐서
const MAX_DAY = 30;           // 한 학생이 하루에 올리는 수
const ID = /^[A-Za-z0-9_-]{22}$/, TOK = /^v1\.([0-9a-f]{20})\.[0-9a-z]{1,12}\.[A-Za-z0-9_-]{43}$/;
const TYP = { m4a: 'audio/mp4', webm: 'audio/webm', ogg: 'audio/ogg', wav: 'audio/wav' };
const STATUS = { input: 400, login: 401, site: 403, size: 413, type: 415, busy: 429, again: 503, full: 507 };
const PRIVAT = { 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff', 'X-Robots-Tag': 'noindex, nofollow, noarchive' };

export default {
  async fetch(request, env) {
    const url = new URL(request.url), path = url.pathname.replace(/\/+$/, '') || '/';
    const method = request.method === 'HEAD' ? 'GET' : request.method, origin = request.headers.get('Origin') || '';
    const cors = [SITE, ...String(env.SITES || '').split(' ')].includes(origin) && origin ? { 'Access-Control-Allow-Origin': origin, Vary: 'Origin' } : null;
    const answer = (o, status = 200) => Response.json(o, { status, headers: { 'Cache-Control': 'no-store', Vary: 'Origin', ...cors } });
    if (method === 'OPTIONS') return new Response(null, { status: cors ? 204 : 403, headers: cors ? { ...cors, 'Access-Control-Allow-Methods': 'GET, POST', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400' } : {} });
    if (method === 'GET') {
      if (path === '/') return answer({ ok: !!env.TON && !!env.PORTAL && !env.CLOSED, service: 'soda-aufnahme', tage: KEEP });
      if (path === '/robots.txt') return new Response('User-agent: *\nDisallow: /\n', { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
      const [, art, id] = /^\/([ah])\/([A-Za-z0-9_-]{22})$/.exec(path) || [];
      if (!id) return seite('열 수 없습니다', '<h1>열 수 없습니다</h1><p>메일에 적힌 주소를 그대로 여십시오.</p>', 404);
      return art === 'a' ? ton(request, env, id, url.searchParams.has('save')) : hoeren(env, id);
    }
    if (method !== 'POST' || (path !== '/neu' && path !== '/weg')) return answer({ ok: false, why: 'input' }, 404);
    if (!cors) return answer({ ok: false, why: 'site' }, 403);
    try {
      if (env.LIMIT && !(await env.LIMIT.limit({ key: request.headers.get('CF-Connecting-IP') || '?' })).success) throw halt('busy');
      return answer({ ok: true, ...(path === '/neu' ? await neu(request, env) : await weg(request, env)) });
    } catch (e) {
      if (!e || !e.why) console.error(path, e && e.message);
      const why = (e && e.why) || 'again';
      return answer({ ok: false, why }, STATUS[why]);
    }
  }
};

function halt(why) { const e = new Error(why); e.why = why; return e; }

/** 저장 토큰이 맞으면 학생 파일 번호를 돌려줍니다. */
async function wer(env, tok) {
  const m = TOK.exec(String(tok || ''));
  if (!m) throw halt('login');
  const r = await env.PORTAL.fetch('https://soda.internal/kv', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tok, now: Date.now(), since: 1e15 }) });
  if (r.status === 401) throw halt('login');
  if (r.status !== 200 || !(await r.json()).ok) throw halt('again');
  return m[1];
}

async function neu(request, env) {
  if (env.CLOSED) throw halt('full');
  if (Number(request.headers.get('Content-Length')) > MAX_SIZE + 10000) throw halt('size');
  let f;
  try { f = await request.formData(); } catch { throw halt('input'); }
  const datei = f.get('f'), s = Math.round(Number(f.get('s')));
  if (!datei || typeof datei === 'string' || !(s > 0 && s < 3600)) throw halt('input');
  if (datei.size > MAX_SIZE) throw halt('size');
  const bytes = await datei.arrayBuffer(), typ = artVon(bytes);
  if (!typ) throw halt('type');
  const sid = await wer(env, f.get('tok')), now = Date.now();
  let total = bytes.byteLength, heute = 0, cursor;
  do {
    const l = await env.TON.list({ cursor });
    for (const { metadata: m } of l.keys) { total += (m && m.z) || 0; if (m && m.sid === sid && m.at > now - DAY) heute++; }
    cursor = l.list_complete ? null : l.cursor;
  } while (cursor);
  if (total > MAX_TOTAL || heute >= MAX_DAY) throw halt('full');
  const id = nummer(), bis = Math.floor((now + KEEP * DAY) / 1000);
  await env.TON.put(id, bytes, { expiration: bis, metadata: { sid, n: rein(f.get('n'), 40), t: rein(f.get('t'), 60), s, at: now, typ, z: bytes.byteLength } });
  return { id, bis: bis * 1000 };
}

async function weg(request, env) {
  let b;
  try { b = JSON.parse(await request.text()); } catch { throw halt('input'); }
  if (!b || !ID.test(String(b.id || ''))) throw halt('input');
  const sid = await wer(env, b.tok), m = await daten(env, b.id);
  if (m && m.sid === sid) await env.TON.delete(b.id);
  return {};
}

/** 녹음은 읽지 않고 적어 둔 것만 가져옵니다. */
async function daten(env, id) {
  const k = (await env.TON.list({ prefix: id, limit: 1 })).keys[0];
  return k && k.metadata ? { ...k.metadata, bis: k.expiration * 1000 } : null;
}

function nummer() {
  return btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
/** 파일의 첫 부분으로 형식을 봅니다. 브라우저가 녹음해 만드는 형식만 받습니다. */
function artVon(bytes) {
  const h = String.fromCharCode(...new Uint8Array(bytes, 0, Math.min(12, bytes.byteLength)));
  return h.slice(4, 8) === 'ftyp' ? 'm4a' : h.startsWith('\x1a\x45\xdf\xa3') ? 'webm' : h.startsWith('OggS') ? 'ogg' : h.startsWith('RIFF') && h.slice(8, 12) === 'WAVE' ? 'wav' : '';
}
/** 줄바꿈 같은 숨은 글자와 파일 이름에 쓸 수 없는 글자를 뺍니다. */
function rein(v, n) {
  return [...String(typeof v === 'string' ? v : '').normalize('NFC').replace(/[\u0000-\u001f\u007f-\u009f\u00ad\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g, '').replace(/[\/\\:*?"<>|_]/g, ' ').replace(/\s+/g, ' ').trim()].slice(0, n).join('').trim();
}

async function ton(request, env, id, save) {
  const { value, metadata: m } = await env.TON.getWithMetadata(id, 'arrayBuffer');
  if (!value || !m) return keine();
  const n = value.byteLength, kopf = request.method === 'HEAD';
  const h = { ...PRIVAT, 'Content-Type': TYP[m.typ], 'Accept-Ranges': 'bytes', 'Cross-Origin-Resource-Policy': 'cross-origin' };
  if (save) h['Content-Disposition'] = 'attachment; filename="aufnahme.' + m.typ + '"; filename*=UTF-8\'\'' + encodeURIComponent([m.n, m.t, '녹음'].filter(Boolean).join(' ') + '.' + m.typ).replace(/['()*]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase());
  const r = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get('Range') || '');
  if (r && (r[1] || r[2])) {
    const a = r[1] ? Number(r[1]) : Math.max(0, n - Number(r[2])), b = r[1] && r[2] ? Math.min(Number(r[2]), n - 1) : n - 1;
    if (a > b) return new Response(null, { status: 416, headers: { ...h, 'Content-Range': 'bytes */' + n } });
    return new Response(kopf ? null : value.slice(a, b + 1), { status: 206, headers: { ...h, 'Content-Range': 'bytes ' + a + '-' + b + '/' + n, 'Content-Length': String(b - a + 1) } });
  }
  return new Response(kopf ? null : value, { headers: { ...h, 'Content-Length': String(n) } });
}

async function hoeren(env, id) {
  const m = await daten(env, id);
  if (!m) return keine();
  const wann = (ms, o) => new Intl.DateTimeFormat('ko-KR', { dateStyle: 'long', ...o, timeZone: 'Asia/Seoul' }).format(ms);
  const lang = (m.s >= 60 ? Math.floor(m.s / 60) + '분 ' : '') + (m.s % 60 || m.s < 60 ? (m.s % 60) + '초' : '');
  return seite((m.n ? m.n + ' ' : '') + '녹음', '<h1>' + esc(m.t || '숙제') + ' 녹음</h1><p>' + esc(m.n) + (m.n ? ' · ' : '') + lang.trim() + '</p><p class="k">' + wann(m.at, { timeStyle: 'short' }) + '(한국 시각)에 녹음</p>' +
    '<audio id="a" controls preload="metadata" src="/a/' + id + '"></audio><p class="go"><a class="b" href="/a/' + id + '?save">내려받기</a></p><p class="k">' + wann(m.bis) + '에 자동으로 지워집니다. 더 오래 두려면 내려받으십시오.</p>', 200, DAUER);
}

function keine() {
  return seite('녹음이 없습니다', '<h1>녹음이 없습니다</h1><p>올린 날부터 ' + KEEP + '일이 지났거나 학생이 지운 녹음입니다. 방금 받은 메일이면 1분 뒤에 다시 여십시오.</p>', 404);
}
function esc(s) { return String(s || '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';'); }

function seite(titel, body, status = 200, js = '') {
  const nonce = js ? nummer() : '';
  const html = '<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + esc(titel) + '</title><style>' + STIL + '</style></head><body><main><p class="top">소피아 독일어학원</p>' + body + '</main>' + (js ? '<script nonce="' + nonce + '">' + js + '</script>' : '') + '</body></html>';
  return new Response(html, { status, headers: { ...PRIVAT, 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; media-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" + (js ? "; script-src 'nonce-" + nonce + "'" : '') } });
}
/* Chrome이 녹음한 파일에는 길이가 적혀 있지 않습니다. 끝으로 한 번 옮기면 브라우저가 길이를 셉니다 */
const DAUER = "(function(){var a=document.getElementById('a');a.addEventListener('loadedmetadata',function(){if(a.duration!==Infinity)return;a.addEventListener('timeupdate',function(){a.currentTime=0},{once:true});a.currentTime=1e7},{once:true})})()";
const STIL = '*{box-sizing:border-box}html{-webkit-text-size-adjust:100%;color-scheme:light}' +
  'body{margin:0;background:#FBF8F1;color:#2E3A55;font:16.5px/1.7 "Noto Sans KR","Apple SD Gothic Neo","Malgun Gothic",system-ui,sans-serif;word-break:keep-all;overflow-wrap:anywhere}' +
  'main{max-width:600px;margin:0 auto;padding:48px 20px}h1{margin:0 0 8px;font-size:26px;line-height:1.35;letter-spacing:-.01em}p{margin:0}.top{margin:0 0 6px;font-size:14px;font-weight:700;color:#85571F}.k{font-size:14.5px;color:#626C80}' +
  'audio{display:block;width:100%;margin:24px 0 14px}.go{margin:0 0 18px}.b{display:inline-flex;align-items:center;min-height:44px;padding:0 20px;border:1px solid #DDD7C8;border-radius:12px;background:#fff;color:#2E3A55;font-weight:600;text-decoration:none}.b:hover{border-color:#B87830}.b:focus-visible{outline:2px solid #B87830;outline-offset:2px}';
