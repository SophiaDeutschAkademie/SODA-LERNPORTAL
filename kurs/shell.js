/* SODA 과정(A2·B1·B2·C1) 공통 첫 화면 — 표지, 챕터 목록, 비밀번호, 챕터 읽기 화면
   과정 저장소의 index.html 은 챕터 목록(META)과 window.SODA_KURS={lv,admin} 만 두고 이 파일을 부른다.
   고친 뒤에는 아래 V 를 올린다(챕터 안의 공통 파일도 이 번호로 새로 받는다). */
/* scrypt (RFC 7914) — PBKDF2-HMAC-SHA256 는 WebCrypto, ROMix 는 순수 JS */
function sodaScrypt(pw, salt, N, r, p, dkLen, subtle) {
  var R = function (a, b) { return (a << b) | (a >>> (32 - b)); };
  var T = new Int32Array(16), X16 = new Int32Array(16);

  function salsa8(B) {
    var x = X16, i;
    for (i = 0; i < 16; i++) x[i] = B[i];
    for (i = 0; i < 8; i += 2) {
      x[4] ^= R(x[0] + x[12], 7);  x[8] ^= R(x[4] + x[0], 9);
      x[12] ^= R(x[8] + x[4], 13); x[0] ^= R(x[12] + x[8], 18);
      x[9] ^= R(x[5] + x[1], 7);   x[13] ^= R(x[9] + x[5], 9);
      x[1] ^= R(x[13] + x[9], 13); x[5] ^= R(x[1] + x[13], 18);
      x[14] ^= R(x[10] + x[6], 7); x[2] ^= R(x[14] + x[10], 9);
      x[6] ^= R(x[2] + x[14], 13); x[10] ^= R(x[6] + x[2], 18);
      x[3] ^= R(x[15] + x[11], 7); x[7] ^= R(x[3] + x[15], 9);
      x[11] ^= R(x[7] + x[3], 13); x[15] ^= R(x[11] + x[7], 18);
      x[1] ^= R(x[0] + x[3], 7);   x[2] ^= R(x[1] + x[0], 9);
      x[3] ^= R(x[2] + x[1], 13);  x[0] ^= R(x[3] + x[2], 18);
      x[6] ^= R(x[5] + x[4], 7);   x[7] ^= R(x[6] + x[5], 9);
      x[4] ^= R(x[7] + x[6], 13);  x[5] ^= R(x[4] + x[7], 18);
      x[11] ^= R(x[10] + x[9], 7); x[8] ^= R(x[11] + x[10], 9);
      x[9] ^= R(x[8] + x[11], 13); x[10] ^= R(x[9] + x[8], 18);
      x[12] ^= R(x[15] + x[14], 7); x[13] ^= R(x[12] + x[15], 9);
      x[14] ^= R(x[13] + x[12], 13); x[15] ^= R(x[14] + x[13], 18);
    }
    for (i = 0; i < 16; i++) B[i] = (B[i] + x[i]) | 0;
  }

  function blockMix(B, Y) {
    var i, k, r2 = 2 * r;
    for (k = 0; k < 16; k++) T[k] = B[(r2 - 1) * 16 + k];
    for (i = 0; i < r2; i++) {
      for (k = 0; k < 16; k++) T[k] ^= B[i * 16 + k];
      salsa8(T);
      for (k = 0; k < 16; k++) Y[i * 16 + k] = T[k];
    }
    for (i = 0; i < r; i++) for (k = 0; k < 16; k++) B[i * 16 + k] = Y[(2 * i) * 16 + k];
    for (i = 0; i < r; i++) for (k = 0; k < 16; k++) B[(i + r) * 16 + k] = Y[(2 * i + 1) * 16 + k];
  }

  function pbkdf2(pass, s, len) {
    return subtle.importKey('raw', pass, 'PBKDF2', false, ['deriveBits']).then(function (k) {
      return subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: s, iterations: 1 }, k, len * 8);
    }).then(function (bits) { return new Uint8Array(bits); });
  }

  var w = 32 * r;
  return pbkdf2(pw, salt, p * 128 * r).then(function (B) {
    var words = new Int32Array(p * w), i, j, k;
    var dv = new DataView(B.buffer, B.byteOffset, B.byteLength);
    for (i = 0; i < words.length; i++) words[i] = dv.getInt32(i * 4, true);
    var V = new Int32Array(w * N), X = new Int32Array(w), Y = new Int32Array(w);
    for (var b = 0; b < p; b++) {
      for (k = 0; k < w; k++) X[k] = words[b * w + k];
      for (i = 0; i < N; i++) { V.set(X, i * w); blockMix(X, Y); }
      for (i = 0; i < N; i++) {
        j = X[(2 * r - 1) * 16] & (N - 1);
        for (k = 0; k < w; k++) X[k] ^= V[j * w + k];
        blockMix(X, Y);
      }
      for (k = 0; k < w; k++) words[b * w + k] = X[k];
    }
    var out = new Uint8Array(p * 128 * r), dv2 = new DataView(out.buffer);
    for (i = 0; i < words.length; i++) dv2.setInt32(i * 4, words[i], true);
    return pbkdf2(pw, out, dkLen);
  });
}

(function () {
  'use strict';
  /* 공통 파일 번호: kurs/ 의 파일을 고칠 때마다 올린다 */
  var V = '20270102a';
  var PARAMS = { N: 65536, r: 8, p: 1 }, PWLEN = 10;
  var root = document.documentElement, META = JSON.parse(document.getElementById('meta').textContent);
  var KURS = window.SODA_KURS || {}, LV = KURS.lv || 'A2', LVK = LV.toLowerCase();
  var $ = function (id) { return document.getElementById(id); };
  var cur = null, busy = false;
  /* 컴퓨터 전용 / 핸드폰 전용 화면: 창 너비 640px 이하, 또는 터치 기기이면서 짧은 변이 500px 이하(가로로 든 핸드폰 포함)이면 핸드폰 */
  (function () {
    function dev() { var w = window.innerWidth, sh = Math.min(screen.width || w, screen.height || w), t = !!(window.matchMedia && matchMedia('(pointer:coarse)').matches); return (w <= 640 || (t && sh <= 500)) ? 'phone' : 'pc'; }
    function set() { var d = dev(); if (root.getAttribute('data-device') !== d) root.setAttribute('data-device', d); }
    set(); addEventListener('resize', set); addEventListener('orientationchange', set);
  })();
  /* 화면 틀: 표지 · 챕터 목록 · 비밀번호 · 챕터 읽기 */
  (function () {
    function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
    function brand(alt) { return '<div class="brand"><img src="/SODA-LERNPORTAL/kurs/logo.png" width="320" height="369" alt="' + alt + '"><b>Sophia Deutsch Akademie</b></div>'; }
    var ARROW = '<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 8h11M9 3.5 13.5 8 9 12.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    var LOCK = '<span class="lk" role="img" aria-label="비밀번호 필요"><svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><rect x="3" y="7" width="10" height="7" rx="1.6" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M5.2 7V5.2a2.8 2.8 0 0 1 5.6 0V7" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg></span>';
    var COPY = '<span>© 2026 Sophia Deutsch Akademie</span>', n = META.length, rows = Math.ceil(n / 2), two = n > 5;
    var h = '<header class="page" id="cover">' + brand('Sophia Deutsch Akademie 로고')
      + '<div class="main"><p class="eyebrow">Kursmaterial</p><h1 lang="de">Deutsch ' + LV + '</h1><p class="lead">' + LV + ' 과정 · ' + n + ' Kapitel</p><div class="rule" aria-hidden="true"></div>'
      + '<button class="start" type="button" id="start">시작하기 ' + ARROW + '</button></div><div class="foot">' + COPY + '</div></header>'
      + '<section class="page" id="list" aria-labelledby="list-h">' + brand('')
      + '<div class="main"><p class="eyebrow">Deutsch ' + LV + '</p><h2 id="list-h" lang="de">Kapitel</h2><p class="lead">챕터를 선택하고 비밀번호를 입력하세요.</p>'
      + '<ol class="toc' + (two ? ' two' : '') + '" style="--rows:' + rows + '" aria-label="' + LV + ' 챕터 목록">'
      + META.map(function (m, i) {
        return '<li' + (two && i === rows ? ' class="top"' : '') + '><button type="button" data-i="' + i + '"><span class="no">' + esc(m.no) + '</span><span><span class="nm" lang="de">' + esc(m.title) + '</span>' + (m.topic ? '<span class="ds" lang="de">' + esc(m.topic) + '</span>' : '') + '</span>' + LOCK + '</button></li>';
      }).join('') + '</ol></div><div class="foot"><button class="link" type="button" id="toCover">← 표지</button><span>Deutsch ' + LV + '</span></div></section>'
      + '<section class="page" id="lock" aria-labelledby="lock-t">' + brand('')
      + '<div class="main"><p class="eyebrow" id="lock-e"></p><h1 id="lock-t" lang="de"></h1><p class="sub" id="lock-s" lang="de"></p><div class="rule" aria-hidden="true"></div>'
      + '<form id="f" autocomplete="off"><label for="pw">비밀번호 (숫자 7자리와 기호 3개)</label><div class="row"><input id="pw" type="text" maxlength="10" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" required aria-describedby="msg"><button class="go" id="go" type="submit">열기</button></div>'
      + '<p id="msg" role="status" aria-live="polite"></p></form><button class="link back" type="button" id="toList">← ' + LV + ' 목록</button></div><div class="foot">' + COPY + '</div></section>'
      + '<div id="reader" aria-label="챕터 본문"></div>';
    root.setAttribute('data-page', /^#list$/.test(location.hash) ? 'list' : /^#(kapitel-|read)/.test(location.hash) ? 'lock' : 'cover');
    document.body.insertAdjacentHTML('afterbegin', h);
    var boot = $('boot'); if (boot) boot.parentNode.removeChild(boot);
  })();
  function show(p) { root.setAttribute('data-page', p); document.title = p === 'lock' && cur ? kapName(cur) : TITLE; window.scrollTo(0, 0); }
  /* 링크 이름(탭 제목): 주소를 복사해 붙이면 나오는 글자. Lehrwerk 와 같은 「이름 | SODA 앱 레벨」 형식이다(SODA-Lehrwerk README 「링크 이름」).
     과정의 이름은 과정 index.html 의 <title>, 챕터(#kapitel-02)와 읽는 화면은 챕터 이름 */
  function kapName(m) { return m.no + ' ' + m.title + ' | SODA ' + LV; }
  function say(t, err) { $('msg').textContent = t; $('msg').className = err ? 'err' : ''; }
  function frame() { return new Promise(function (ok) { requestAnimationFrame(function () { setTimeout(ok, 30); }); }); }
  function ss(k, v) { try { if (v === undefined) return sessionStorage.getItem(k); sessionStorage.setItem(k, v); } catch (e) {} return null; }
  /* ⟪soda-lehrer⟫ */
  /* 선생님용 표시: 학습 포탈 관리자 화면의 「선생님용」 버튼은 주소에 ?lehrer=1 을 붙여 연다. 이 탭(sessionStorage)에 표시를 남기고 주소에서는 지운다.
     ?lehrer=0 이면 표시를 지운다. 정답 버튼이 실제로 보이는지는 챕터를 열 때 선생님 확인으로 정한다(⟪soda-ans⟫ 참고) */
  var LEHRER_KEY = 'soda-kurs:lehrer';
  (function () {
    var q = /[?&]lehrer=([01])(?:&|$)/.exec(location.search);
    if (!q) return;
    try { if (q[1] === '1') sessionStorage.setItem(LEHRER_KEY, '1'); else sessionStorage.removeItem(LEHRER_KEY); } catch (e) {}
    var rest = location.search.replace(/^\?/, '').split('&').filter(function (x) { return x && !/^lehrer=/.test(x); });
    try { history.replaceState(history.state, '', location.pathname + (rest.length ? '?' + rest.join('&') : '') + location.hash); } catch (e) {}
  })();
  /* ⟪/soda-lehrer⟫ */
  function b64ToBytes(b64) { var bin = atob(b64), n = bin.length, a = new Uint8Array(n); for (var i = 0; i < n; i++) a[i] = bin.charCodeAt(i); return a; }
  /* 파일 받기: 끊기면 한 번 더 받는다. prog(0–99) 로 받은 정도를 알린다.
     오류 이름: 'net' 연결이 안 됨, 'fetch' 서버에 파일이 없음 등 */
  async function getBytes(name, prog) {
    for (var t = 0; ; t++) {
      try {
        var r;
        try { r = await fetch(encodeURI(name), { cache: 'no-cache' }); } catch (e) { throw new Error('net'); }
        if (!r.ok) throw new Error('fetch');
        var total = +r.headers.get('content-length') || 0;
        if (!prog || !total || !r.body || !r.body.getReader) return new Uint8Array(await r.arrayBuffer());
        var rd = r.body.getReader(), parts = [], got = 0, x;
        while (!(x = await rd.read()).done) { parts.push(x.value); got += x.value.length; prog(Math.min(99, Math.round(100 * got / total))); }
        var out = new Uint8Array(got), p = 0;
        parts.forEach(function (a) { out.set(a, p); p += a.length; });
        return out;
      } catch (e) {
        if (t >= 1) throw (e && (e.message === 'fetch' || e.message === 'net')) ? e : new Error('net');
        await new Promise(function (ok) { setTimeout(ok, 700); });
      }
    }
  }
  /* 비밀번호를 쓰는 동안 본문을 미리 받아 둔다 */
  var early = null;
  function textOf(m) {
    if (!early || early.no !== m.no) early = { no: m.no, p: getBytes(m.text) };
    var e = early;
    e.p.catch(function () { if (early === e) early = null; });
    return e.p;
  }
  /* 음원: 챕터를 열 때 받지 않고, 챕터 안의 플레이어가 부를 때 하나씩 받아 풀어 Blob 주소로 준다 (챕터 안에서 parent.SODA_AUDIO) */
  function audioOf(m, key, subtle) {
    var by = {}, made = {}, live = true, enc = new TextEncoder();
    (m.audio || []).forEach(function (a) { by[a.id] = a; });
    return {
      has: function (id) { return !!by[id]; },
      get: function (id, prog) {
        var a = by[id];
        if (!a) return Promise.reject(new Error('none'));
        if (made[id]) return made[id];
        var p = made[id] = getBytes(a.file, prog).then(function (f) {
          return subtle.decrypt({ name: 'AES-GCM', iv: f.subarray(0, 12), additionalData: enc.encode(m.aad + '-' + id) }, key, f.subarray(12));
        }).then(function (pt) {
          if (!live) throw new Error('closed');
          return URL.createObjectURL(new Blob([pt], { type: 'audio/mpeg' }));
        });
        p.catch(function () { if (made[id] === p) delete made[id]; });
        return p;
      },
      close: function () {
        live = false;
        Object.keys(made).forEach(function (k) { made[k].then(function (u) { URL.revokeObjectURL(u); }, function () {}); });
        made = {};
      }
    };
  }

  /* 본문을 받아 풀고 { html, audio } 를 돌려준다. 비밀번호가 틀리면 오류에 wrong 을 단다 */
  async function decrypt(m, pass) {
    var subtle = window.crypto && window.crypto.subtle;
    if (location.protocol === 'file:') throw new Error('file');
    if (!subtle || typeof DecompressionStream === 'undefined') throw new Error('unsupported');
    var enc = new TextEncoder();
    say('챕터를 내려받는 중입니다…');
    var d = await textOf(m);
    say('비밀번호를 확인하는 중입니다…'); await frame();
    var kb = await sodaScrypt(enc.encode(pass), d.subarray(0, 16), PARAMS.N, PARAMS.r, PARAMS.p, 32, subtle);
    var key = await subtle.importKey('raw', kb, 'AES-GCM', false, ['decrypt']), plain;
    try { plain = await subtle.decrypt({ name: 'AES-GCM', iv: d.subarray(16, 28), additionalData: enc.encode(m.aad) }, key, d.subarray(28)); }
    catch (e) { var w = new Error('wrong'); w.wrong = true; throw w; }
    say('챕터를 여는 중입니다…'); await frame();
    var html = await new Response(new Blob([plain]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
    return { html: html, kb: kb, audio: audioOf(m, key, subtle), notiz: notizOf(m, key, subtle), lehrer: function () { return lehrerExp(m, key, subtle); } };
  }
  /* 선생님용 Explikation 자료(2026-12-25): 'NN lehrer.bin' = iv(12) + AES-256-GCM(gzip(JSON)), 추가 인증 값은 aad + '-lehrer', 열쇠는 본문과 같다.
     선생님용으로 열 때만 받아 본문에 <script id="sda-lehrer"> 로 넣는다(학생 화면에는 받지도 넣지도 않는다). 파일이 없거나 풀지 못하면 학생용과 같은 Explikation 이 나온다.
     자료의 모양은 kapitel.js 의 「선생님용」 설명과 kurs/README.md 참고 */
  async function lehrerExp(m, key, subtle) {
    try {
      var f = await getBytes(m.text.replace(/text\.bin$/, 'lehrer.bin'));
      var pt = await subtle.decrypt({ name: 'AES-GCM', iv: f.subarray(0, 12), additionalData: new TextEncoder().encode(m.aad + '-lehrer') }, key, f.subarray(12));
      var t = await new Response(new Blob([pt]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
      JSON.parse(t);
      return '<script type="application/json" id="sda-lehrer">' + t.replace(/<\//g, '<\\/') + '<\/script>';
    } catch (e) { return ''; }
  }

  /* 수업 노트 PDF(2026-12-29): 'NN notiz.bin' = iv(12) + AES-256-GCM(PDF), 추가 인증 값은 aad + '-notiz', 열쇠는 본문과 같다.
     선생님용 Explikation의 「수업 노트 PDF」를 눌렀을 때만 받아 풀고 저장한다(챕터 안에서 parent.SODA_NOTIZ). 학생용으로 열면 이 함수를 넘기지 않는다.
     만드는 방법은 kurs/README.md 「수업 노트 PDF」 */
  function notizOf(m, key, subtle) {
    var made = null, name = ('수업 노트 SODA ' + LV + ' ' + m.no + ' ' + m.title).replace(/[^\p{L}\p{N} .\-]/gu, ' ').replace(/\s+/g, ' ').replace(/[ .]+$/, '') + '.pdf';
    return {
      save: function (prog) {
        if (!made) {
          var p = made = getBytes(m.text.replace(/text\.bin$/, 'notiz.bin'), prog).then(function (f) {
            return subtle.decrypt({ name: 'AES-GCM', iv: f.subarray(0, 12), additionalData: new TextEncoder().encode(m.aad + '-notiz') }, key, f.subarray(12));
          }).then(function (pt) { return URL.createObjectURL(new Blob([pt], { type: 'application/pdf' })); });
          p.catch(function () { if (made === p) made = null; });
        }
        return made.then(function (u) {
          var a = document.createElement('a'); a.href = u; a.download = name;
          document.body.appendChild(a); a.click(); document.body.removeChild(a);
        });
      },
      close: function () { if (made) made.then(function (u) { setTimeout(function () { URL.revokeObjectURL(u); }, 60000); }, function () {}); made = null; }
    };
  }

  var FS_STEPS = [0.9, 1, 1.1, 1.2, 1.3, 1.4, 1.5], FS_KEY = 'soda-kurs-fs';
  var FS_INJECT = '<script>' + '(function(){\nif(window.__sodaFS)return;\nvar d=document,root=d.documentElement,st=null,qt=null,rules={},on=false,mo=null,HTML=\'http://www.w3.org/1999/xhtml\';\nvar SKIP={SCRIPT:1,STYLE:1,LINK:1,META:1,TITLE:1,HEAD:1,HTML:1,BR:1,NOSCRIPT:1,TEMPLATE:1,WBR:1};\nfunction sheets(){\n  if(!st||!st.isConnected){st=d.createElement(\'style\');st.setAttribute(\'data-soda-fs\',\'\');(d.head||root).appendChild(st);rules={};}\n  if(!qt||!qt.isConnected){qt=d.createElement(\'style\');qt.setAttribute(\'data-soda-fs\',\'q\');qt.textContent=\'*,*::before,*::after{transition:none!important}\';(d.head||root).appendChild(qt);qt.disabled=true;}\n}\nfunction quiet(fn){qt.disabled=false;try{fn();}finally{void root.offsetHeight;qt.disabled=true;}}\nfunction skip(el){return el.namespaceURI!==HTML||SKIP[el.tagName]||el.hasAttribute(\'data-soda-fs\');}\nfunction addRule(k){\n  var a=k.split(\'_\'),css=\'[data-sfz="\'+k+\'"]{font-size:calc(\'+a[0]+\'px * var(--sfz,1))!important\'+(a[1]===\'n\'?\'\':\';line-height:\'+a[1]+\'!important\')+\'}\';\n  try{st.sheet.insertRule(css,st.sheet.cssRules.length);}catch(e){}\n  rules[k]=1;\n}\nfunction measure(list){\n  var out=[],i,el,cs,fs,lh,r,was=st.disabled;\n  st.disabled=true;\n  for(i=0;i<list.length;i++){\n    el=list[i];if(!el||el.nodeType!==1||!el.isConnected||skip(el))continue;\n    cs=getComputedStyle(el);fs=parseFloat(cs.fontSize);if(!(fs>0))continue;\n    lh=parseFloat(cs.lineHeight);r=(cs.lineHeight===\'normal\'||!(lh>0))?\'n\':String(Math.round(lh/fs*100)/100);\n    out.push(el,(Math.round(fs*4)/4)+\'_\'+r);\n  }\n  st.disabled=was;\n  for(i=0;i<out.length;i+=2){if(!rules[out[i+1]])addRule(out[i+1]);if(out[i].getAttribute(\'data-sfz\')!==out[i+1])out[i].setAttribute(\'data-sfz\',out[i+1]);}\n}\nfunction all(el){var a=[el],c=el.getElementsByTagName(\'*\');for(var i=0;i<c.length;i++)a.push(c[i]);return a;}\nfunction onMut(recs){\n  if(!on)return;var list=[],i,j,n,r;\n  for(i=0;i<recs.length;i++){r=recs[i];\n    for(j=0;j<r.addedNodes.length;j++){n=r.addedNodes[j];if(n.nodeType===1)list=list.concat(all(n));}}\n  if(list.length)quiet(function(){measure(list);});\n}\nfunction apply(s){\n  s=+s||1;sheets();\n  quiet(function(){\n    root.style.setProperty(\'--sfz\',String(s));\n    if(s===1){st.disabled=true;on=false;if(mo)mo.disconnect();return;}\n    if(!on&&d.body){measure(all(d.body));on=true;if(!mo)mo=new MutationObserver(onMut);mo.observe(d.body,{childList:true,subtree:true});}\n    st.disabled=false;\n  });\n}\nwindow.__sodaFS=apply;\n})();' + '<\/script>';
  function fsGet() { var v = 1; try { v = parseFloat(localStorage.getItem(FS_KEY)); } catch (e) {} return FS_STEPS.indexOf(v) >= 0 ? v : 1; }
  function fsSet(v) { try { localStorage.setItem(FS_KEY, String(v)); } catch (e) {} }
  /* 챕터 본문의 컴퓨터 전용 / 핸드폰 전용 화면: 표지 화면과 같은 기준으로 기기를 판별해 data-device 를 달고, 핸드폰 전용 규칙을 덧씌운다 */
  /* 스크롤을 내리면 상단 메뉴를 숨기고, 올리면 다시 보인다 (챕터 안에서 실행).
     Arbeitsblatt 에서는 상단 메뉴가 페이지 맨 위에 고정되어 스크롤하면 내용과 함께 위로 사라지고, 올려도 따라오지 않는다.
     맨 위로 돌아가야 다시 보인다. */
  function chapterNav() {
    var r = document.documentElement, last = window.pageYOffset || 0, dir = 0, anchor = last, hidden = false, lock = 0, tick = false;
    function set(h) {
      if (h === hidden) return;
      hidden = h; lock = Date.now() + 380;
      r.classList.toggle('soda-nav-hidden', h);
      try { parent.postMessage({ soda: 'bar', hidden: h }, '*'); } catch (e) {}
    }
    function flowMode() {
      var a = document.getElementById('v-arb');
      return !!a && a.classList.contains('on') && r.getAttribute('data-page') === 'view';
    }
    function sync() {
      var on = flowMode();
      r.classList.toggle('soda-arb-flow', on);
      if (on) set((window.pageYOffset || 0) > 8);
    }
    function run() {
      tick = false;
      var y = window.pageYOffset || 0;
      if (flowMode()) { r.classList.add('soda-arb-flow'); set(y > 8); dir = 0; last = y; return; }
      r.classList.remove('soda-arb-flow');
      if (Date.now() < lock) { last = y; return; }
      if (y <= 8) { set(false); dir = 0; last = y; return; }
      if (y > last) {
        if (dir !== 1) { dir = 1; anchor = last; }
        if (y - anchor > 14 && y > 64 && !document.querySelector('.menu-open')) set(true);
      } else if (y < last) {
        if (dir !== -1) { dir = -1; anchor = last; }
        if (anchor - y > 14) set(false);
      }
      last = y;
    }
    window.addEventListener('scroll', function () { if (!tick) { tick = true; requestAnimationFrame(run); } }, { passive: true });
    window.addEventListener('hashchange', function () { if (flowMode()) sync(); else set(false); last = window.pageYOffset || 0; });
    /* 파트를 바꿀 때 Arbeitsblatt 방식과 다른 파트 방식을 바로 맞춘다 */
    function watch() {
      var a = document.getElementById('v-arb');
      if (a) new MutationObserver(sync).observe(a, { attributes: true, attributeFilter: ['class'] });
      sync();
    }
    new MutationObserver(sync).observe(r, { attributes: true, attributeFilter: ['data-page'] });
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', watch); else watch();
  }
  /* Arbeitsblatt: 답 쓰는 줄(한 줄 입력 칸 묶음)을 텍스트 박스 하나로 바꾼다 (챕터 안에서 실행).
     - 박스는 내용이 넘치면 아래로 자동으로 커진다. 답 전체가 한 박스에 있으므로 앞에 글자를 넣어도 다음 칸으로 넘어가지 않고,
       답 전체를 한 번에 선택해 복사할 수 있다.
     - 원래 입력 칸은 숨긴 채 저장용으로 남긴다. 박스의 글을 문단(Enter 로 나눈 줄)마다 한 칸씩 넣고 input 이벤트를 보내
       챕터의 자동 저장을 그대로 쓴다. 칸 수보다 문단이 많으면 남는 문단은 예전 추가 줄과 같은 자리(soda-xl|…)에 저장한다.
     - 예전 방식(칸 너비에서 잘라 여러 줄에 나눠 저장)으로 쓴 답은 불러올 때 이어 붙여 보여 주고, 저장된 값은 그 박스를 고칠 때 새 방식으로 바꾼다.
       새 방식으로 저장한 묶음 번호는 soda-xl|… 의 "p" 에 적어 둔다. */
  function sodaXL() {
    if (window.__sodaXL) return; window.__sodaXL = 1;
    function init() {
      var A = document.getElementById('v-arb'); if (!A || A.querySelector('.soda-xw')) return;
      var SEL = 'input.answer-line, input.write-line';
      var ey = A.querySelector('.tp-eyebrow'), hh = A.querySelector('.tp-h');
      var KEY = 'soda-xl|' + (ey ? ey.textContent : '') + '|' + (hh ? hh.textContent : '').replace(/\s+/g, ' ').trim();
      var badge = document.getElementById('saveBadge'), bt, groups = [], parents = [], keep = {}, flagged = {}, lastXL = null, cv = null, was = false;
      function isLine(c) { return c.matches && c.matches(SEL); }
      function flash() { if (!badge) return; badge.classList.add('show'); clearTimeout(bt); bt = setTimeout(function () { badge.classList.remove('show'); }, 1200); }
      Array.prototype.forEach.call(A.querySelectorAll(SEL), function (el) { var p = el.parentNode; if (parents.indexOf(p) < 0) parents.push(p); });
      var saved = null;
      try { lastXL = localStorage.getItem(KEY); saved = JSON.parse(lastXL || '{}'); } catch (e) {}
      if (!saved || typeof saved !== 'object' || Array.isArray(saved)) saved = {};
      if (Array.isArray(saved.p)) saved.p.forEach(function (i) { flagged[i] = 1; });
      /* 지금 화면에 없는 묶음의 값은 건드리지 않고 그대로 둔다 */
      Object.keys(saved).forEach(function (k) { if (k !== 'p' && !(/^\d+$/.test(k) && +k < parents.length && Array.isArray(saved[k]))) keep[k] = saved[k]; });

      /* 끝에 폭 없는 글자를 하나 붙여 마지막 빈 줄도 높이를 갖게 한다 */
      function mirror(g) { var v = g.t.value; g.mt.data = v + String.fromCharCode(8203); g.w.classList.toggle('xl-has', !!v); g.p.classList.toggle('soda-xon', !!v); }
      /* 박스 높이는 박스 안에 깔아 둔 보이지 않는 같은 글(.soda-xm)이 정하고, 입력 칸은 그 위에 박스 크기 그대로 겹친다.
         브라우저 차이로 입력 칸의 글이 더 길게 나오면 그만큼 더 키운다 */
      function fit(g) {
        var t = g.t;
        if (g.w.style.minHeight) g.w.style.minHeight = '';
        if (t.scrollHeight > t.clientHeight + 1) g.w.style.minHeight = (t.scrollHeight + (g.w.offsetHeight - g.w.clientHeight)) + 'px';
        if (t.scrollTop) t.scrollTop = 0;
      }
      function saveXL() {
        var d = {}, pf = [], k, s;
        for (k in keep) if (Object.prototype.hasOwnProperty.call(keep, k)) d[k] = keep[k];
        groups.forEach(function (g) {
          var ex = g.extra.slice();
          while (ex.length && !ex[ex.length - 1].trim()) ex.pop();
          if (ex.length) d[g.i] = ex;
          if (g.para) pf.push(g.i);
        });
        if (pf.length) d.p = pf;
        s = Object.keys(d).length ? JSON.stringify(d) : null;
        if (s === lastXL) return false;
        lastXL = s;
        try { if (s === null) localStorage.removeItem(KEY); else localStorage.setItem(KEY, s); } catch (e) {}
        return true;
      }
      /* 박스의 글 → 숨긴 입력 칸(문단마다 한 칸) → 챕터의 자동 저장 */
      function commit(g) {
        var ps = g.t.value.replace(/\r\n?/g, '\n').split('\n'), n = g.lines.length, ch = [];
        while (ps.length && !ps[ps.length - 1].trim()) ps.pop();
        while (ps.length && !ps[0].trim()) ps.shift();
        g.lines.forEach(function (el, i) { var v = i < ps.length ? ps[i] : ''; if (el.value !== v) { el.value = v; ch.push(el); } });
        g.extra = ps.slice(n); g.para = ps.length > 0;
        ch.forEach(function (el) { el.dispatchEvent(new Event('input', { bubbles: true })); });
        if (saveXL() && !ch.length) flash();
      }
      function edited(g) { g.dirty = true; g.raw = null; mirror(g); fit(g); commit(g); }
      /* 예전 방식으로 저장된 줄 잇기. 칸이 넘쳐 잘린 줄은 한 문단으로 잇고, 일부러 바꾼 줄은 그대로 둔다.
         - 윗줄에 아랫줄 첫 낱말이 지금 너비에서도 들어가지 않으면 잘린 줄이다.
         - 쓴 기기나 화면 너비가 지금과 다르면 그 답의 가장 긴 줄을 그때의 칸 너비로 본다: 윗줄에 다음 낱말을 붙이면 그보다 길어지고
           윗줄이 문장 끝(. ! ? … : ;)이 아니면 잘린 줄이다. 그렇게 잘린 줄이 하나라도 있는 답에서는 문장 끝에서 꽉 찬 줄도 잇는다.
         - 너무 짧은 줄(240px 미만, 가장 좁은 핸드폰 칸보다 짧음)은 잘린 줄로 보지 않는다. */
      function unwrap(g) {
        var r = g.raw, W = g.w.getBoundingClientRect().width - 8;
        if (!r || g.dirty) { g.raw = null; return; }
        if (!(W > 60)) return;                     /* 지금은 화면에 없다: 다시 보일 때 잇는다 */
        g.raw = null;
        var cs = window.getComputedStyle(g.t), END = /[.!?…:;]["'”“»«)\]]*$/;
        var mg = 240, soft = [], full = [], strong = false, out = r[0], i, a, b, x, f;
        if (!cv) cv = document.createElement('canvas').getContext('2d');
        cv.font = [cs.fontStyle, cs.fontWeight, cs.fontSize, cs.fontFamily].join(' ');
        r.forEach(function (v) { mg = Math.max(mg, cv.measureText(v.replace(/\s+$/, '')).width); });
        for (i = 1; i < r.length; i++) {
          a = r[i - 1].replace(/\s+$/, ''); b = r[i].replace(/^\s+/, '');
          if (!a || !b) { soft.push(false); full.push(false); continue; }
          x = cv.measureText(a + ' ' + b.split(/\s+/)[0]).width; f = x > mg - 1;
          soft.push(x > W - 3 || (f && !END.test(a))); full.push(f);
          if (f && !END.test(a)) strong = true;
        }
        for (i = 1; i < r.length; i++) {
          if (soft[i - 1] || (strong && full[i - 1])) out = out.replace(/\s+$/, '') + ' ' + r[i].replace(/^\s+/, '');
          else out += '\n' + r[i];
        }
        if (out !== g.t.value) { g.t.value = out; mirror(g); fit(g); }
      }
      /* 박스가 화면에 보이고 글꼴이 준비된 뒤에 잇는다 (너비를 재야 하므로) */
      function later(g) {
        if (g.wait || !g.raw || !(g.w.getBoundingClientRect().width > 60)) return;
        g.wait = true;
        var done = false, run = function () { if (done) return; done = true; g.wait = false; try { unwrap(g); } catch (e) { g.raw = null; } };
        try {
          var cs = window.getComputedStyle(g.t), f = [cs.fontStyle, cs.fontWeight, cs.fontSize, cs.fontFamily].join(' ');
          if (document.fonts && document.fonts.load) document.fonts.load(f, g.t.value).then(run, run); else run();
        } catch (e) { run(); }
        setTimeout(run, 2500);
      }
      function build(g) {
        var first = g.lines[0], n = g.lines.length, cs = window.getComputedStyle(first), cl = window.getComputedStyle(g.lines[n - 1]);
        var h = parseFloat(cs.height), w = document.createElement('div'), t = document.createElement('textarea'), m = document.createElement('div'), lab, vals;
        if (!(h > 0)) h = 32;
        w.className = 'soda-xw'; t.className = 'soda-xt'; m.className = 'soda-xm'; m.setAttribute('aria-hidden', 'true');
        w.style.setProperty('--xl-min', Math.round(h * n) + 'px');
        w.style.setProperty('--xl-rows', String(n)); g.p.style.setProperty('--xl-rows', String(n));
        w.style.margin = [cs.marginTop, cs.marginRight, cl.marginBottom, cs.marginLeft].join(' ');
        t.rows = 1;
        ['lang', 'autocomplete', 'autocapitalize', 'autocorrect', 'inputmode', 'enterkeyhint', 'placeholder', 'spellcheck'].forEach(function (a) { var v = first.getAttribute(a); if (v !== null) t.setAttribute(a, v); });
        if (!t.hasAttribute('lang')) t.setAttribute('lang', 'de');
        if (!t.hasAttribute('autocomplete')) t.setAttribute('autocomplete', 'off');
        if (!t.hasAttribute('spellcheck')) t.setAttribute('spellcheck', 'false');
        lab = first.getAttribute('aria-label') || '답 쓰기'; if (n > 1) lab = lab.replace(/\s*\d+$/, '');
        t.setAttribute('aria-label', lab);
        if (first.disabled) t.disabled = true;
        if (first.readOnly) t.readOnly = true;
        g.mt = document.createTextNode('');
        m.appendChild(g.mt); w.appendChild(t); w.appendChild(m);
        g.w = w; g.t = t; g.m = m; w.__sodaG = g;
        vals = g.lines.map(function (el) { return el.value; }).concat(g.extra);
        while (vals.length && !vals[vals.length - 1].trim()) vals.pop();
        while (vals.length && !vals[0].trim()) vals.shift();
        t.value = vals.join('\n');
        if (!g.para && vals.length > 1) g.raw = vals;
        mirror(g);
        t.addEventListener('input', function () { edited(g); });
        g.p.insertBefore(w, first);
        g.lines.forEach(function (el) { el.classList.add('soda-ml'); });
      }
      function undo(g) {
        try { if (g.w && g.w.parentNode) g.w.parentNode.removeChild(g.w); } catch (e) {}
        g.lines.forEach(function (el) { el.classList.remove('soda-ml'); });
        g.p.classList.remove('soda-xon'); g.w = g.t = g.m = null; g.raw = null;
      }
      parents.forEach(function (p, i) {
        var g = { i: i, p: p, lines: Array.prototype.filter.call(p.children, isLine), extra: Array.isArray(saved[i]) ? saved[i].map(String) : [], para: !!flagged[i], raw: null, dirty: false, wait: false, w: null };
        groups.push(g);
        try { build(g); } catch (e) { undo(g); }
      });
      /* 박스 너비가 바뀌거나(창 크기, 글씨 크기) 학습지가 처음 화면에 나올 때 높이를 다시 맞추고, 예전 방식 답을 잇는다 */
      var live = groups.filter(function (g) { return !!g.w; });
      function all() { live.forEach(function (g) { if (!g.w) return; fit(g); if (g.raw) later(g); }); }
      try {
        var ro = new ResizeObserver(function (es) {
          es.forEach(function (e) { var g = e.target.__sodaG; if (!g || !g.w) return; fit(g); if (g.raw) later(g); });
        });
        live.forEach(function (g) { ro.observe(g.w); });
      } catch (e) {
        window.addEventListener('resize', all); A.addEventListener('focusin', all); all();
      }
      /* 「답안 지우기」: 챕터가 입력 칸을 비운 뒤(확인을 누른 경우)에 박스와 추가로 저장한 문단도 비운다 */
      function anyOrig() { return groups.some(function (g) { return g.lines.some(function (el) { return !!el.value; }); }); }
      var clr = document.getElementById('abClear');
      if (clr) {
        document.addEventListener('click', function (e) { var x = e.target; if (x && x.closest && x.closest('#abClear')) was = anyOrig(); }, true);
        clr.addEventListener('click', function () {
          var w0 = was; was = false;
          setTimeout(function () {
            if (!w0 || anyOrig()) return;
            groups.forEach(function (g) { g.extra = []; g.para = false; g.raw = null; g.dirty = false; if (g.w) { g.t.value = ''; mirror(g); fit(g); } });
            keep = {}; lastXL = null;
            try { localStorage.removeItem(KEY); } catch (e) {}
          }, 0);
        });
      }
    }
    if (document.readyState === 'complete') init(); else window.addEventListener('load', init);
  }
  /* Arbeitsblatt 「내 이야기」: 학생이 자기가 말한 문장을 적는 텍스트 박스 (챕터 안에서 실행).
     - Teil 1 핵심 문형마다 있는 「내 이야기」 단계(.a5-step, 제목이 「내 이야기」)의 안내 상자(.a5-me) 맨 아래에 박스를 하나씩 넣는다.
       Teil 2의 2회전은 학습지를 보지 않고 말하는 활동이라 넣지 않는다.
     - 박스 높이는 박스 안에 깔아 둔 보이지 않는 같은 글(.soda-me-m)이 정한다. 글이 길어지면 박스가 아래로 커진다.
     - 쓴 글은 localStorage 'soda-me|<학습지 머리말>|<제목>'에 {박스 번호: 글}로 저장한다. 챕터의 답안 저장값과 섞지 않으며,
       학습 포탈 동기화(sync.js)가 이 값도 서버에 올린다.
     - 「답안 지우기」에서 확인을 누르면 이 박스들도 비운다.
     - Teil 1 안내의 「쓰는 칸은 없습니다.」는 화면에서 숨긴다. 인쇄에서는 글을 적은 박스가 하나도 없을 때만 그대로 찍는다.
     - 인쇄: 글을 쓴 박스만 글을 찍고 빈 박스는 찍지 않는다. 빈 학습지의 인쇄 배치는 그대로다. */
  function sodaMe() {
    if (window.__sodaMe) return; window.__sodaMe = 1;
    function init() {
      var A = document.getElementById('v-arb'); if (!A || A.querySelector('.soda-me')) return;
      var mes = [];
      Array.prototype.forEach.call(A.querySelectorAll('.a5-step'), function (st) {
        var h = st.querySelector('.a5-step-h'), me = st.querySelector('.a5-me'), t = '';
        if (!h || !me) return;
        Array.prototype.forEach.call(h.childNodes, function (n) { if (n.nodeType === 3) t += n.data; });
        if (/^\s*내\s*이야기\s*$/.test(t)) mes.push(me);
      });
      if (!mes.length) return;
      var ey = A.querySelector('.tp-eyebrow'), hh = A.querySelector('.tp-h');
      var KEY = 'soda-me|' + (ey ? ey.textContent : '').replace(/\s+/g, ' ').trim() + '|' + (hh ? hh.textContent : '').replace(/\s+/g, ' ').trim();
      var badge = document.getElementById('saveBadge'), bt, boxes = [], keep = {}, saved = null, last = null;
      try { last = localStorage.getItem(KEY); saved = JSON.parse(last || '{}'); } catch (e) {}
      if (!saved || typeof saved !== 'object' || Array.isArray(saved)) saved = {};
      /* 지금 화면에 없는 번호의 값은 건드리지 않고 그대로 둔다 */
      Object.keys(saved).forEach(function (k) { if (!(/^\d+$/.test(k) && +k < mes.length)) keep[k] = saved[k]; });
      function flash() { if (!badge) return; badge.classList.add('show'); clearTimeout(bt); bt = setTimeout(function () { badge.classList.remove('show'); }, 1200); }
      /* 끝에 폭 없는 글자를 하나 붙여 마지막 빈 줄도 높이를 갖게 한다 */
      function mirror(b) { var v = b.t.value; b.mt.data = v + String.fromCharCode(8203); b.el.classList.toggle('has', !!v.trim()); }
      function flag() { A.classList.toggle('soda-me-any', boxes.some(function (b) { return !!b.t.value.trim(); })); }
      /* 브라우저 차이로 입력 칸의 글이 더 길게 나오면 그만큼 박스를 더 키운다 */
      function fit(b) {
        var t = b.t;
        if (b.w.style.minHeight) b.w.style.minHeight = '';
        if (t.scrollHeight > t.clientHeight + 1) b.w.style.minHeight = (t.scrollHeight + (b.w.offsetHeight - b.w.clientHeight)) + 'px';
        if (t.scrollTop) t.scrollTop = 0;
      }
      function save(quiet) {
        var d = {}, k, s;
        for (k in keep) if (Object.prototype.hasOwnProperty.call(keep, k)) d[k] = keep[k];
        boxes.forEach(function (b, i) { if (b.t.value.trim()) d[i] = b.t.value; });
        s = Object.keys(d).length ? JSON.stringify(d) : null;
        if (s === last) return;
        last = s;
        try { if (s === null) localStorage.removeItem(KEY); else localStorage.setItem(KEY, s); } catch (e) {}
        if (!quiet) flash();
      }
      mes.forEach(function (me, i) {
        var el = document.createElement('div'), lab = document.createElement('label'), w = document.createElement('div');
        var t = document.createElement('textarea'), m = document.createElement('div');
        var b = { el: el, w: w, t: t, mt: document.createTextNode('') };
        el.className = 'soda-me'; lab.className = 'soda-me-l'; w.className = 'soda-me-w'; t.className = 'soda-me-t'; m.className = 'soda-me-m';
        t.id = 'soda-me-t' + i; lab.htmlFor = t.id; lab.textContent = '내 문장 적기';
        m.setAttribute('aria-hidden', 'true');
        t.rows = 3;
        t.setAttribute('lang', 'de');
        t.setAttribute('autocomplete', 'off');
        t.setAttribute('autocapitalize', 'sentences');
        t.setAttribute('spellcheck', 'false');
        t.setAttribute('placeholder', '내가 말한 문장을 적습니다.');
        t.value = typeof saved[i] === 'string' ? saved[i] : '';
        m.appendChild(b.mt); w.appendChild(t); w.appendChild(m); el.appendChild(lab); el.appendChild(w);
        me.appendChild(el);
        w.__sodaMe = b; boxes.push(b);
        mirror(b);
        t.addEventListener('input', function () { mirror(b); flag(); fit(b); save(); });
      });
      flag();
      /* Teil 1 안내의 「쓰는 칸은 없습니다.」: 화면에서는 숨기고, 인쇄에서는 글을 적은 박스가 없을 때만 찍는다 */
      try {
        var S = '쓰는 칸은 없습니다.';
        Array.prototype.forEach.call(A.querySelectorAll('[data-a5="t1"] .a5-intro'), function (p) {
          Array.prototype.slice.call(p.childNodes).forEach(function (n) {
            var i = n.nodeType === 3 ? n.data.indexOf(S) : -1, mid, sp;
            if (i < 0) return;
            if (i > 0 && /\s/.test(n.data.charAt(i - 1))) i--;
            mid = n.splitText(i);
            mid.splitText(mid.data.indexOf(S) + S.length);
            sp = document.createElement('span'); sp.className = 'soda-me-o';
            p.insertBefore(sp, mid); sp.appendChild(mid);
          });
        });
      } catch (e) {}
      /* 박스 너비가 바뀌면(창 크기, 글씨 크기) 높이를 다시 맞춘다 */
      try {
        var ro = new ResizeObserver(function (es) { es.forEach(function (e) { var b = e.target.__sodaMe; if (b) fit(b); }); });
        boxes.forEach(function (b) { ro.observe(b.w); });
      } catch (e) {
        window.addEventListener('resize', function () { boxes.forEach(fit); });
      }
      /* 「답안 지우기」: 챕터가 띄우는 확인 창에서 확인을 누른 경우에만 이 박스들도 비운다 */
      if (document.getElementById('abClear')) document.addEventListener('click', function (e) {
        var x = e.target, orig = window.confirm, done = false;
        if (!(x && x.closest && x.closest('#abClear')) || typeof orig !== 'function') return;
        function back() { if (done) return; done = true; if (window.confirm === ask) window.confirm = orig; }
        function ask() {
          back();
          var ok = orig.apply(window, arguments);
          if (ok) setTimeout(function () { boxes.forEach(function (b) { b.t.value = ''; mirror(b); fit(b); }); flag(); keep = {}; save(true); }, 0);
          return ok;
        }
        window.confirm = ask;
        setTimeout(back, 0);
      }, true);
    }
    if (document.readyState === 'complete') init(); else window.addEventListener('load', init);
  }
  /* 「내 이야기」 박스: 화면에서는 학습지의 적는 박스(.a5-box)와 같은 모양. 인쇄에서는 글을 쓴 박스만 글을 찍는다 */
  var ME_CSS = [
    '#v-arb .ab5 .soda-me-o{display:none}',
    '#v-arb .ab5 .soda-me{margin-top:10px;padding-top:10px;border-top:1px dashed var(--sand,#DECDB0)}',
    '#v-arb .ab5 .soda-me-l{display:block;margin:0 0 5px;font-size:13px;font-weight:700;line-height:1.4;color:var(--ink-2,#4A5570);cursor:text}',
    '#v-arb .ab5 .soda-me-w{display:block;position:relative;min-width:0;border:1.5px solid var(--sand,#DECDB0);border-radius:10px;background:#fff;font-family:var(--serif,Georgia,serif);font-size:16.5px;font-weight:600;line-height:1.6;color:var(--ochre-ink,#85571F);transition:border-color .15s,box-shadow .15s}',
    '#v-arb .ab5 .soda-me-w:hover{border-color:#C7B38F}',
    '#v-arb .ab5 .soda-me-w:focus-within{border-color:var(--ochre,#B87830);box-shadow:0 0 0 3px rgba(184,120,48,.16)}',
    '#v-arb .ab5 .soda-me-w>.soda-me-t,#v-arb .ab5 .soda-me-w>.soda-me-m{box-sizing:border-box;min-width:0;margin:0;padding:8px 12px;border:0;font:inherit;letter-spacing:normal;color:inherit;white-space:pre-wrap;overflow-wrap:anywhere;word-break:normal;text-align:left;text-indent:0;text-transform:none;-webkit-hyphens:manual!important;hyphens:manual!important}',
    '#v-arb .ab5 .soda-me-w>.soda-me-t{display:block;position:absolute;left:0;top:0;width:100%;height:100%;resize:none;overflow:hidden;background:transparent;outline:0;border-radius:9px;box-shadow:none;-webkit-appearance:none;appearance:none}',
    '#v-arb .ab5 .soda-me-w>.soda-me-t::placeholder{font-family:var(--sans,sans-serif);font-size:.88em;font-weight:500;color:#9C9483;opacity:1}',
    '#v-arb .ab5 .soda-me-w>.soda-me-m{display:block;visibility:hidden;pointer-events:none;-webkit-user-select:none;user-select:none;min-height:calc(4.8em + 16px)}',
    '@media print{#v-arb:not(.soda-me-any) .ab5 .soda-me-o{display:inline}#v-arb .ab5 .soda-me:not(.has){display:none!important}#v-arb .ab5 .soda-me{margin-top:4pt;padding-top:4pt;break-inside:avoid}#v-arb .ab5 .soda-me-l{margin:0 0 1pt;font-size:8.5pt;color:var(--ink-3,#626C80)}#v-arb .ab5 .soda-me-w{border:0;border-radius:0;box-shadow:none;background:none;font-size:10.5pt;line-height:1.5}#v-arb .ab5 .soda-me-w>.soda-me-t{display:none}#v-arb .ab5 .soda-me-w>.soda-me-m{visibility:visible;padding:0 2pt;min-height:0}}'
  ].join('\n');
  /* Übungen 「문장 만들기」(text-input 문항): 낱말 카드를 정답 순서와 다르게 섞고, 문장 첫머리와 절 경계를 알려 주는 표시를 없앤다 (챕터 안에서 실행).
     - 챕터 데이터(window.EXERCISE_DATA)가 들어오는 순간, text-input 문항의 words(' / '로 나눈 카드)를 고친다.
       카드는 보여 주기만 하고 답은 학생이 직접 쓰는 글이라, 저장된 답·제출 내용·진행률에는 영향이 없다.
     - 섞는 순서는 원래 카드 글자로 정하므로 언제, 어느 기기에서 열어도 같다. 수업에서 같은 화면을 보며 이야기할 수 있다.
     - 정답 순서: 문항에 ord(데이터 카드 번호를 정답 순서로 늘어놓은 배열)가 있으면 그것을, 없으면 데이터의 카드 순서를 정답 순서로 본다.
       원래부터 섞여 있던 문항은 챕터 데이터에 ord 를 넣어 두었다 (2026-12, A2·B1·B2 600문항 중 453문항).
     - 섞는 기준(앞의 것이 우선이고, 맞출 수 없는 짧은 문항만 뒤 기준으로 물러선다):
       ① 어떤 카드도 정답 자리에 두지 않는다
       ② 원래 대문자로 시작하던 카드를 맨 앞에 두지 않는다 (정답 문장의 첫 카드인 경우가 많다)
       ③ 정답에서 이웃한 두 카드를 앞뒤 어느 순서로도 이웃하게 두지 않는다
     - 카드 글자:
       · 문장 첫 카드의 대문자를 소문자로 바꾼다 (Meine Wohnung → meine Wohnung, Wenn → wenn). 첫 낱말이 아래 LOW 목록
         (관사·대명사·전치사·접속사·부사·수사·조동사처럼 명사가 아닌 낱말)에 있을 때만 바꾼다.
         명사·이름(Lena, Kinder), 존칭이 될 수 있는 Sie·Ihr·Ihnen, 명사로도 쓰이는 낱말(Morgen·Recht·Weg·Mal·Bitte 등)은 대문자 그대로 둔다.
       · 카드에 붙은 쉼표를 뗀다 (nicht, → nicht). 2,5처럼 숫자 사이의 쉼표는 그대로 둔다.
     - 쉼표만 있던 카드는 뺀다. */
  function sodaMix() {
    if (window.__sodaMix) return; window.__sodaMix = 1;
    var done = typeof WeakSet === 'function' ? new WeakSet() : null, LOW = {};
    ('der die das den dem des ein eine einen einem einer eines kein keine keinen keinem keiner keines '
      + 'mein meine meinen meinem meiner meines dein deine deinen deinem deiner deines sein seine seinen seinem seiner seines '
      + 'unser unsere unseren unserem unserer unseres euer eure euren eurem eurer eures '
      + 'ich du er es wir mich mir dich dir ihm ihn uns euch sich man jemand niemand etwas nichts alles alle allen aller '
      + 'dies diese dieser dieses diesem diesen jene jener jenes jenem jenen solche solcher solches solchem solchen welche welcher welches welchem welchen '
      + 'jede jeder jedes jedem jeden manche mancher manches manchem manchen viele vielen vieles viel mehr wenige wenigen weniger wenig '
      + 'einige einigen einiges mehrere mehreren beide beiden beides andere anderen anderes anderer anderem '
      + 'zwei drei vier fünf sechs sieben acht neun zehn elf zwölf '
      + 'wer wen wem wessen was wo woher wohin wann warum wieso weshalb weswegen wozu womit wofür worüber worauf woran wovon wodurch worin wobei wie '
      + 'ab an am ans auf aufs aus bei beim bis durch durchs für fürs gegen hinter in im ins mit nach neben ohne seit statt anstatt trotz '
      + 'über übers um ums unter von vom vor während wegen zu zum zur zwischen außer gegenüber innerhalb außerhalb '
      + 'und oder aber denn sondern wenn weil dass ob als obwohl obgleich nachdem bevor ehe damit sodass so falls sofern solange sobald indem je desto umso zumal '
      + 'heute gestern vorgestern übermorgen heutzutage jetzt nun bald gerade eben schon noch erst bereits inzwischen mittlerweile seitdem vorher nachher damals früher später '
      + 'zuerst zunächst dann danach anschließend schließlich endlich zuletzt oft manchmal immer nie niemals selten meistens häufig ständig '
      + 'hier dort da dorthin draußen drinnen oben unten überall nirgends '
      + 'leider hoffentlich vielleicht wahrscheinlich natürlich eigentlich tatsächlich wirklich sogar nur auch besonders zumindest wenigstens '
      + 'deshalb deswegen darum daher trotzdem dennoch jedoch allerdings außerdem zudem ebenfalls also somit folglich stattdessen übrigens ansonsten sonst '
      + 'dabei dadurch dafür dagegen daneben darauf daraus darin darüber davon dazu daran '
      + 'gern gerne lieber sehr ziemlich kaum fast etwa ungefähr genau ganz einmal zusammen gemeinsam allein wieder selbst zwar entweder weder sowohl nicht '
      + 'morgens mittags abends nachts montags dienstags mittwochs donnerstags freitags samstags sonntags täglich '
      + 'irgendwann irgendwo plötzlich sofort neulich kürzlich insgesamt bisher bislang künftig zuvor anfangs einerseits andererseits '
      + 'letzte letzten letztes letzter nächste nächsten nächstes nächster '
      + 'bin bist ist sind seid war warst waren wart wäre wärst wären wärt sei seien habe hast hat haben habt hatte hattest hatten hattet hätte hättest hätten hättet '
      + 'werde wirst wird werden werdet wurde wurdest wurden würde würdest würden würdet '
      + 'kann kannst können könnt konnte konntest konnten könnte könntest könnten könntet muss musst müssen müsst musste mussten müsste müsstest müssten '
      + 'darf darfst dürfen dürft durfte durften dürfte dürften soll sollst sollen sollt sollte solltest sollten will willst wollen wollt wollte wolltest wollten '
      + 'mag magst mögen mochte möchte möchtest möchten möchtet gibt gab geht gehst kommt kommst weißt kennst hilft hilfst brauchst findest glaubst meinst denkst '
      + 'siehst nimmst gibst fährst liest isst trinkst spielst arbeitest wohnst lernst sprichst bringst komm geh gib nimm hilf lies sag lass lasst lassen kommen '
      + 'doch vorhin vorerst mitten notfalls egal laut erschöpft rückblickend südlich nördlich östlich westlich '
      + 'zwanzig dreißig vierzig fünfzig sechzig siebzig achtzig neunzig hundert tausend '
      + 'derjenige diejenige dasjenige diejenigen denjenigen demjenigen derjenigen desjenigen sämtliche sämtlichen sämtlicher sämtliches '
      + 'angesichts aufgrund anhand mithilfe zufolge gemäß bezüglich hinsichtlich entlang jenseits oberhalb unterhalb '
      + 'überraschenderweise glücklicherweise normalerweise möglicherweise interessanterweise erstaunlicherweise beispielsweise '
      + 'offensichtlich offenbar anscheinend vermutlich sicherlich zweifellos letztlich letztendlich grundsätzlich '
      + 'dementsprechend demnach infolgedessen hingegen unterdessen währenddessen zunehmend immerhin ohnehin sowieso jedenfalls '
      + 'keinesfalls keineswegs überhaupt eher jemals ebenso genauso gleichzeitig zugleich irgendwie nirgendwo'
    ).split(' ').forEach(function (x) { LOW[x] = 1; });
    function seed(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
    function rnd(a) {
      return function () {
        a = (a + 0x6D2B79F5) | 0;
        var t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    }
    function upper(w) { var c = String(w).replace(/^[^0-9A-Za-zÀ-ɏ]+/, '').charAt(0); return !!c && c !== c.toLowerCase(); }
    /* 카드 글자 고치기: 숫자 사이가 아닌 쉼표를 떼고, 명사가 아닌 첫 낱말의 대문자를 소문자로 바꾼다 */
    function norm(w) {
      var s = String(w).replace(/,/g, function (m, i, all) { return /\d/.test(all.charAt(i - 1)) && /\d/.test(all.charAt(i + 1)) ? m : ''; });
      s = s.replace(/\s{2,}/g, ' ').replace(/^\s+|\s+$/g, '');
      var m = /[A-Za-zÀ-ɏ]+/.exec(s);
      /* 따옴표 등으로 시작하는 카드(직접 인용의 첫 낱말일 수 있음)는 건드리지 않는다 */
      if (m && m.index === 0 && m[0].charAt(0) !== m[0].charAt(0).toLowerCase() && LOW[m[0].toLowerCase()]) s = m[0].charAt(0).toLowerCase() + s.slice(1);
      return s;
    }
    /* s: 데이터의 카드(' / '로 나눔), ord: 정답 순서(데이터 카드 번호를 정답 순서로 늘어놓은 배열, 있을 때만).
       ord 가 있으면 정답 순서를 기준으로, 없으면 데이터 순서를 정답 순서로 보고 ①②③ 기준을 맞춘다.
       쉼표만 있던 카드처럼 고친 뒤 빈 카드는 섞기 전에 뺀다. */
    function mix(s, ord) {
      var raw = s.split(' / '), m = raw.length, R = rnd(seed(s)), order = null, seen = {}, i, k, t, x;
      if (Array.isArray(ord) && ord.length === m) {
        order = [];
        for (i = 0; i < m; i++) { x = ord[i]; if (typeof x !== 'number' || x !== Math.floor(x) || x < 0 || x >= m || seen[x]) { order = null; break; } seen[x] = 1; order.push(x); }
      }
      if (!order) { order = []; for (i = 0; i < m; i++) order.push(i); }
      var a = [], A = [];
      order.forEach(function (j) { var tx = norm(raw[j]); if (tx !== '') { a.push(raw[j]); A.push(tx); } });
      var n = a.length, near = {}, low = false, best = null, bl = 9, idx = [];
      if (n < 2) return A.join(' / ');
      /* 비교는 학생이 보는 글자(A: 소문자·쉼표를 고친 카드)로 한다. ②만 원래 글자(a)의 대문자를 본다 */
      for (i = 0; i < n; i++) { idx.push(i); if (!upper(a[i])) low = true; }
      for (i = 0; i < n - 1; i++) { near[A[i] + '\n' + A[i + 1]] |= 1; near[A[i + 1] + '\n' + A[i]] |= 2; }
      var ref = A.join(' / ');
      /* 0: ①②③ 모두, 1: ①② + 정답 순서대로 이웃한 두 카드만 피함, 2: ①②, 3: ①③(정방향), 4: ①, 5: 정답 순서와 다르기만 */
      function level(q) {
        var fix = false, cap = low && upper(a[q[0]]), fw = false, bw = false, y;
        for (y = 0; y < n; y++) if (A[q[y]] === A[y]) { fix = true; break; }
        for (y = 0; y < n - 1; y++) { var p = near[A[q[y]] + '\n' + A[q[y + 1]]] || 0; if (p & 1) fw = true; if (p & 2) bw = true; }
        if (!fix && !cap && !fw && !bw) return 0;
        if (!fix && !cap && !fw) return 1;
        if (!fix && !cap) return 2;
        if (!fix && !fw) return 3;
        if (!fix) return 4;
        return q.map(function (z) { return A[z]; }).join(' / ') !== ref ? 5 : 9;
      }
      for (k = 0; k < 4000 && bl > 0; k++) {
        var q = idx.slice();
        for (i = n - 1; i > 0; i--) { var j = Math.floor(R() * (i + 1)); t = q[i]; q[i] = q[j]; q[j] = t; }
        var l = level(q);
        if (l < bl) { bl = l; best = q; }
      }
      return (best && bl < 9 ? best : idx).map(function (z) { return A[z]; }).join(' / ');
    }
    function fix(D) {
      try {
        ((D && D.sections) || []).forEach(function (sec) {
          if (!sec || !Array.isArray(sec.questions) || !(sec.type === 'text-input' || /satz/i.test(sec.id || ''))) return;
          sec.questions.forEach(function (q) {
            if (!q || typeof q !== 'object' || typeof q.words !== 'string' || q.words.indexOf(' / ') < 0) return;
            if (done) { if (done.has(q)) return; done.add(q); }
            q.words = mix(q.words, q.ord);
          });
        });
      } catch (e) {}
      return D;
    }
    window.__sodaMixWords = mix;
    try {
      var cur = window.EXERCISE_DATA;
      if (cur !== undefined) fix(cur);
      Object.defineProperty(window, 'EXERCISE_DATA', {
        configurable: true, enumerable: true,
        get: function () { return cur; },
        set: function (v) { cur = fix(v); }
      });
    } catch (e) {}
  }
  var MIX_INJECT = '<script>(' + sodaMix.toString() + ')();<\/script>';
  /* Arbeitsblatt 텍스트 박스: 화면에서는 테두리가 있는 박스. 인쇄에서는 손으로 쓰는 줄 배치를 그대로 두고 쓴 글만 줄 위에 찍는다 */
  var XL_CSS = [
    '#v-arb .soda-ml{display:none!important}',
    '#v-arb .soda-xw{display:block;position:relative;flex:1 1 100%;min-width:0;max-width:100%;min-height:var(--xl-min,38px);border:1px solid #CFC8B6;border-radius:8px;background:#fff;font-family:var(--serif,Georgia,serif);font-size:10.5pt;font-weight:600;line-height:1.6;color:var(--ochre-ink,#85571F);transition:border-color .15s,box-shadow .15s}',
    '#v-arb .soda-xw:hover{border-color:#A9A08B}',
    '#v-arb .soda-xw:focus-within{border-color:var(--ochre,#B87830);box-shadow:0 0 0 3px rgba(184,120,48,.16)}',
    '#v-arb .soda-xw > .soda-xt,#v-arb .soda-xw > .soda-xm{box-sizing:border-box;min-width:0;margin:0;padding:7px 10px;border:0;font:inherit;letter-spacing:normal;color:inherit;white-space:pre-wrap;overflow-wrap:anywhere;word-break:normal;text-align:left;text-indent:0;text-transform:none}',
    '#v-arb .soda-xw > .soda-xt{display:block;position:absolute;left:0;top:0;width:100%;height:100%;resize:none;overflow:hidden;background:transparent;outline:0;border-radius:7px;box-shadow:none;-webkit-appearance:none;appearance:none}',
    '#v-arb .soda-xw > .soda-xm{visibility:hidden;pointer-events:none;-webkit-user-select:none;user-select:none}',
    '#v-arb .exercise-list > li > .soda-xw{margin-top:5px!important}',
    '#v-arb .speak-write > .soda-xw{margin-top:8px!important}',
    '@media print{#v-arb .soda-xw{border:0!important;border-radius:0!important;box-shadow:none!important;background:none!important;min-height:0!important}#v-arb .soda-xw > .soda-xt{display:none!important}#v-arb .soda-xw > .soda-xm{visibility:visible!important;padding:0 4px!important}#v-arb .soda-xw:not(.xl-has) > .soda-xm{display:none!important}#v-arb .struktur-page .exercise-list > li > .soda-xw{grid-column:1 / -1!important;grid-row:2!important;align-self:stretch!important;margin:0 0 0 30px!important;min-height:18px!important;z-index:1}#v-arb .struktur-page .exercise-list > li > .soda-xw > .soda-xm{line-height:8.2mm!important}#v-arb .struktur-page .exercise-list > li.soda-xon{min-height:auto!important}#v-arb .speak-write{display:grid;grid-template-columns:minmax(0,1fr);grid-template-rows:repeat(var(--xl-rows,3),28px) auto}#v-arb .speak-write > input.soda-ml{display:block!important;grid-column:1;color:transparent!important;-webkit-text-fill-color:transparent!important}#v-arb .speak-write > input.soda-ml:nth-of-type(1){grid-row:1}#v-arb .speak-write > input.soda-ml:nth-of-type(2){grid-row:2}#v-arb .speak-write > input.soda-ml:nth-of-type(3){grid-row:3}#v-arb .speak-write > input.soda-ml:nth-of-type(4){grid-row:4}#v-arb .speak-write > input.soda-ml:nth-of-type(5){grid-row:5}#v-arb .speak-write > input.soda-ml:nth-of-type(6){grid-row:6}#v-arb .speak-write > .soda-xw{grid-column:1;grid-row:1 / -1;align-self:start;margin:-1px 0 0!important;z-index:1}#v-arb .speak-write > .soda-xw > .soda-xm{line-height:28px!important}#v-arb .speak-write > .soda-xw::after{content:"";position:absolute;left:0;right:0;top:calc(28px * var(--xl-rows,3) + 1px);bottom:-1px;background-image:linear-gradient(to bottom,transparent calc(100% - 1px),#D9D3C3 calc(100% - 1px));background-size:100% 28px}}'
  ].join('\n');

  var DEV_CSS = [
    '.topnav{transition:transform .25s ease}',
    '#v-exp .ex-bar,#v-arb .ab-tools,.section-nav{transition:top .25s ease}',
    'html.soda-nav-hidden #v-exp .ex-bar,html.soda-nav-hidden #v-arb .ab-tools,html.soda-nav-hidden .section-nav{top:0!important}',
    'html.soda-nav-hidden .topnav{transform:translateY(-100%)}',
    'html.soda-arb-flow .topnav,html.soda-arb-flow #v-arb .ab-tools{position:relative!important;top:auto!important;transform:none!important;transition:none!important}',
    XL_CSS,
    ME_CSS,
    'html[data-device="pc"] #col{max-width:1080px!important}',
    '.rail,.scrim,[data-action="menu"]{display:none!important}',
    '.ex-layout{display:block!important}',
    '@media screen{html[data-device="pc"] #v-arb .paper,html[data-device="pc"] #v-arb .ab-tools-in{max-width:1080px!important}}',
    /* Übungen 폭도 컴퓨터 화면에서 Explikation 과 같은 1080px 로 넓힌다. 칸 폭이 인라인 스타일(max-width 760px·800px)이라 그 칸을 골라 바꾼다.
       800px 칸(본문·표지)은 좌우 안쪽 여백 20px 가 있어 1120px 로 두면 안쪽 폭이 1080px 가 된다 */
    '@media screen{html[data-device="pc"] #v-ueb [style*="max-width: 760px"]{max-width:1080px!important}html[data-device="pc"] #v-ueb [style*="max-width: 800px"]{max-width:1120px!important}}',
    'html[data-device="phone"] .plan-grid{grid-template-columns:1fr!important}',
    'html[data-device="phone"] [style*="padding: 32px 20px 48px"]{padding:14px 12px 40px!important}',
    'html[data-device="phone"] [style*="padding: 22px 28px 28px"]{padding:20px 16px 26px!important}',
    'html[data-device="phone"] [style*="padding: 30px 28px 0"]{padding:24px 16px 0!important}',
    'html[data-device="phone"] .tp-h{font-size:clamp(30px,9vw,38px)!important;line-height:1.12!important}'
  ].join('\n');
  var DEV_INJECT = '<style data-soda-device>' + DEV_CSS + '</style><script>(function(){var r=document.documentElement;'
    + 'function dev(){var w=window.innerWidth,sh=Math.min(screen.width||w,screen.height||w),t=!!(window.matchMedia&&matchMedia("(pointer:coarse)").matches);return(w<=640||(t&&sh<=500))?"phone":"pc";}'
    + 'function set(){var d=dev();if(r.getAttribute("data-device")!==d)r.setAttribute("data-device",d);}'
    + 'set();addEventListener("resize",set);addEventListener("orientationchange",set);})();' + '<\/script>'
    + '<script>(' + chapterNav.toString() + ')();(' + sodaXL.toString() + ')();(' + sodaMe.toString() + ')();' + '<\/script>';
  /* 인쇄: Explikation 은 제목(독일어 부제 포함)과 독일어 원문만 인쇄한다. 화면 글씨 크기 설정과 상관없이 본문 12pt 로 고정한다.
     Arbeitsblatt 는 위쪽 바의 인쇄 버튼만 쓰도록 학습지 안의 「인쇄 / PDF」 버튼을 숨긴다. A4 배치와 적는 줄은 그대로 둔다. */
  var PRINT_CSS = '#v-arb #abPrint{display:none!important}@media print{#v-exp #col>:not(#hero):not(#sec-read),#v-exp #hero>:not(h1):not(.sub),#v-exp #sec-read>:not(.sheet),#v-exp #sec-read .sheet>:not(.para){display:none!important}#v-exp #hero{padding:0 0 10pt!important;margin:0 0 14pt!important;border:0!important}#v-exp #hero h1{font-size:16pt!important;line-height:1.3!important;margin:0!important}#v-exp #hero .sub{font-size:12pt!important;line-height:1.5!important;margin:4pt 0 0!important}#v-exp #sec-read,#v-exp #sec-read .sheet{margin:0!important;padding:0!important;border:0!important;background:none!important}#v-exp #sec-read .para{font-size:12pt!important;line-height:1.8!important;margin:0 0 10pt!important;text-align:justify}#v-exp #sec-read .para .rs{font-size:12pt!important;line-height:1.8!important;background:none!important;text-decoration:none!important}#v-exp #sec-read .para .rs a{font-size:7pt!important;line-height:0!important}}';
  var PRINT_INJECT = '<style data-soda-print>' + PRINT_CSS + '</style><script>(function(){var r=document.documentElement,last=null;'
    + 'function cur(){var p=r.getAttribute("data-page")||"";if(p!=="view")return p;var o=document.querySelector(".view.on");return o?o.id.replace(/^v-/,""):"";}'
    + 'function send(){var v=cur();if(v===last)return;last=v;try{parent.postMessage({soda:"view",view:v},"*");}catch(e){}}'
    + 'new MutationObserver(send).observe(r,{attributes:true,attributeFilter:["data-page"]});'
    + 'document.addEventListener("soda:view",send);addEventListener("load",send);send();})();' + '<\/script>';
  function viewOf(w) {
    var d = w.document, r = d.documentElement, p = r.getAttribute('data-page') || '';
    if (p !== 'view') return p;
    var o = d.querySelector('.view.on');
    return o ? o.id.replace(/^v-/, '') : '';
  }
  /* 학습 포탈 학습 저장(SODA-LERNPORTAL/sync.js): 챕터 본문 안에서 쓴 답안도 위 창의 학습 저장이 서버에 올립니다 */
  var SYNC_INJECT = '<script src="/SODA-LERNPORTAL/sync.js"><\/script>';
  /* Explikation 본문 양쪽 정렬: 원문 단락(핸드폰 화면 포함), 단락 해석, 문장 해석, 해설·표현 설명을 양쪽 정렬한다.
     독일어 낱말은 줄 끝에서 하이픈으로 나누고, 좁은 화면(640px 이하)에서는 한국어도 글자 단위로 줄을 바꿔 낱말 사이가 지나치게 벌어지지 않게 한다. 제목은 그대로 둔다 */
  var JUSTIFY_CSS = '#v-exp .para{text-align:justify!important;text-justify:inter-word}'
    + '#v-exp .para-ko,#v-exp .ko-line,#v-exp .panel p,#v-exp .vl dd{text-align:justify;text-justify:inter-word}'
    + '#v-exp .panel .de,#v-exp .vl dd .de{-webkit-hyphens:auto;hyphens:auto}'
    + '#v-exp .panel p.d{text-align:left}'
    + '@media screen and (max-width:640px){#v-exp .para-ko,#v-exp .ko-line,#v-exp .panel p,#v-exp .vl dd,#v-exp .sec-h p,#v-exp .lead,#v-exp .dist-cap{word-break:normal}}';
  /* ⟪soda-cue⟫ */
  /* Arbeitsblatt 돌아가며 말하기 문항 (2026-12-17, 챕터 안에서 실행). Teil 1 돌아가며 말하기(.a5-cues)와 Teil 3 문법 문항(.a5-gram)을 손본다.
     1) 한 문항을 한 줄에: 번호 · 문항 종류 태그 · 문항(지시문, 문장, 힌트) · 「정답」 버튼을 한 줄에 놓고, 정답은 그 아래에 나온다.
        문항 목록은 두 단으로 나누지 않고 한 단으로 놓는다. 같은 종류가 이어지는 문항은 태그를 묶음 맨 위에 한 번만 보인다. 좁은 화면(640px 이하, 핸드폰)에서는 태그 뒤로 문항이 이어서 흐르고 「정답」은 오른쪽에 둔다.
        문항 글은 틀(.soda-cq 태그+문항, .soda-cx 문항)로 감싸기만 하고 원래 요소는 그대로 옮긴다. 문항 안의 줄바꿈(<br>)은 띄어쓰기로 바꾼다.
        힌트 칸은 글처럼 흘러 줄이 바뀌면 칸도 다음 줄로 이어진다. 좁은 화면에서는 Explikation 처럼 한국어도 글자 단위로 줄을 바꾼다.
     2) 지시문 표현 통일: 문법 용어는 한국어로 쓴다(Perfekt → 현재완료, Präteritum → 과거형, Passiv → 수동, Konjunktiv II → 접속법 2식 …).
        용어를 바꾸면 뒤의 조사(로/으로, 을/를, 은/는, 과/와, 이/가)도 맞춘다. 바꿔 말하기 지시문의 끝은 「…로 바꿉니다」, 이어 말하기는 「이어 말합니다」로 맞춘다.
        힌트(.a5-hint, .a5-kw, .a5-opts)는 괄호 안의 용어와 「 · 」로 나뉜 낱말 중 용어인 것만 바꾼다.
        바꿔 말하기 지시문 끝의 괄호에 정답 낱말이 그대로 들어 있으면 괄호를 뺀다(「단서가 있는 추측으로 바꿉니다(anscheinend).」).
        다만 지시문이 「…로 바꿉니다」로 바꿀 틀을 말하거나 괄호 낱말이 문형 제목에 있을 때만 빼고,
        「장소를 바꿉니다(in Hamburg)」처럼 바꿀 내용을 알려 주는 괄호는 둔다.
        번역·상황 문항의 힌트는 챕터 파일에서 고쳤다: 정답에 쓰는 낱말·동사만 「 · 」로 주고(동사는 원형, 시제·태는 괄호),
        고르기 보기·한국어 설명·이 문형에서 연습하는 표현은 넣지 않는다.
     3) 예전 어순 문항에서 온 키워드 문항: 낱말이 정답 문장의 낱말 그대로이면(동사가 이미 변형됨) 정동사를 원형으로 바꿔 맨 끝에 두고
        분리 전철은 동사에 붙인다(passt … auf → aufpassen). 현재완료·과거형·수동 등은 새로 쓴 키워드 문항처럼 괄호로 적는다.
        문장 구조를 확실히 알 수 없는 문항(쉼표, 부문장, 접속사로 이은 문장, 명령문, 접속법 2식 등)은 동사를 그대로 두고,
        낱말이 정답 순서와 같을 때만 순서를 섞는다. 정답과 다른 정답은 바꾸지 않는다.
     4) 학생용 화면(2026-12-18): 1)의 「정답」 버튼과 정답이 없고 그 자리에 답 쓰는 칸(.soda-aw)이 온다. 2)·3)은 정답 글이 있어야 하므로
        위 창이 챕터 본문을 그리기 전에 sodaCue(Arbeitsblatt 요소)로 먼저 한다(⟪soda-ans⟫ 참고). */
  function sodaCue(PRE) {
    /* PRE: 위 창(index.html)이 학생용 화면을 만들 때 넘기는 Arbeitsblatt 요소. 문항 글 고치기만 하고 끝낸다(아래 pre) */
    if (!PRE) { if (window.__sodaCue) return; window.__sodaCue = 1; }
    var LAT = 'A-Za-zÀ-ÖØ-öø-ÿ';
    function each(l, f) { Array.prototype.forEach.call(l, f); }
    function esc(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
    function low(s) { return String(s).toLowerCase(); }

    /* ───── 1. 문법 용어와 지시문 ───── */
    var TERM = [
      ['Konjunktiv II der Vergangenheit', '접속법 2식 과거'], ['Konjunktiv II Vergangenheit', '접속법 2식 과거'],
      ['Passiv Präteritum', '과거 수동'], ['Präteritum Passiv', '과거 수동'], ['Passiv Perfekt', '현재완료 수동'], ['Perfekt Passiv', '현재완료 수동'],
      ['Plusquamperfekt', '과거완료'], ['Präteritum', '과거형'], ['Perfekt', '현재완료'], ['Präsens', '현재형'],
      ['Futur II', '미래완료'], ['Futur I', '미래형'], ['Futur', '미래형'],
      ['Vorgangspassiv', '수동'], ['Zustandspassiv', '상태 수동'], ['Passiv', '수동'],
      ['Konjunktiv II', '접속법 2식'], ['Konj. II', '접속법 2식'], ['Konj.II', '접속법 2식'],
      ['Konjunktiv I', '접속법 1식'], ['Konj. I', '접속법 1식'], ['Konj.I', '접속법 1식'],
      ['indirekter Rede', '간접화법'], ['indirekte Rede', '간접화법'], ['Imperativ', '명령문']
    ].map(function (t) { return { de: t[0], ko: t[1], re: new RegExp('(^|[^' + LAT + '])' + esc(t[0]) + '(?![' + LAT + '])', 'g') }; });
    /* 괄호 안에서만 쓰는 줄임말 */
    var ABBR = [['Prät.', '과거형'], ['Perf.', '현재완료'], ['Präs.', '현재형'], ['Plusqu.', '과거완료']]
      .map(function (t) { return { ko: t[1], re: new RegExp('(^|[^' + LAT + '])' + esc(t[0]) + '(?![' + LAT + '])', 'g') }; });
    var JO = '(?=으로|로|을|를|은|는|이|가|과|와|의|에|도|만|[^가-힣]|$)';
    var KOV = [
      [/간접\s+화법/g, '간접화법'],
      [new RegExp('현재\\s*완료\\s*(?:시제|형)' + JO, 'g'), '현재완료'], [/현재\s+완료/g, '현재완료'],
      [new RegExp('과거\\s*완료\\s*(?:시제|형)' + JO, 'g'), '과거완료'], [/과거\s+완료/g, '과거완료'],
      [new RegExp('과거\\s*시제' + JO, 'g'), '과거형'],
      [/접속법\s*(?:II|Ⅱ|2)\s*식/g, '접속법 2식'], [/접속법\s*(?:I|Ⅰ|1)\s*식/g, '접속법 1식'],
      [/수동태/g, '수동'], [/명령형/g, '명령문'],
      [/수동\s+과거(?!완료)/g, '과거 수동'], [/수동\s+현재완료/g, '현재완료 수동']
    ];
    /* 바꾼 용어 뒤의 조사를 받침에 맞춘다 */
    var KT = ['현재완료 수동', '접속법 2식 과거', '과거 수동', '상태 수동', '현재완료', '과거완료', '과거형', '현재형', '미래완료', '미래형',
      '접속법 2식', '접속법 1식', '간접화법', '명령문', '수동'];
    var KTR = '(' + KT.map(esc).join('|') + ')';
    var JO1 = new RegExp(KTR + '(으로|로)', 'g'), JO2 = new RegExp(KTR + '(을|를|은|는|과|와|이|가)(?![가-힣])', 'g');
    var PAIR = { '을': '을를', '를': '을를', '은': '은는', '는': '은는', '과': '과와', '와': '과와', '이': '이가', '가': '이가' };
    function jong(w) { var c = w.charCodeAt(w.length - 1) - 0xAC00; return c >= 0 && c < 11172 ? c % 28 : -1; }
    function josa(s) {
      return s.replace(JO1, function (m, w) { var j = jong(w); return w + (j > 0 && j !== 8 ? '으로' : '로'); })
        .replace(JO2, function (m, w, p) { var j = jong(w); return w + (j > 0 ? PAIR[p].charAt(0) : PAIR[p].charAt(1)); });
    }
    function terms(s, abbr) {
      var t = s;
      TERM.forEach(function (x) { t = t.replace(x.re, '$1' + x.ko); });
      if (abbr) ABBR.forEach(function (x) { t = t.replace(x.re, '$1' + x.ko); });
      KOV.forEach(function (x) { t = t.replace(x[0], x[1]); });
      return t === s ? s : josa(t);
    }
    var ENDS = [
      [/바꾸어서 말합니다|바꾸어 말합니다|바꿔서 말합니다|바꿔 말합니다|바꿔서 말하세요|바꿔 말하세요|바꾸세요/g, '바꿉니다'],
      [/연결하여 말합니다|연결해서 말합니다|연결해 말합니다|연결합니다|연결하세요/g, '이어 말합니다'],
      [/이어서 말합니다/g, '이어 말합니다'],
      [/고쳐 말합니다/g, '고쳐서 말합니다'],
      [/한 문장으로 만듭니다/g, '한 문장으로 말합니다']
    ];
    function ends(s) { var t = s; ENDS.forEach(function (x) { t = t.replace(x[0], x[1]); }); return t; }
    function isTerm(s) { var t = s.replace(/\s+/g, ' ').trim(); for (var i = 0; i < TERM.length; i++) if (TERM[i].de === t) return TERM[i].ko; return null; }
    function texts(el, fn) {
      var w = (el.ownerDocument || document).createTreeWalker(el, 4, null, false), n, l = [];
      while ((n = w.nextNode())) { var p = n.parentNode; if (p !== el && p.closest && p.closest('[lang="de"]') && el.contains(p.closest('[lang="de"]')) && p.closest('[lang="de"]') !== el) continue; l.push(n); }
      l.forEach(function (n) { var v = fn(n.data); if (v !== n.data) n.data = v; });
    }
    /* 한국어 지시문(.a5-ko): 용어 하나만 든 독일어 표시(예: <span lang="de">Perfekt</span>로)는 한국어 글로 풀고, 용어·조사·끝맺음을 맞춘다 */
    function koText(k, um) {
      each(k.querySelectorAll('[lang="de"]'), function (s) { if (!s.children.length && isTerm(s.textContent)) s.parentNode.replaceChild(s.ownerDocument.createTextNode(s.textContent.replace(/\s+/g, ' ').trim()), s); });
      k.normalize();
      texts(k, function (d) { var t = terms(d, false); return um ? ends(t) : t; });
    }
    /* 힌트: 괄호 안의 용어와, 「 · 」로 나뉜 낱말 가운데 용어 하나뿐인 것 */
    function hintText(h) {
      var w = (h.ownerDocument || document).createTreeWalker(h, 4, null, false), n, l = [];
      while ((n = w.nextNode())) l.push(n);
      l.forEach(function (n) {
        var v = n.data.replace(/\(([^()]*)\)/g, function (m, x) { return '(' + terms(x, true) + ')'; });
        v = v.split(' · ').map(function (x) { var k = isTerm(x); return k ? x.replace(/\S.*\S|\S/, k) : x; }).join(' · ');
        if (v !== n.data) n.data = v;
      });
    }

    /* ───── 정답을 그대로 알려 주는 괄호·힌트 ───── */
    function fold(s) { return low(s).replace(/ä/g, 'a').replace(/ö/g, 'o').replace(/ü/g, 'u').replace(/ß/g, 'ss'); }
    var FN = {}; ('ich du er es sie wir ihr man mich dich sich uns euch mir dir ihm ihn ihnen der die das den dem des ein eine einen einem einer eines kein keine keinen keinem'
      + ' mein meine dein deine sein seine ihre unser unsere euer eure zum zur ans ins vom beim mit nach von vor für über unter durch gegen ohne bis seit aus auf bei'
      + ' und oder aber nicht auch noch schon sehr was wer wen wem wie wo ist sind war waren bin bist hat habe haben hatte hatten wird werden wurde wurden kann können'
      + ' muss müssen soll sollen will wollen darf dürfen mag mögen möchte etwas jemand jemandem jemanden').split(' ').forEach(function (x) { FN[x] = 1; });
    function cw(s) { return String(s || '').replace(/\([^)]*\)/g, ' ').split(/[^A-Za-zÄÖÜäöüß]+/).filter(function (w) { return w.length >= 3 && !FN[low(w)]; }).map(fold); }
    function same(a, b) {
      if (a === b) return true;
      var k = 0, n = Math.min(a.length, b.length);
      while (k < n && a.charAt(k) === b.charAt(k)) k++;
      return k >= 4 && k >= n - 2;
    }
    function hits(ws, set) { return ws.some(function (w) { return set.some(function (x) { return same(w, x); }); }); }
    /* 바꿔 말하기 지시문의 괄호 안 독일어가 정답에 그대로 나오면 괄호를 뺀다: 「단서가 있는 추측으로 바꿉니다(anscheinend).」
       다만 괄호가 바꿀 내용 자체를 알려 주는 문항(「장소를 바꿉니다(in Hamburg)」)은 괄호가 없으면 풀 수 없으므로 둔다.
       그래서 지시문이 「…(으)로 바꿉니다」처럼 바꿀 틀을 말하거나, 괄호 낱말이 이 문형 제목에 있는 낱말일 때만 뺀다 */
    function parenOff(k, ans) {
      var A = cw(ans), i, n, t, p, x, kern = k.closest('.a5-kern'), h = kern && (kern.querySelector('.a5-kern-h h3') || kern.querySelector('h3'));
      var P = cw(h ? h.textContent : ''), tgt = /로 바꿉니다/.test(k.textContent);
      if (!A.length || (!tgt && !P.length)) return;
      /* 「질문으로 바꿉니다(Wie oft …?)」처럼 어떤 질문인지 정해 주는 괄호도 둔다 */
      function off(y) { var w = cw(y); return !/\?/.test(y) && w.length > 0 && hits(w, A) && (tgt || w.every(function (v) { return hits([v], P); })); }
      for (i = 0; i < k.childNodes.length; i++) {
        n = k.childNodes[i];
        if (n.nodeType === 1 && n.getAttribute('lang') === 'de') {
          p = n.previousSibling; x = n.nextSibling;
          if (p && x && p.nodeType === 3 && x.nodeType === 3 && /\($/.test(p.data) && /^\)/.test(x.data) && off(n.textContent)) {
            p.data = p.data.replace(/\s*\($/, ''); x.data = x.data.slice(1); k.removeChild(n); i--;
          }
        } else if (n.nodeType === 3) {
          t = n.data.replace(/\s*\(([^()가-힣]*[A-Za-zÄÖÜäöüß][^()가-힣]*)\)/g, function (m, y) { return off(y) ? '' : m; });
          if (t !== n.data) n.data = t;
        }
      }
      k.normalize();
    }
    /* 번역·상황 문항의 힌트는 챕터 파일에서 직접 고쳤다(2026-12-17, 문항 전체 검토) */

    /* ───── 2. 예전 어순 문항의 낱말: 동사 원형 ───── */
    /* 원형:2·3인칭 단수 등 불규칙 현재형:과거형(1·3인칭 단수):과거분사 */
    var IRR = ('backen:bäckst,bäckt:backte,buk:gebacken|befehlen:befiehlst,befiehlt:befahl:befohlen|beginnen::begann:begonnen|beißen::biss:gebissen'
      + '|betrügen::betrog:betrogen|biegen::bog:gebogen|bieten::bot:geboten|binden::band:gebunden|bitten::bat:gebeten|blasen:bläst:blies:geblasen'
      + '|bleiben::blieb:geblieben|braten:brätst,brät:briet:gebraten|brechen:brichst,bricht:brach:gebrochen|brennen::brannte:gebrannt'
      + '|bringen::brachte:gebracht|denken::dachte:gedacht|dürfen:darf,darfst:durfte:gedurft|empfehlen:empfiehlst,empfiehlt:empfahl:empfohlen'
      + '|erschrecken:erschrickst,erschrickt:erschrak:erschrocken|essen:isst:aß:gegessen|fahren:fährst,fährt:fuhr:gefahren|fallen:fällst,fällt:fiel:gefallen'
      + '|fangen:fängst,fängt:fing:gefangen|finden::fand:gefunden|fliegen::flog:geflogen|fliehen::floh:geflohen|fließen::floss:geflossen'
      + '|fressen:frisst:fraß:gefressen|frieren::fror:gefroren|geben:gibst,gibt:gab:gegeben|gehen::ging:gegangen|gelingen::gelang:gelungen'
      + '|gelten:giltst,gilt:galt:gegolten|genießen::genoss:genossen|geschehen:geschieht:geschah:geschehen|gewinnen::gewann:gewonnen|gießen::goss:gegossen'
      + '|gleichen::glich:geglichen|graben:gräbst,gräbt:grub:gegraben|greifen::griff:gegriffen|haben:hast,hat:hatte:gehabt|halten:hältst,hält:hielt:gehalten'
      + '|hängen::hing:gehangen|heben::hob:gehoben|heißen::hieß:geheißen|helfen:hilfst,hilft:half:geholfen|kennen::kannte:gekannt|klingen::klang:geklungen'
      + '|kommen::kam:gekommen|können:kann,kannst:konnte:gekonnt|kriechen::kroch:gekrochen|laden:lädst,lädt:lud:geladen|lassen:lässt:ließ:gelassen'
      + '|laufen:läufst,läuft:lief:gelaufen|leiden::litt:gelitten|leihen::lieh:geliehen|lesen:liest:las:gelesen|liegen::lag:gelegen|lügen::log:gelogen'
      + '|messen:misst:maß:gemessen|mögen:mag,magst:mochte:gemocht|möchten:möchte,möchtest,möchtet::|müssen:muss,musst:musste:gemusst'
      + '|nehmen:nimmst,nimmt:nahm:genommen|nennen::nannte:genannt|pfeifen::pfiff:gepfiffen|raten:rätst,rät:riet:geraten|reiben::rieb:gerieben'
      + '|reißen::riss:gerissen|reiten::ritt:geritten|rennen::rannte:gerannt|riechen::roch:gerochen|rufen::rief:gerufen|schaffen::schuf:geschaffen'
      + '|scheiden::schied:geschieden|scheinen::schien:geschienen|schieben::schob:geschoben|schießen::schoss:geschossen'
      + '|schlafen:schläfst,schläft:schlief:geschlafen|schlagen:schlägst,schlägt:schlug:geschlagen|schleichen::schlich:geschlichen'
      + '|schließen::schloss:geschlossen|schmeißen::schmiss:geschmissen|schmelzen:schmilzt:schmolz:geschmolzen|schneiden::schnitt:geschnitten'
      + '|schreiben::schrieb:geschrieben|schreien::schrie:geschrien|schweigen::schwieg:geschwiegen|schwimmen::schwamm:geschwommen'
      + '|sehen:siehst,sieht:sah:gesehen|sein:bin,bist,ist,sind,seid:war:gewesen|senden::sandte:gesandt|singen::sang:gesungen|sinken::sank:gesunken'
      + '|sitzen::saß:gesessen|sollen:soll,sollst:sollte:gesollt|sprechen:sprichst,spricht:sprach:gesprochen|springen::sprang:gesprungen'
      + '|stechen:stichst,sticht:stach:gestochen|stehen::stand:gestanden|stehlen:stiehlst,stiehlt:stahl:gestohlen|steigen::stieg:gestiegen'
      + '|sterben:stirbst,stirbt:starb:gestorben|stinken::stank:gestunken|stoßen:stößt:stieß:gestoßen|streichen::strich:gestrichen|streiten::stritt:gestritten'
      + '|tragen:trägst,trägt:trug:getragen|treffen:triffst,trifft:traf:getroffen|treiben::trieb:getrieben|treten:trittst,tritt:trat:getreten'
      + '|trinken::trank:getrunken|tun:tue,tust,tut,tun:tat:getan|verderben:verdirbst,verdirbt:verdarb:verdorben|vergessen:vergisst:vergaß:vergessen'
      + '|verlieren::verlor:verloren|verschwinden::verschwand:verschwunden|verzeihen::verzieh:verziehen|wachsen:wächst:wuchs:gewachsen'
      + '|waschen:wäschst,wäscht:wusch:gewaschen|weisen::wies:gewiesen|wenden::wandte:gewandt|werben:wirbst,wirbt:warb:geworben'
      + '|werden:wirst,wird:wurde:geworden,worden|werfen:wirfst,wirft:warf:geworfen|wiegen::wog:gewogen|wissen:weiß,weißt:wusste:gewusst'
      + '|wollen:will,willst:wollte:gewollt|ziehen::zog:gezogen|zwingen::zwang:gezwungen');
    var PRES = {}, PRAT = {}, PP = {}, PPX = {};
    IRR.split('|').forEach(function (e) {
      var p = e.split(':'), inf = p[0];
      (p[1] ? p[1].split(',') : []).forEach(function (f) { PRES[f] = inf; });
      (p[2] ? p[2].split(',') : []).forEach(function (f) {
        [f, f + 'st', f + 'est', /e$/.test(f) ? f + 'n' : f + 'en', f + 't', f + 'et'].forEach(function (x) { if (!PRAT[x]) PRAT[x] = inf; });
      });
      (p[3] ? p[3].split(',') : []).forEach(function (f) { PP[f] = inf; PPX[/^ge/.test(f) ? f.slice(2) : f] = inf; });
    });
    var MODAL = { 'können': 1, 'müssen': 1, 'dürfen': 1, 'sollen': 1, 'wollen': 1, 'mögen': 1, 'möchten': 1 };
    /* 접속법 2식 형태: 동사 원형으로 바꾸지 않는다 */
    var K2 = /^(würde|wür?dest|würden|würdet|hätte|hättest|hätten|hättet|wäre|wärst|wären|wärt|könnte|könntest|könnten|könntet|müsste|müsstest|müssten|dürfte|dürftest|dürften|möchtest)$/;
    /* 현재완료를 sein으로 만드는 동사(원형, 전철을 뗀 꼴 포함) */
    var SEINV = {};
    ('gehen kommen fahren fliegen laufen rennen schwimmen reiten kriechen springen steigen fallen sinken fliehen reisen wandern klettern'
      + ' segeln joggen folgen begegnen landen starten bleiben sein werden passieren geschehen gelingen sterben wachsen verschwinden'
      + ' entstehen erscheinen ziehen treten fließen rutschen stürzen aufstehen einschlafen aufwachen umziehen umsteigen einsteigen aussteigen'
      + ' zurückkehren aufwachsen abreisen verreisen werden gleiten weichen schleichen eilen').split(' ').forEach(function (v) { SEINV[v] = 1; });
    var SEP = ('zurecht zusammen zurück zuvor voraus vorbei voran vorüber weiter wieder heraus herein herauf herunter herum hervor herbei'
      + ' hinaus hinein hinauf hinunter hinüber hinzu entgegen entlang gegenüber spazieren kennen nieder dabei davon dazu empor'
      + ' fest fort frei heim klar kaputt statt teil fern los weg mit nach vor ab an auf aus bei ein her hin um zu dar durch').split(' ');
    var SEPS = {}; SEP.forEach(function (x) { SEPS[x] = 1; });
    var INSEP = /^(be|emp|ent|er|ge|miss|ver|zer|über|unter|wider|hinter)(.{3,})$/;
    var WQ = {}; ('wer wen wem wessen was wo woher wohin wann warum wieso weshalb weswegen wie welche welcher welches welchem welchen wozu womit wofür worüber worauf woran wovon wodurch worin').split(' ').forEach(function (x) { WQ[x] = 1; });
    function set(s) { var o = {}; s.split(' ').forEach(function (x) { o[x] = 1; }); return o; }
    var COORD = set('und oder aber denn sondern');
    var SUBJ = set('weil dass wenn ob als obwohl obgleich obschon damit nachdem bevor ehe während seit seitdem bis sobald solange falls sofern indem sodass zumal wie');
    var REL = set('der die das den dem deren dessen denen welcher welche welches welchem welchen wo was');
    var PREP = set('an auf aus bei durch für gegen hinter in mit nach neben ohne über um unter von vor während wegen zu zwischen');
    var INFZ = set('um ohne statt anstatt');
    var OPEN = set('der die den dem des ein eine einen einem einer eines kein keine keinen keinem mein meine meinen meinem dein deine sein seine ihre unser unsere euer eure'
      + ' am im zum zur vom beim ins ans aufs an auf aus bei durch für gegen hinter in mit nach neben ohne über um unter von vor während wegen zu zwischen seit bis');
    var STOP = {}; ('nicht nichts auch noch schon sehr gern gerne heute morgen gestern jetzt oft immer nie niemals hier dort da dann also aber und oder denn doch ja nein mal nur ganz wieder bald später früher zuerst endlich leider vielleicht wirklich eigentlich natürlich zusammen allein selbst selten unten oben vorne hinten draußen drinnen viel mehr wenig etwas alles jemand niemand man es er sie wir ihr ich du mich dich uns euch sich mir dir ihm ihn ihnen der die das den dem des ein eine einen einem einer eines kein keine keinen keinem keiner mein meine meinen meinem meiner dein deine sein seine ihre unser unsere euer eure fast schnell langsam lange kurz gut schlecht neu alt groß klein heiß kalt warm müde krank gesund jetzt sofort meistens manchmal gerade erst bereits damals montags abends morgens nachts mittags täglich weit nah links rechts geradeaus nebenan zuhause gestern vorgestern übermorgen jedes jeden jede jeder diese dieser dieses diesem diesen offen trocken eben unten oben hinten drinnen draußen zusammen morgen selten eigen zufrieden verschieden besonders ungefähr insgesamt erstens zweitens drittens').split(' ').forEach(function (x) { STOP[x] = 1; });
    /* 첫 낱말이 이 목록에 있으면 소문자로 쓴다(관사·대명사·부사 등). 명사·이름은 그대로 */
    var LOW = {}; ('der die das den dem des ein eine einen einem einer eines kein keine keinen keinem keiner keines mein meine meinen meinem meiner meines dein deine deinen deinem deiner deines sein seine seinen seinem seiner seines ihr ihre ihren ihrem ihrer ihres unser unsere unseren unserem unserer unseres euer eure euren eurem eurer eures'
      + ' ich du er es wir sie man mich dich uns euch sich mir dir ihm ihn ihnen jemand niemand etwas nichts alles alle allen dies diese dieser dieses diesem diesen jede jeder jedes jedem jeden viele vielen manche einige beide andere'
      + ' wer wen wem was wo woher wohin wann warum wieso weshalb wie welche welcher welches wozu womit wofür worüber worauf woran wovon'
      + ' ab an am ans auf aufs aus bei beim bis durch für gegen hinter in im ins mit nach neben ohne seit trotz über um unter von vom vor während wegen zu zum zur zwischen außer'
      + ' heute gestern morgen vorgestern übermorgen jetzt nun bald gerade eben schon noch erst bereits inzwischen damals früher später zuerst dann danach anschließend schließlich endlich oft manchmal immer nie selten meistens'
      + ' hier dort da leider hoffentlich vielleicht wahrscheinlich natürlich eigentlich wirklich sogar nur auch deshalb deswegen darum trotzdem außerdem morgens mittags abends nachts montags sonntags samstags täglich letzte letzten nächste nächsten'
      + ' gern gerne lieber sehr ziemlich zusammen allein wieder einmal nicht erstens zweitens drittens viertens zunächst zuletzt übrigens jedenfalls deswegen also sonst dennoch allerdings jedoch'
      + ' und oder aber denn sondern weil dass wenn ob als obwohl damit nachdem bevor während seitdem sobald solange falls indem sodass').split(' ').forEach(function (x) { LOW[x] = 1; });

    function dt(s) { return /(?:[dt]|[^aeiouäöülrh][mn])$/.test(s); }
    function inf(s) { return /(?:[^aeiouäöü]|ei|au|eu|äu)e[lr]$/.test(s) ? s + 'n' : s + 'en'; }
    function vowel(s) { return /[aeiouäöüy]/.test(s); }
    /* 정동사 → { v: 원형, past: 과거형 여부 }. ich: 주어 ich 가 있는 문장(…te 가 현재형일 수도 있음) */
    function table(f) {
      var m;
      if (PRES[f]) return { v: PRES[f], past: false };
      if (PRAT[f]) return { v: PRAT[f], past: true };
      if ((m = INSEP.exec(f))) { if (PRES[m[2]]) return { v: m[1] + PRES[m[2]], past: false }; if (PRAT[m[2]]) return { v: m[1] + PRAT[m[2]], past: true }; }
      return null;
    }
    function fin(f, past, ich, du) {
      if (!/^[a-zäöüß]+$/.test(f) || STOP[f] || K2.test(f)) return null;
      var r = table(f), i, x, t, s = null;
      /* 부문장에서는 분리 전철이 붙어 있다: abfährt → ab + fährt */
      for (i = 0; !r && i < SEP.length; i++) { x = SEP[i]; if (f.indexOf(x) === 0 && f.length > x.length + 2 && (t = table(f.slice(x.length)))) r = { v: x + t.v, past: t.past }; }
      if (r) {
        if (r.past && /^(sollte|wollte)(n|st|t)?$/.test(f) && !past) return null; /* 접속법 2식일 수 있다 */
        return r;
      }
      if (past && (t = /^(.+?)(e?)te(st)?$/.exec(f))) {
        if (ich && !t[3]) return null;
        if (t[2] && dt(t[1])) s = t[1]; else if (!t[2] && !/[dt]$/.test(t[1])) s = t[1]; else return null;
        return s.length > 1 && vowel(s) ? { v: inf(s), past: true } : null;
      }
      if (past && /te[nt]$/.test(f)) return null;
      if (/^[a-zäöüß]+[^e]en$/.test(f) || /(?:[^aeiouäöü]|ei|au|eu|äu)e[lr]n$/.test(f)) return { v: f, past: false };
      if (/est$/.test(f) && dt(f.slice(0, -3)) && du) s = f.slice(0, -3);
      else if (/st$/.test(f) && du && !/(?:ss|ß|tz|z|x)t$/.test(f)) s = f.slice(0, -2);
      else if (/st$/.test(f) && !du) s = f.slice(0, -1);
      else if (/et$/.test(f) && dt(f.slice(0, -2))) s = f.slice(0, -2);
      else if (/t$/.test(f)) s = f.slice(0, -1);
      else if (/e$/.test(f)) s = f.slice(0, -1);
      return s && s.length > 1 && vowel(s) ? { v: inf(s), past: false } : null;
    }
    /* 과거분사 → 원형 */
    function part(p) {
      if (!/^[a-zäöüß]+$/.test(p) || p.length < 4) return null;
      if (PP[p]) return PP[p];
      var i, x, r;
      for (i = 0; i < SEP.length; i++) {
        x = SEP[i];
        if (p.indexOf(x) === 0 && p.length > x.length + 3 && (p.substr(x.length, 2) === 'ge' || /iert$/.test(p))) { r = part(p.slice(x.length)); if (r) return x + r; }
      }
      if (/iert$/.test(p)) return p.slice(0, -1) + 'en';
      if (/^ge.+t$/.test(p)) { x = p.slice(2, -1); if (/et$/.test(p) && dt(p.slice(2, -2))) x = p.slice(2, -2); return vowel(x) ? inf(x) : null; }
      var m = INSEP.exec(p);
      if (m && m[1] !== 'ge') {
        if (PPX[m[2]]) return m[1] + PPX[m[2]];
        if (/t$/.test(m[2])) { x = m[2].slice(0, -1); if (/et$/.test(m[2]) && dt(m[2].slice(0, -2))) x = m[2].slice(0, -2); return vowel(x) ? m[1] + inf(x) : null; }
      }
      return null;
    }
    function isInf(w) { return /^[a-zäöüß]+$/.test(w) && !STOP[w] && (/[^e]en$/.test(w) || /e[lr]n$/.test(w) || w === 'sein' || w === 'tun'); }
    function koPast(ko) {
      var t = String(ko || '').replace(/[^가-힣\s]/g, ' ').trim().split(/\s+/).slice(-2).join(''), i, c;
      for (i = 0; i < t.length; i++) { c = t.charAt(i); if (jong(c) === 20 && c !== '있' && c !== '겠') return true; }
      return false;
    }
    function norm(s) { return low(s).replace(/[„“”"‚‘’'«»,;:]/g, ' ').replace(/[.!?…]+\s*$/, '').replace(/\s+/g, ' ').trim(); }
    function bare(c) { return c.replace(/\s*[,;]\s*$/, ''); }
    function lowFirst(c) { var m = /^([A-ZÄÖÜ][a-zäöüß]*)(.*)$/.exec(c); return m && LOW[low(m[1])] ? low(m[1]) + m[2] : c; }
    function seed(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
    /* 낱말 목록을 섞는다: 어떤 낱말도 제자리에 두지 않는다(낱말이 둘이면 자리만 바꾼다) */
    function shuffle(a) {
      var n = a.length, r = seed(a.join('|')), best = null, k, i, j, t, q, ok;
      if (n < 2) return a.slice();
      if (n === 2) return [a[1], a[0]];
      for (k = 0; k < 400 && !best; k++) {
        q = a.slice();
        for (i = n - 1; i > 0; i--) { r = (Math.imul(r ^ (r >>> 15), 2246822507) + 0x6D2B79F5) >>> 0; j = r % (i + 1); t = q[i]; q[i] = q[j]; q[j] = t; }
        ok = true; for (i = 0; i < n; i++) if (q[i] === a[i]) { ok = false; break; }
        if (ok) best = q;
      }
      return best || a.slice(1).concat(a[0]);
    }
    /* 동사 묶음: 정동사(r)와 그 곁의 부정사·과거분사(t: 정동사 쪽으로 가까운 것이 끝) → { v, tag, n: 함께 쓴 낱말 수 } */
    function cluster(r, t) {
      var a = t.length ? low(t[t.length - 1]) : '', b = t.length > 1 ? low(t[t.length - 2]) : '', pp, base;
      if ((r.v === 'haben' || r.v === 'sein') && a && (pp = part(a))) {
        base = pp.replace(/^(?:zurück|zusammen|weiter|vorbei|ab|an|auf|aus|ein|los|mit|nach|um|vor|weg|zu|hin|her|fort|heim)/, '');
        if (r.v === 'sein' && !SEINV[pp] && !SEINV[base]) return { v: 'sein', tag: r.past ? '과거형' : '', n: 0 };
        if (r.v === 'haben' && pp === 'fallen') pp = 'gefallen';
        return { v: pp, tag: r.past ? '과거완료' : '현재완료', n: 1 };
      }
      if (r.v === 'werden' && a && (pp = part(a))) return { v: pp, tag: r.past ? '과거 수동' : '수동', n: 1 };
      if (r.v === 'werden' && a && isInf(a)) return r.past ? null : { v: a, tag: '미래형', n: 1 };
      if ((MODAL[r.v] || r.v === 'lassen') && a === 'werden' && b && (pp = part(b))) return { v: pp + ' ' + r.v, tag: r.past ? '과거 수동' : '수동', n: 2 };
      if (MODAL[r.v] && (a === 'haben' || a === 'sein') && b && part(b)) return null;
      if ((MODAL[r.v] || r.v === 'lassen') && a && isInf(a)) return { v: a + ' ' + r.v, tag: r.past ? '과거형' : '', n: 1 };
      return { v: r.v, tag: r.past ? '과거형' : '', n: 0 };
    }
    /* 정답 순서의 낱말 목록을 쉼표와 접속사(und, aber …)에서 문장 단위로 나눈다 */
    function split(C) {
      var cl = [], cur = [];
      C.forEach(function (c, k) {
        if (cur.length && COORD[low(c)]) { cl.push(cur); cur = []; }
        cur.push(k);
        if (/[,;]\s*$/.test(c)) { cl.push(cur); cur = []; }
      });
      if (cur.length) cl.push(cur);
      return cl;
    }
    /* 정답 순서의 낱말 목록 C 에서 문장마다 정동사를 원형으로 바꿔 그 문장 끝에 둔다. 확실하지 않으면 null */
    function verb(C, ans, ko) {
      if (/!\s*$/.test(ans) || C.some(function (c) { return /[,;:]/.test(c.replace(/[,;]\s*$/, '')); })) return null;
      var q = /\?\s*$/.test(ans), past = koPast(ko), ich = C.some(function (c) { return low(c) === 'ich'; }), du = C.some(function (c) { return low(c) === 'du'; });
      var CW = C.map(function (c) { return bare(c).split(/\s+/); }), cl = split(C), out = [], prev = '', ok = true;
      cl.forEach(function (idx, ci) {
        if (!ok) return;
        var w = idx.map(function (k) { return low(CW[k][0]); }), w0 = w[0], kind, list = [], v, r, res, j, x, fp, fk, all;
        var lastW = idx.length ? low(CW[idx[idx.length - 1]][CW[idx[idx.length - 1]].length - 1]) : '';
        var allW = []; idx.forEach(function (k) { allW = allW.concat(CW[k].map(low)); });
        if (cl.length > 1 && SUBJ[w0] && !(ci === 0 && q && w0 === 'wie')) kind = 'sub';
        else if (cl.length > 1 && ci > 0 && (REL[w0] || WQ[w0] || (PREP[w0] && CW[idx[0]].length > 1 && REL[low(CW[idx[0]][1])]))) kind = 'sub';
        else if (INFZ[w0] && (allW[allW.length - 2] === 'zu' || /zu[a-zäöüß]+en$/.test(lastW))) kind = 'zu';
        else if (SUBJ[w0] || REL[w0] && ci > 0) { ok = false; return; }
        else if (COORD[w0]) kind = 'v2c';
        else if (ci === 1 && prev === 'sub') kind = 'v1';
        else if (ci === 0 && q && !WQ[w0]) kind = 'v1';
        else kind = 'v2';
        if (kind === 'zu') { idx.forEach(function (k) { list.push(bare(C[k])); }); out.push(list); prev = kind; return; }
        if (kind === 'sub') {
          all = []; idx.forEach(function (k) { CW[k].forEach(function (x, wi) { all.push({ k: k, wi: wi, w: x }); }); });
          if (all.length < 3) { ok = false; return; }
          r = fin(low(all[all.length - 1].w), past, ich, du);
          if (!r) { ok = false; return; }
          res = cluster(r, all.slice(1, -1).map(function (x) { return x.w; }));
          if (!res) { ok = false; return; }
          var cut = {}; for (j = 0; j <= res.n; j++) cut[all.length - 1 - j] = 1;
          var cw = {}; all.forEach(function (x, i) { if (!cut[i]) (cw[x.k] = cw[x.k] || []).push(x.w); });
          idx.forEach(function (k) { if (cw[k]) list.push(cw[k].join(' ')); });
          list.push(res.v + (res.tag ? ' (' + res.tag + ')' : ''));
          out.push(list); prev = kind; return;
        }
        var o = kind === 'v2c' ? 1 : 0;
        if (o && CW[idx[0]].length !== 1) { ok = false; return; }
        fp = kind === 'v1' ? o : o + 1;
        if (fp >= idx.length) { ok = false; return; }
        /* 앞자리(Vorfeld)가 관사·전치사로 끝나면 낱말이 문장 성분대로 나뉘지 않은 것이다 */
        if (fp > o && OPEN[low(CW[idx[fp - 1]][CW[idx[fp - 1]].length - 1])]) { ok = false; return; }
        fk = idx[fp];
        if (CW[fk].length !== 1 || (fp > 0 && /^[A-ZÄÖÜ]/.test(CW[fk][0]))) { ok = false; return; }
        r = fin(low(CW[fk][0]), past, ich, du);
        if (!r) { ok = false; return; }
        all = []; idx.slice(fp + 1).forEach(function (k) { CW[k].forEach(function (x, wi) { all.push({ k: k, wi: wi, w: x }); }); });
        var t = all.map(function (x) { return x.w; });
        res = cluster(r, t);
        if (!res) { ok = false; return; }
        v = res.v; var n = res.n, a = t.length ? low(t[t.length - 1]) : '';
        if (!n && a && SEPS[a] && all.length > 1) { v = a === 'spazieren' ? 'spazieren ' + r.v : a + r.v; n = 1; }
        if ((MODAL[r.v] || r.v === 'lassen' || r.v === 'werden') && v === r.v && a && isInf(a)) { ok = false; return; }
        /* 「lesen können · möchte」처럼 화법조동사·lassen 의 부정사가 다른 낱말과 한 묶음이면 묶음을 쪼개지 않고 화법조동사 원형만 끝에 둔다 */
        if (n && all.length - n > 0 && all[all.length - n].wi > 0 && (MODAL[r.v] || r.v === 'lassen') && isInf(a)) { v = r.v; n = 0; res = { tag: r.past ? '과거형' : '' }; }
        var cut2 = {}; for (j = 0; j < n; j++) cut2[all.length - 1 - j] = 1;
        var cw2 = {}; all.forEach(function (x, i) { if (!cut2[i]) (cw2[x.k] = cw2[x.k] || []).push(x.w); });
        idx.forEach(function (k, p) { if (p < fp) list.push(bare(C[k])); else if (p > fp && cw2[k]) list.push(cw2[k].join(' ')); });
        /* 한국어 문장 없이 낱말만 주는 예·아니요 질문은 질문이라는 것을 알려 준다(지은 문항의 「besuchen (질문)」과 같게) */
        var tags = res.tag ? [res.tag] : [];
        if (kind === 'v1' && ci === 0 && q && !/\?/.test(ko || '')) tags.push('질문');
        list.push(v + (tags.length ? ' (' + tags.join(', ') + ')' : ''));
        out.push(list); prev = kind;
      });
      if (!ok || !out.length) return null;
      return [].concat.apply([], out);
    }
    /* 키워드 낱말(chunks)이 정답 문장의 낱말 그대로이면(예전 어순 문항) 고친 목록을, 아니면 null 을 돌려준다 */
    function words(chunks, ans, ko) {
      var a = norm(ans), rest = a, used = [], ord = [], j, best, n = chunks.length;
      if (n < 2 || !a) return null;
      var nc = chunks.map(norm);
      while (rest) {
        best = -1;
        for (j = 0; j < n; j++) if (!used[j] && nc[j] && (rest === nc[j] || rest.indexOf(nc[j] + ' ') === 0) && (best < 0 || nc[j].length > nc[best].length)) best = j;
        if (best < 0) return null;
        used[best] = 1; ord.push(best); rest = rest.slice(nc[best].length).replace(/^\s+/, '');
      }
      if (ord.length !== n) return null;
      var inOrder = ord.every(function (x, k) { return x === k; });
      var C = ord.map(function (k) { return chunks[k]; }), res, first = ord[0], out;
      /* 낱말이 정답 순서와 다르면(이미 섞어 둔 목록) 순서는 두고, 문장 첫 낱말의 대문자만 소문자로 바꾼다 */
      if (!inOrder) { out = chunks.map(function (c, k) { return k === first ? lowFirst(c) : c; }); return out.join('|') !== chunks.join('|') ? out : null; }
      try { res = verb(C, ans, ko); } catch (e) { res = null; }
      if (res) { res[0] = lowFirst(res[0]); return res; }
      /* 동사를 확실히 알 수 없으면: 정답 순서 그대로인 목록만 문장 단위로 섞는다 */
      out = chunks.map(function (c, k) { return k === first ? lowFirst(bare(c)) : bare(c); });
      var cl = split(C), mixed = [];
      if (cl.length > 1 && cl.every(function (idx) { return idx.length > 1; })) cl.forEach(function (idx) { mixed = mixed.concat(shuffle(idx.map(function (k) { return out[k]; }))); });
      else mixed = shuffle(out);
      return mixed;
    }
    if (!PRE) {
      window.__sodaWords = words;
      window.__sodaTerms = function (s, um) { var t = terms(s, false); return um ? ends(t) : t; };
    }

    /* ───── 3. 한 줄 배치: 태그와 문항을 틀로 감싼다 ───── */
    function kindOf(c) { for (var i = 0; i < c.children.length; i++) if (c.children[i].classList.contains('a5-kind')) return c.children[i]; return null; }
    function wrap(c) {
      if (c.classList.contains('soda-c1')) return;
      var kind = kindOf(c), pk = null, i, n, kids, seen = false, gap = false;
      if (!kind) return;
      /* 문항 글의 끝: 「정답」 버튼. 학생용 화면에는 버튼이 없으므로 정답 자리나 답 쓰는 칸(.soda-aw), 없으면 문항 끝까지다 */
      for (n = kind.nextSibling; n; n = n.nextSibling) if (n.nodeType === 1 && n.classList && (n.classList.contains('a5-pk') || n.classList.contains('a5-an') || n.classList.contains('soda-aw'))) { pk = n; break; }
      if (!pk || !pk.classList.contains('a5-pk')) c.classList.add('soda-np');
      var q = document.createElement('span'), x = document.createElement('span'), parts = [];
      q.className = 'soda-cq'; x.className = 'soda-cx';
      for (n = kind.nextSibling; n && n !== pk; n = n.nextSibling) parts.push(n);
      c.insertBefore(q, kind); q.appendChild(kind); q.appendChild(x);
      parts.forEach(function (p) { x.appendChild(p); });
      /* 줄바꿈은 띄어쓰기로: 맨 앞·맨 끝의 줄바꿈은 빼고, 사이의 줄바꿈은 한 칸으로 */
      kids = Array.prototype.slice.call(x.childNodes);
      for (i = 0; i < kids.length; i++) {
        n = kids[i];
        if ((n.nodeType === 1 && n.tagName === 'BR') || (n.nodeType === 3 && !n.data.trim())) { if (seen) gap = true; x.removeChild(n); continue; }
        if (gap) x.insertBefore(document.createTextNode(' '), n);
        gap = false; seen = true;
      }
      /* 두 줄로: 한국어 지시문·문장(.a5-ko)은 첫 줄, 그 뒤의 예문·힌트·키워드는 둘째 줄(.soda-ex) */
      var ko = null, ex;
      for (i = 0; i < x.children.length; i++) if (x.children[i].classList.contains('a5-ko')) { ko = x.children[i]; break; }
      if (ko && ko.nextSibling) {
        ex = document.createElement('span'); ex.className = 'soda-ex';
        while (ko.nextSibling) ex.appendChild(ko.nextSibling);
        while (ex.firstChild && ex.firstChild.nodeType === 3 && !ex.firstChild.data.trim()) ex.removeChild(ex.firstChild);
        if (ex.firstChild && ex.firstChild.nodeType === 3) ex.firstChild.data = ex.firstChild.data.replace(/^\s+/, '');
        if (ex.childNodes.length) x.appendChild(ex);
      }
      /* 키워드 목록이 첫 줄인 문항: 낱말 목록은 양쪽 정렬하지 않는다(줄이 바뀔 때 「·」 사이가 벌어지지 않게) */
      for (i = 0; i < x.children.length; i++) if (x.children[i].classList.contains('a5-kw')) { q.classList.add('soda-kwl'); break; }
      c.classList.add('soda-c1');
    }
    /* 같은 종류의 문항이 이어지면 태그를 묶음 맨 위(번호 위)에 한 번만 보인다. 문항 안의 태그는 감춘다 */
    function group(ol) {
      var prev = '';
      each(ol.children, function (li) {
        var c = li.tagName === 'LI' ? li.querySelector('.a5-cue.soda-c1') : null, k = c ? c.querySelector('.soda-cq > .a5-kind') : null, m, h;
        if (!k || !(m = /a5-k-\w+/.exec(k.className))) { prev = ''; return; }
        li.classList.add('soda-gi');
        if (m[0] !== prev) {
          h = document.createElement('div'); h.className = 'soda-gh';
          h.appendChild(k.cloneNode(true));
          li.insertBefore(h, li.firstChild);
        }
        prev = m[0];
      });
    }
    /* 문항 글 고치기: 용어·지시문, 정답을 알려 주는 괄호, 예전 어순 문항의 키워드 낱말. 정답 글(.a5-an)을 보고 고친다.
       학생용 화면은 위 창이 정답을 빼기 전에 이 일을 먼저 하고 data-soda-pre 를 달아 두므로, 챕터 안에서는 건너뛴다 */
    function pre(A) {
      if (A.hasAttribute('data-soda-pre')) return;
      A.setAttribute('data-soda-pre', '');
      each(A.querySelectorAll('.a5-cues > li > .a5-cue, .a5-gram > li > .a5-cue'), function (c) {
        try {
          var kind = kindOf(c), um = !!kind && kind.classList.contains('a5-k-um');
          each(c.querySelectorAll('.a5-ko'), function (k) { if (!k.closest('.a5-an')) koText(k, um); });
          each(c.querySelectorAll('.a5-hint, .a5-kw, .a5-opts'), function (h) { if (!h.closest('.a5-an')) hintText(h); });
        } catch (e) {}
      });
      each(A.querySelectorAll('.a5-cues > li > .a5-cue'), function (c) {
        try {
          var kind = kindOf(c), kw = c.querySelector('.a5-kw'), an = c.querySelector('.a5-an > [lang="de"]'), ko = c.querySelector('.a5-ko'), h;
          var K = kind ? kind.classList : null, ans = an ? an.textContent : '';
          if (K && K.contains('a5-k-um') && ko && ans) parenOff(ko, ans);
          if (K && K.contains('a5-k-kw') && kw && ans && !kw.children.length) {
            var w = words(kw.textContent.split(' · ').map(function (s) { return s.trim(); }), ans, ko ? ko.textContent : '');
            if (w) kw.textContent = w.join(' · ');
          }
        } catch (e) {}
      });
    }
    if (PRE) { try { pre(PRE); } catch (e) {} return; }
    function init() {
      var A = document.getElementById('v-arb');
      if (!A || A.__sodaCue) return; A.__sodaCue = 1;
      pre(A);
      each(A.querySelectorAll('.a5-cues > li > .a5-cue'), function (c) { try { wrap(c); } catch (e) {} });
      each(A.querySelectorAll('ol.a5-cues'), function (ol) { try { group(ol); } catch (e) {} });
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  }
  /* 한 줄 배치 규칙. 화면 글씨 크기(가+/가−)를 바꿔도 함께 커지도록 간격은 em 으로 잡는다 */
  var CUE_CSS = (function () {
    var S = '#v-arb .ab5';
    var all = [
      S + ' ol.a5-cues{display:block!important;grid-template-columns:none!important;column-count:auto!important;columns:auto!important}',
      S + ' ol.a5-cues>li:not(:last-child){border-bottom:1px solid var(--line-2,#EEEAE0)!important}',
      /* 문항 사이를 넉넉히 띄운다 */
      S + ' ol.a5-cues>li{padding-top:.9em!important;padding-bottom:.9em!important}',
      S + ' .a5-cues>li>.a5-cue.soda-c1{display:grid!important;grid-template-columns:max-content minmax(0,1fr) max-content;column-gap:.85em;row-gap:0;align-items:baseline}',
      S + ' .a5-cue.soda-c1>.soda-cq{display:contents}',
      S + ' .a5-cue.soda-c1>.soda-cq>.a5-kind{grid-column:1;grid-row:1;margin:0!important;min-width:6.9em;text-align:center;box-sizing:border-box}',
      S + ' .a5-cue.soda-c1>.soda-cq>.soda-cx{grid-column:2;grid-row:1;display:block;min-width:0}',
      S + ' .a5-cue.soda-c1>.a5-pk{grid-column:3;grid-row:1;margin:0!important;white-space:nowrap}',
      S + ' .a5-cue.soda-c1>.a5-an{grid-column:2/-1;grid-row:2;margin-top:.45em!important}',
      /* 힌트 칸은 글처럼 흐르게 해서(줄이 바뀌면 칸도 이어진다) 양쪽 정렬에서 앞줄 낱말 사이가 벌어지지 않게 한다 */
      /* 힌트·키워드 낱말은 줄 끝에서 하이픈으로 나누지 않는다(낱말 조각이 그대로 보이게) */
      S + ' .a5-cue.soda-c1 .soda-cx .a5-hint,' + S + ' .a5-cue.soda-c1 .soda-cx .a5-kw{-webkit-hyphens:manual!important;hyphens:manual!important}',
      S + ' .soda-cx .a5-hint{display:inline!important;margin:0 0 0 .25em!important;padding:0 .5em;-webkit-box-decoration-break:clone;box-decoration-break:clone}',
      /* 둘째 줄: 예문·힌트·키워드. 대화는 원래대로 질문 한 줄, 대답 한 줄 */
      S + ' .soda-cx>.soda-ex{display:block;margin-top:.3em;text-align:left}',
      S + ' .soda-cq.soda-kwl,' + S + ' .soda-cq.soda-kwl>.soda-cx{text-align:left!important}',
      S + ' .soda-ex>.a5-hint:first-child{margin-left:0!important}',
      S + ' .soda-cx>.a5-dlg{margin:0!important;row-gap:.3em}',
      /* 태그 묶음: 묶음 첫 문항 위에 태그 한 줄, 문항은 번호 · 문항 · 「정답」 */
      S + ' .a5-cues>li.soda-gi>.soda-gh{grid-column:1/-1;line-height:1}',
      S + ' .a5-cues>li.soda-gi>.soda-gh>.a5-kind{margin:0!important;min-width:6.9em;text-align:center;box-sizing:border-box;vertical-align:0}',
      S + ' .a5-cues>li.soda-gi>.a5-cue.soda-c1{grid-template-columns:minmax(0,1fr) max-content}',
      S + ' .a5-cues>li.soda-gi>.a5-cue.soda-c1>.soda-cq>.a5-kind{display:none!important}',
      S + ' .a5-cues>li.soda-gi>.a5-cue.soda-c1>.soda-cq>.soda-cx{grid-column:1}',
      S + ' .a5-cues>li.soda-gi>.a5-cue.soda-c1>.a5-pk{grid-column:2}',
      S + ' .a5-cues>li.soda-gi>.a5-cue.soda-c1>.a5-an{grid-column:1/-1}'
    ];
    var ph = [
      ' .a5-cues>li>.a5-cue.soda-c1{grid-template-columns:minmax(0,1fr) max-content;column-gap:.6em}',
      ' .a5-cue.soda-c1 .soda-cx{word-break:normal}',
      ' .a5-cue.soda-c1 .soda-cx [lang="de"]{-webkit-hyphens:auto;hyphens:auto}',
      ' .a5-cue.soda-c1>.soda-cq{display:block;grid-column:1;grid-row:1;min-width:0}',
      ' .a5-cue.soda-c1>.soda-cq>.a5-kind{display:inline-block;min-width:0;margin:0 .45em 0 0!important}',
      ' .a5-cue.soda-c1>.soda-cq>.soda-cx{display:inline}',
      ' .a5-cue.soda-c1>.a5-pk{grid-column:2}',
      ' .a5-cue.soda-c1>.a5-an{grid-column:1/-1}'
    ];
    return all.join('\n')
      + '\n@media screen and (max-width:640px){' + ph.map(function (r) { return S + r; }).join('') + '}'
      + '\n' + ph.map(function (r) { return '@media screen{html[data-device="phone"] ' + S + r + '}'; }).join('');
  })();
  var CUE_INJECT = '<style data-soda-cue>' + CUE_CSS + '</style><script>(' + sodaCue.toString() + ')();<\/script>';
  /* ⟪/soda-cue⟫ */
  /* ⟪soda-ans⟫ */
  /* Arbeitsblatt 학생용 · 선생님용 (2026-12-18)
     - 학생용(기본): 문항마다 있던 「정답」 버튼과 정답, 위쪽 「정답 보기」 버튼, 교사용 메모 · 수업 진행 · 말하기 과제의 제안 예를 뺀다.
       Teil 1 돌아가며 말하기 문항마다 답을 적는 칸(.soda-aw)을 넣는다. Teil 3 문법 문항은 빈칸 · 적는 칸이 이미 있어 그대로 두고,
       적을 곳이 없는 문항에만 칸을 넣는다. Teil 1 안내의 「쓰는 칸은 없습니다.」는 「답은 문항 아래 칸에 적습니다.」로 바꾼다.
       적은 답은 localStorage 'soda-ans|<학습지 머리말>|<제목>'에 {칸 이름: 글}로 저장하고(칸 이름 t1-문형-문항, t3-목록-문항.
       문항에 data-k 가 있으면 그 이름을 쓴다 — 6판(2026-12-19)에서 문항을 줄이면서 남은 문항이 예전 칸 이름을 그대로 갖게 했다),
       학습 포탈 동기화(sync.js)가 이 값도 서버에 올린다. 「답안 지우기」에서 확인을 누르면 이 칸들도 비운다.
       인쇄: 적은 칸은 글을, 빈 칸은 손으로 쓸 줄을 찍는다.
       정답은 화면에서 감추기만 하는 것이 아니라 Arbeitsblatt 부분(<section id="v-arb">)에서 뺀 뒤에 챕터 본문으로 넣는다(stuStage).
       그래서 챕터 본문의 소스에도 남지 않는다. 정답 글이 있어야 하는 문항 글 고치기(sodaCue: 용어 · 괄호 · 키워드 낱말)는 빼기 전에 먼저 한다.
     - 선생님용: 학습 포탈 관리자 화면의 「선생님용」 버튼은 주소에 ?lehrer=1 을 붙여 연다. 이 표시(탭마다 sessionStorage)가 있고,
       이 브라우저의 선생님 통과 로그인(localStorage 'soda-portal:session' 의 t:1, 관리자 화면이 남김)의 키로
       선생님용 확인 파일(/SODA-LERNPORTAL/data/{sid}.bin)이 열리고 그 안의 role 이 teacher 일 때만 선생님용 화면
       (「정답」 버튼 · 「정답 보기」 · 교사용 내용)을 보여 준다. 확인이 안 되면 학생용으로 열고 위쪽 막대에 알린다.
       선생님용에도 학생용과 같은 자리에 답 칸이 있다(2026-12-24). 「정답」을 누르면 정답은 답 칸 아래에 나온다.
       선생님용에 적은 답은 'soda-lehrer-ans|…'에 따로 저장하고 서버에 올리지 않는다(sync.js 의 SKIP_PRE). 선생님 컴퓨터에서 학생이
       로그인해도 학생 기록에 섞이지 않게 하려는 것이다. 인쇄에서 「정답 보기」를 켰으면 빈 칸의 줄은 찍지 않는다.
       학생이 주소에 ?lehrer=1 을 붙여도 선생님 통과 로그인이 없으므로 학생용으로 열린다. */
  function lehrerWanted() { return ss(LEHRER_KEY) === '1'; }
  var lehrerMemo = null, KMODE = 'stu';
  /* 선생님 확인: 통과 로그인의 키로 확인 파일을 연다. Pages에 아직 반영되지 않은 새 확인 파일은 저장소 원본(raw)에서 읽는다 */
  function lehrerOk() {
    var s = null, now = Date.now();
    try { s = JSON.parse(localStorage.getItem('soda-portal:session') || 'null'); } catch (e) {}
    if (!s || s.v !== 1 || s.t !== 1 || typeof s.sid !== 'string' || !/^[0-9a-f]{8,64}$/.test(s.sid) || typeof s.k !== 'string' || !(s.exp > now)) return Promise.resolve(false);
    var id = s.sid + '|' + s.k;
    if (lehrerMemo && lehrerMemo.id === id) return lehrerMemo.p;
    var p = (async function () {
      var subtle = window.crypto && window.crypto.subtle, enc = new TextEncoder(), key, i;
      if (!subtle) return false;
      try { key = await subtle.importKey('raw', b64ToBytes(s.k), 'AES-GCM', false, ['decrypt']); } catch (e) { return false; }
      var urls = ['/SODA-LERNPORTAL/data/' + s.sid + '.bin', 'https://raw.githubusercontent.com/SophiaDeutschAkademie/SODA-LERNPORTAL/main/data/' + s.sid + '.bin'];
      /* 파일을 받았으면 거기서 결정한다(키가 틀리면 원본을 봐도 같다). 받지 못했을 때만 다음 주소를 본다 */
      for (i = 0; i < urls.length; i++) {
        var buf = null;
        try { var r = await fetch(urls[i], { cache: 'no-store' }); if (r.ok) buf = new Uint8Array(await r.arrayBuffer()); } catch (e) {}
        if (!buf || buf.length < 29) continue;
        try {
          var pt = await subtle.decrypt({ name: 'AES-GCM', iv: buf.subarray(16, 28), additionalData: enc.encode(s.sid) }, key, buf.subarray(28));
          var d = JSON.parse(new TextDecoder().decode(pt));
          return !!d && d.role === 'teacher';
        } catch (e) { return false; }
      }
      return false;
    })();
    lehrerMemo = { id: id, p: p };
    p.then(function (ok) { if (!ok && lehrerMemo && lehrerMemo.id === id) lehrerMemo = null; });
    return p;
  }
  /* 챕터를 열 화면: 'stu' 학생용, 'lehrer' 선생님용, 'stu-x' 선생님용으로 열려 했으나 확인이 안 되어 학생용 */
  async function kursMode() {
    if (!lehrerWanted()) return 'stu';
    say('선생님용 화면을 확인하는 중입니다…');
    var ok = false;
    try { ok = await Promise.race([lehrerOk(), new Promise(function (r) { setTimeout(function () { r(false); }, 8000); })]); } catch (e) {}
    return ok ? 'lehrer' : 'stu-x';
  }
  /* Arbeitsblatt 답 칸 (챕터 안에서 실행). STAGE 로 요소를 주면 그 요소에 정답 빼기 · 답 칸 넣기만 한다(위 창의 stuStage 가 씀).
     챕터 안에서는 혹시 남은 정답을 빼고(위 창에서 손대지 못한 경우) 답 칸을 저장 · 불러오기 · 지우기와 이어 준다.
     LEHRER 가 참이면 선생님용: 정답과 「정답」 버튼을 두고 답 칸만 넣는다. */
  function sodaAns(STAGE, LEHRER) {
    var HIDE = '.a5-an, .a5-pk, .a5-tip, .a5-teacher, .teacher-only, #ansBtn, #abAns';
    var NONE = '쓰는 칸은 없습니다.', NOW = '답은 문항 아래 칸에 적습니다.';
    function each(l, f) { Array.prototype.forEach.call(l, f); }
    function kid(el, cls) { for (var i = 0; i < el.children.length; i++) if (el.children[i].classList.contains(cls)) return el.children[i]; return null; }
    function box(d, k, lab) {
      var w = d.createElement('div'), t = d.createElement('textarea'), m = d.createElement('div');
      w.className = 'soda-aw'; w.setAttribute('data-k', k);
      t.className = 'soda-at'; t.setAttribute('rows', '1'); t.setAttribute('lang', 'de');
      t.setAttribute('autocomplete', 'off'); t.setAttribute('autocapitalize', 'sentences'); t.setAttribute('autocorrect', 'off'); t.setAttribute('spellcheck', 'false');
      t.setAttribute('placeholder', '독일어로 답을 적습니다.'); t.setAttribute('aria-label', lab);
      m.className = 'soda-am'; m.setAttribute('aria-hidden', 'true');
      w.appendChild(t); w.appendChild(m);
      return w;
    }
    /* 답 칸 자리: 학생용은 문항 끝. 선생님용은 정답 바로 앞, 문법 문항(gram)은 원래 있는 적는 칸처럼 「정답」 버튼 앞 */
    function put(c, w, gram) { c.insertBefore(w, (gram && kid(c, 'a5-pk')) || kid(c, 'a5-an')); }
    function mark(A) {
      var d = A.ownerDocument || document;
      if (!LEHRER) {
        each(A.querySelectorAll(HIDE), function (el) { if (el.parentNode) el.parentNode.removeChild(el); });
        A.classList.remove('show-ans');
      }
      each(A.querySelectorAll('[data-a5="t1"] .a5-intro'), function (p) {
        var w = d.createTreeWalker(p, 4, null, false), n;
        while ((n = w.nextNode())) if (n.data.indexOf(NONE) >= 0) n.data = n.data.replace(NONE, NOW);
      });
      each(A.querySelectorAll('ol.a5-cues'), function (ol, k) {
        each(ol.children, function (li, i) {
          var c = kid(li, 'a5-cue');
          if (!c) return;
          if (!LEHRER && c.classList.contains('soda-c1')) c.classList.add('soda-np');
          if (!c.querySelector('.soda-aw')) put(c, box(d, li.getAttribute('data-k') || 't1-' + k + '-' + i, '문형 ' + (k + 1) + ' · ' + (i + 1) + '번 답'));
        });
      });
      each(A.querySelectorAll('ol.a5-gram'), function (ol, k) {
        each(ol.children, function (li, i) {
          var c = kid(li, 'a5-cue');
          if (!c || c.querySelector('input, textarea, .soda-aw')) return;
          put(c, box(d, 't3-' + k + '-' + i, '문법 ' + (i + 1) + '번 답'), true);
        });
      });
      if (!LEHRER) A.setAttribute('data-soda-stu', '');
    }
    if (STAGE) { mark(STAGE); return; }
    if (window.__sodaAns) return; window.__sodaAns = 1;
    function init() {
      var A = document.getElementById('v-arb'); if (!A) return;
      mark(A);
      if (!LEHRER) try { new MutationObserver(function () { if (A.classList.contains('show-ans')) A.classList.remove('show-ans'); }).observe(A, { attributes: true, attributeFilter: ['class'] }); } catch (e) {}
      var ey = A.querySelector('.tp-eyebrow'), hh = A.querySelector('.tp-h');
      var KEY = (LEHRER ? 'soda-lehrer-ans|' : 'soda-ans|') + (ey ? ey.textContent : '').replace(/\s+/g, ' ').trim() + '|' + (hh ? hh.textContent : '').replace(/\s+/g, ' ').trim();
      var badge = document.getElementById('saveBadge'), bt, boxes = [], keep = {}, saved = null, last = null, clearing = false;
      try { last = localStorage.getItem(KEY); saved = JSON.parse(last || '{}'); } catch (e) {}
      if (!saved || typeof saved !== 'object' || Array.isArray(saved)) saved = {};
      function flash() { if (!badge) return; badge.classList.add('show'); clearTimeout(bt); bt = setTimeout(function () { badge.classList.remove('show'); }, 1200); }
      /* 박스 높이는 박스 안에 깔아 둔 보이지 않는 같은 글(.soda-am)이 정한다. 끝에 폭 없는 글자를 붙여 마지막 빈 줄도 높이를 갖게 한다 */
      function mirror(b) { var v = b.t.value; b.mt.data = v + String.fromCharCode(8203); b.w.classList.toggle('has', !!v.trim()); }
      /* 브라우저 차이로 입력 칸의 글이 더 길게 나오면 그만큼 박스를 더 키운다 */
      function fit(b) {
        var t = b.t;
        if (b.w.style.minHeight) b.w.style.minHeight = '';
        if (t.scrollHeight > t.clientHeight + 1) b.w.style.minHeight = (t.scrollHeight + (b.w.offsetHeight - b.w.clientHeight)) + 'px';
        if (t.scrollTop) t.scrollTop = 0;
      }
      function save(quiet) {
        var o = {}, k, s;
        for (k in keep) if (Object.prototype.hasOwnProperty.call(keep, k)) o[k] = keep[k];
        boxes.forEach(function (b) { if (b.t.value.trim()) o[b.k] = b.t.value; });
        s = Object.keys(o).length ? JSON.stringify(o) : null;
        if (s === last) return;
        last = s;
        try { if (s === null) localStorage.removeItem(KEY); else localStorage.setItem(KEY, s); } catch (e) {}
        if (!quiet) flash();
      }
      each(A.querySelectorAll('.soda-aw'), function (w) {
        var t = w.querySelector('.soda-at'), m = w.querySelector('.soda-am'), k = w.getAttribute('data-k');
        if (!t || !m || !k) return;
        var b = { w: w, t: t, k: k, mt: document.createTextNode('') };
        m.textContent = ''; m.appendChild(b.mt);
        t.value = typeof saved[k] === 'string' ? saved[k] : '';
        w.__sodaAns = b; boxes.push(b);
        mirror(b);
        t.addEventListener('input', function () { mirror(b); fit(b); save(); });
      });
      /* 지금 화면에 없는 칸의 값은 건드리지 않고 그대로 둔다 */
      var have = {}; boxes.forEach(function (b) { have[b.k] = 1; });
      Object.keys(saved).forEach(function (k) { if (!have[k]) keep[k] = saved[k]; });
      /* 박스 너비가 바뀌면(창 크기, 글씨 크기) 높이를 다시 맞춘다 */
      try {
        var ro = new ResizeObserver(function (es) { es.forEach(function (e) { var b = e.target.__sodaAns; if (b) fit(b); }); });
        boxes.forEach(function (b) { ro.observe(b.w); });
      } catch (e) {
        window.addEventListener('resize', function () { boxes.forEach(fit); });
      }
      /* 「답안 지우기」: 챕터가 띄우는 확인 창에서 확인을 누른 경우에만 이 칸들도 비운다 */
      if (document.getElementById('abClear') && typeof window.confirm === 'function') {
        document.addEventListener('click', function (e) {
          var x = e.target;
          if (x && x.closest && x.closest('#abClear')) { clearing = true; setTimeout(function () { clearing = false; }, 0); }
        }, true);
        var orig = window.confirm;
        window.confirm = function () {
          var ok = orig.apply(window, arguments);
          if (ok && clearing) setTimeout(function () { boxes.forEach(function (b) { b.t.value = ''; mirror(b); fit(b); }); keep = {}; save(true); }, 0);
          return ok;
        };
      }
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  }
  /* 학생용: 챕터 본문에서 Arbeitsblatt 부분만 떼어 DOMParser 로 읽고, 문항 글 고치기(sodaCue, 있을 때) → 정답 빼기 · 답 칸 넣기(sodaAns)를 한 뒤
     다시 끼운다. 잘라 낸 부분이 Arbeitsblatt 하나로 읽히지 않거나 무엇이든 잘못되면 손대지 않는다(그때는 챕터 안의 sodaAns 가 같은 일을 한다) */
  var ANS_HIDE = '.a5-an, .a5-pk, .a5-tip, .a5-teacher, .teacher-only, #ansBtn, #abAns';
  function sectionEnd(s, a) {
    var re = /<!--[\s\S]*?-->|<(script|style|textarea|title)\b[^>]*>[\s\S]*?<\/\1\s*>|<(\/?)section\b[^>]*>/gi, d = 0, m;
    re.lastIndex = a;
    while ((m = re.exec(s))) {
      if (m[2] === undefined) continue;
      if (m[2] === '/') { d--; if (d === 0) return m.index + m[0].length; if (d < 0) return -1; }
      else d++;
    }
    return -1;
  }
  function stuStage(html) {
    try {
      var m = /<section\b[^>]*?\sid\s*=\s*(["']?)v-arb\1[\s>\/]/i.exec(html);
      if (!m || typeof DOMParser === 'undefined') return html;
      var a = m.index, b = sectionEnd(html, a);
      if (b < 0) return html;
      var doc = new DOMParser().parseFromString('<!DOCTYPE html><html><head></head><body>' + html.slice(a, b) + '</body></html>', 'text/html');
      var A = doc.body.firstElementChild;
      if (!A || A.id !== 'v-arb' || doc.body.children.length !== 1) return html;
      if (typeof sodaCue === 'function') sodaCue(A);
      sodaAns(A);
      if (A.querySelector(ANS_HIDE) || !A.hasAttribute('data-soda-stu')) return html;
      return html.slice(0, a) + A.outerHTML + html.slice(b);
    } catch (e) { return html; }
  }
  /* 답 칸: 학습지의 적는 박스(.a5-box)와 같은 모양. 한 줄 배치(sodaCue)에서 답 칸은 문항 아래에 온다.
     학생용은 「정답」 칸이 없으므로 태그 · 문항 두 칸이다(STU_CSS 는 학생용에만). 선생님용은 정답을 답 칸 아래 줄에 둔다(LEHRER_CSS) */
  var STU_CSS = '#v-arb .a5-an,#v-arb .a5-pk,#v-arb .a5-tip,#v-arb .a5-teacher,#v-arb .teacher-only,#v-arb #ansBtn,#v-arb #abAns{display:none!important}\n';
  var LEHRER_CSS = '\n#v-arb .ab5 .a5-cue.soda-c1>.a5-an{grid-row:3}'
    + '\n@media print{#v-arb.show-ans .soda-aw:not(.has){display:none!important}}';
  var ANS_CSS = (function () {
    var S = '#v-arb .ab5';
    return [
      '#v-arb .soda-aw{display:block;position:relative;min-width:0;margin-top:.5em;border:1.5px solid var(--sand,#DECDB0);border-radius:10px;background:#fff;font-family:var(--serif,Georgia,serif);font-size:16.5px;font-weight:600;line-height:1.6;color:var(--ochre-ink,#85571F);text-align:left;transition:border-color .15s,box-shadow .15s}',
      '#v-arb .soda-aw:hover{border-color:#C7B38F}',
      '#v-arb .soda-aw:focus-within{border-color:var(--ochre,#B87830);box-shadow:0 0 0 3px rgba(184,120,48,.16)}',
      '#v-arb .soda-aw>.soda-at,#v-arb .soda-aw>.soda-am{box-sizing:border-box;min-width:0;margin:0;padding:7px 12px;border:0;font:inherit;letter-spacing:normal;color:inherit;white-space:pre-wrap;overflow-wrap:anywhere;word-break:normal;text-align:left;text-indent:0;text-transform:none;-webkit-hyphens:manual;hyphens:manual}',
      '#v-arb .soda-aw>.soda-at{display:block;position:absolute;left:0;top:0;width:100%;height:100%;resize:none;overflow:hidden;background:transparent;outline:0;border-radius:9px;box-shadow:none;-webkit-appearance:none;appearance:none}',
      '#v-arb .soda-aw>.soda-at::placeholder{font-family:var(--sans,sans-serif);font-size:.85em;font-weight:500;color:#9C9483;opacity:1}',
      '#v-arb .soda-aw>.soda-am{display:block;visibility:hidden;pointer-events:none;-webkit-user-select:none;user-select:none;min-height:calc(1.6em + 14px)}',
      S + ' .a5-cues>li>.a5-cue.soda-c1.soda-np{grid-template-columns:max-content minmax(0,1fr)}',
      S + ' .a5-cue.soda-c1>.soda-aw{grid-column:2/-1;grid-row:2}',
      S + ' .a5-cues>li.soda-gi>.a5-cue.soda-c1.soda-np{grid-template-columns:minmax(0,1fr)}',
      S + ' .a5-cues>li.soda-gi>.a5-cue.soda-c1>.soda-aw{grid-column:1/-1}',
      '@media screen and (max-width:640px){' + S + ' .a5-cues>li>.a5-cue.soda-c1.soda-np{grid-template-columns:minmax(0,1fr)}' + S + ' .a5-cue.soda-c1>.soda-aw{grid-column:1/-1}}',
      '@media screen{html[data-device="phone"] ' + S + ' .a5-cues>li>.a5-cue.soda-c1.soda-np{grid-template-columns:minmax(0,1fr)}html[data-device="phone"] ' + S + ' .a5-cue.soda-c1>.soda-aw{grid-column:1/-1}}',
      '@media print{#v-arb .soda-aw{border:0!important;border-bottom:1px solid #CFC8B6!important;border-radius:0!important;box-shadow:none!important;background:none!important;margin-top:2pt;font-size:10.5pt;line-height:1.5;break-inside:avoid}#v-arb .soda-aw>.soda-at{display:none!important}#v-arb .soda-aw>.soda-am{visibility:visible!important;padding:1pt 3pt!important;min-height:7mm!important}}'
    ].join('\n');
  })();
  var ANS_INJECT = '<style data-soda-ans>' + STU_CSS + ANS_CSS + '</style><script>(' + sodaAns.toString() + ')();<\/script>';
  var ANS_INJECT_L = '<style data-soda-ans>' + ANS_CSS + LEHRER_CSS + '</style><script>(' + sodaAns.toString() + ')(null,true);<\/script>';
  /* 위 창: 선생님용으로 연 탭은 표지 · 목록 · 비밀번호 화면에 「선생님용」을, 챕터 위쪽 막대에 지금 화면(선생님용 / 확인 안 됨)을 보여 준다 */
  (function () {
    var st = document.createElement('style');
    st.textContent = '.tmode{display:inline-block;margin-left:10px;padding:2px 10px;border-radius:99px;background:var(--navy,#2E3A55);color:#fff;font-size:11px;font-weight:700;letter-spacing:.06em;line-height:1.55;vertical-align:1px;text-transform:none}'
      + '.fsmode{margin-right:auto;display:inline-flex;align-items:center;height:26px;padding:0 11px;border-radius:99px;background:var(--navy,#2E3A55);color:#fff;font-size:12px;font-weight:700;letter-spacing:.02em;line-height:1;white-space:nowrap}'
      + '.fsmode.x{background:#fff;color:var(--red,#AA483C);border:1px solid #E2C2BD}'
      + '@media (max-width:400px){.fsmode .lg{display:none}}';
    document.head.appendChild(st);
    if (!lehrerWanted()) return;
    Array.prototype.forEach.call(document.querySelectorAll('#cover .eyebrow, #list .eyebrow'), function (e) {
      var t = document.createElement('span'); t.className = 'tmode'; t.textContent = '선생님용'; e.appendChild(t);
    });
  })();
  function modeBadge(bar) {
    if (KMODE !== 'lehrer' && KMODE !== 'stu-x') return;
    var b = document.createElement('span');
    b.className = 'fsmode' + (KMODE === 'lehrer' ? '' : ' x');
    if (KMODE === 'lehrer') { b.textContent = '선생님용'; b.title = '선생님용 화면입니다. Explikation에는 직역 · 번역 · 낱말 설명이, Arbeitsblatt에는 정답 버튼이 있습니다.'; }
    else { b.innerHTML = '<span class="lg">선생님&nbsp;</span>확인 안 됨'; b.title = '이 브라우저에서 선생님 확인을 하지 못해 학생용 화면으로 열었습니다. 학습 포탈 관리자 화면의 선생님용 버튼으로 다시 여십시오.'; }
    bar.insertBefore(b, bar.firstChild);
  }
  /* ⟪/soda-ans⟫ */
  /* 본문 안의 말하기 연습 링크(#ueb-…)를 누르는 순간, 이 챕터를 연 것을 말하기 앱에 넘긴다(아래 SODA_SPRECHEN). 연습 코드가 본문에 들어 있는 예전 챕터에서도 듣는다 */
  function sodaSp() {
    function go(e) {
      var a = e.target && e.target.closest ? e.target.closest('a[href*="sprechen/"][href*="#ueb-"]') : null;
      if (a) try { window.parent.SODA_SPRECHEN(); } catch (x) {}
    }
    document.addEventListener('pointerdown', go, true); document.addEventListener('click', go, true);
  }
  var SP_INJECT = '<script>(' + sodaSp.toString() + ')();<\/script>';
  function injectFS(html) {
    html = html.replace(/(\/SODA-LERNPORTAL\/kurs\/[\w.-]+\.(?:js|css))(?=["'])/g, '$1?v=' + V);
    /* Übungen: 문제 앞 레벨 표시(A1·A2·B1·B2 배지)를 그리지 않는다 — 문제 카드의 LevelBadge, Teil 6 쓰기 과제의 badge() */
    html = html.replace(/(const LevelBadge = \(\{\s*level\s*\}\) => \{)/g, '$1 return null;')
      .replace(/(function badge\(l\)\s*\{)(\s*var c = LV\[l\] \|\| LV\.A2;)/g, '$1 return null;$2');
    /* 문장 만들기 카드 섞기(sodaMix)는 챕터 데이터보다 먼저 준비되어야 하므로 <head> 바로 뒤에 넣는다 */
    var hm = /<head(\s[^>]*)?>/i.exec(html);
    if (hm) html = html.slice(0, hm.index + hm[0].length) + MIX_INJECT + SP_INJECT + (html.indexOf('/SODA-LERNPORTAL/sync.js') < 0 ? SYNC_INJECT : '') + restoreView() + html.slice(hm.index + hm[0].length);
    var h = html.indexOf('</head>');
    if (h >= 0) html = html.slice(0, h) + DEV_INJECT + '<style data-soda-justify>' + JUSTIFY_CSS + '</style>' + PRINT_INJECT + CUE_INJECT + (KMODE === 'lehrer' ? ANS_INJECT_L : ANS_INJECT) + html.slice(h);
    var i = html.lastIndexOf('</body>');
    return i < 0 ? html + FS_INJECT : html.slice(0, i) + FS_INJECT + html.slice(i);
  }
  function fsBar(f) {
    var bar = document.createElement('div');
    bar.className = 'fsbar'; bar.setAttribute('role', 'toolbar'); bar.setAttribute('aria-label', '글씨 크기');
    bar.innerHTML = '<button type="button" class="fsprint" title="인쇄 / PDF 저장" aria-label="인쇄하기"><svg width="15" height="15" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round"><path d="M4.5 6V2.5h7V6"/><rect x="2" y="6" width="12" height="5.5" rx="1.2"/><path d="M4.5 9.5h7v4h-7z"/></svg><span>인쇄</span></button>'
      + '<span class="fsl" aria-hidden="true">글씨 크기</span><div class="fsg">'
      + '<button type="button" class="fsm" aria-label="글씨 작게">가</button>'
      + '<button type="button" class="fsv" aria-label="기본 크기로 되돌리기"></button>'
      + '<button type="button" class="fsp" aria-label="글씨 크게">가</button></div>';
    var bm = bar.querySelector('.fsm'), bv = bar.querySelector('.fsv'), bp = bar.querySelector('.fsp'), bpr = bar.querySelector('.fsprint');
    modeBadge(bar);
    bpr.addEventListener('click', function () { try { var w = f.contentWindow; w.focus(); w.print(); } catch (e) {} });
    f.addEventListener('load', function () { try { bar.setAttribute('data-view', viewOf(f.contentWindow)); } catch (e) {} });
    /* 인쇄하면 탭 제목이 PDF 파일 이름이 된다. | 는 파일 이름에 쓸 수 없어 밑줄로 바뀌므로 인쇄하는 동안만 · 로 바꾼다 */
    f.addEventListener('load', function () {
      var w = f.contentWindow, t = '';
      try {
        w.addEventListener('beforeprint', function () { t = document.title; document.title = t.replace(/ \| /g, ' · '); });
        w.addEventListener('afterprint', function () { if (t) document.title = t; t = ''; });
      } catch (e) {}
    });
    function push() { try { if (f.contentWindow && f.contentWindow.__sodaFS) f.contentWindow.__sodaFS(fsGet()); } catch (e) {} }
    function paint() {
      var v = fsGet(), k = FS_STEPS.indexOf(v);
      bv.textContent = Math.round(v * 100) + '%';
      bm.disabled = k <= 0; bp.disabled = k >= FS_STEPS.length - 1;
    }
    function step(dlt) {
      var k = FS_STEPS.indexOf(fsGet()) + dlt;
      if (k < 0 || k >= FS_STEPS.length) return;
      fsSet(FS_STEPS[k]); paint(); push();
    }
    bm.addEventListener('click', function () { step(-1); });
    bp.addEventListener('click', function () { step(1); });
    bv.addEventListener('click', function () { fsSet(1); paint(); push(); });
    f.addEventListener('load', push);
    paint();
    return bar;
  }

  /* ───── 저장해 둔 비밀번호 (이 탭에서만, 과정마다 따로) ─────
     학습 포탈 관리자 화면은 새 탭을 열면서 sessionStorage 'pw'+챕터 번호에 비밀번호를 넣어 준다. 그 값도 읽되, 다른 과정의 값일 수 있으므로 맞지 않으면 조용히 넘어간다 */
  function pwKey(no) { return 'soda-kurs:pw:' + LVK + ':' + no; }
  function drop(k) { try { sessionStorage.removeItem(k); } catch (e) {} }
  /* 관리자 기기(B1 · C1): 주소 뒤에 ?admin=on 으로 한 번 열어 등록하면(?admin=off 로 해제) 정한 챕터는 처음 한 번 입력한 비밀번호를 이 기기에 기억한다.
     학생 기기에는 아무것도 저장되지 않는다 */
  var ADM = Array.isArray(KURS.admin) ? KURS.admin : null, ADMIN_FLAG = 'soda-' + LVK + '-admin', ADMIN_PW = 'soda-' + LVK + '-apw-';
  function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} return null; }
  function admKey(m) { var n = parseInt(m.no, 10); return ADM && ls(ADMIN_FLAG) === '1' && n >= ADM[0] && n <= ADM[1] ? ADMIN_PW + n : ''; }
  (function () {
    var q = ADM && /[?&]admin=(on|off)\b/.exec(location.search);
    if (!q) return;
    if (q[1] === 'on') ls(ADMIN_FLAG, '1');
    else { ls(ADMIN_FLAG, null); for (var n = ADM[0]; n <= ADM[1]; n++) ls(ADMIN_PW + n, null); }
    try { history.replaceState(null, '', location.pathname + location.hash); } catch (e) {}
  })();
  var wrongPw = {};
  function savedPw(m) {
    var a = admKey(m), c = [ss(pwKey(m.no)), a && ls(a), ss('pw' + m.no)];
    for (var i = 0; i < c.length; i++) if (c[i] && !wrongPw[m.no + '|' + c[i]]) return c[i];
    return '';
  }

  /* ───── 말하기 연습으로 넘기는 열쇠 (2026-12-27) ─────
     챕터의 말하기 연습(SODA-Lehrwerk sprechen/#ueb-b2-05)은 비밀번호로 연 챕터에서만 할 수 있다. 챕터 안에서 「말하기 연습 열기」를 누르면(위 sodaSp)
     이 챕터를 푼 열쇠를 잠깐 localStorage 'soda-kurs:auf' 에 둔다. 새로 열린 말하기 연습이 바로 꺼내 지우고 말하기 서버에 보내면, 서버가 그 열쇠로 챕터 본문이
     실제로 풀리는지 확인하고 이 학생에게 그 챕터를 연다(열쇠는 서버에도 남기지 않는다). 아무도 꺼내지 않으면 2분 뒤에 지운다. 학습 저장(sync.js)은 이 값을 올리지 않는다 */
  var AUF = 'soda-kurs:auf', AUF_MS = 120000, aufT = 0, kapKey = null;
  function aufDrop(old) {
    try { var o = JSON.parse(localStorage.getItem(AUF) || 'null'); if (o && (!old || !(Date.now() - o.t < AUF_MS))) localStorage.removeItem(AUF); } catch (e) { try { localStorage.removeItem(AUF); } catch (x) {} }
  }
  aufDrop(true);
  window.SODA_SPRECHEN = function () {
    if (!reading || !kapKey) return;
    try { localStorage.setItem(AUF, JSON.stringify({ e: 'ueb-' + LVK + '-' + reading.no, k: btoa(String.fromCharCode.apply(null, new Uint8Array(kapKey))), t: Date.now() })); } catch (e) { return; }
    clearTimeout(aufT); aufT = setTimeout(aufDrop, AUF_MS);
  };

  /* ───── 챕터 읽기 화면 ───── */
  var OPEN = 'soda-kurs:open:' + LVK, lastHtml = null, reading = null, viewNow = '', viewWant = '', notizNow = null;
  function noteOpen() { ss(OPEN, reading ? JSON.stringify({ no: reading.no, view: viewNow }) : ''); }
  /* 새로고침했거나 다른 기기에서 저장한 내용을 받아 챕터를 다시 그릴 때, 보던 파트로 돌아가게 알린다 */
  function restoreView() { return /^(exp|arb|ueb)$/.test(viewWant) ? '<script>window.SODA_VIEW0="' + viewWant + '"<\/script>' : ''; }
  window.SODA_SYNC_RELOAD = function () {
    var f = $('reader').querySelector('iframe');
    if (!f) return true; /* 열린 챕터가 없으면 다시 그릴 것도 없습니다 */
    if (!lastHtml) return false;
    viewWant = viewNow;
    f.srcdoc = injectFS(lastHtml);
    return true;
  };
  /* 공통 파일로 나누기 전의 챕터(음원을 본문에 끼워 넣던 것)를 만나면 예전처럼 끼워 넣는다 */
  async function inlineOld(m, got) {
    var html = got.html, i, re = /<!--SODA-SHARED-(\d+)-->/g, mm, need = {};
    while ((mm = re.exec(html))) need[mm[1]] = 1;
    var ks = Object.keys(need);
    for (i = 0; i < ks.length; i++) { var t = new TextDecoder().decode(await getBytes('shared ' + ks[i] + '.txt')); html = html.split('<!--SODA-SHARED-' + ks[i] + '-->').join(t); }
    if (html.indexOf('/SODA-LERNPORTAL/kurs/kapitel.js') >= 0) return html;
    for (i = 0; i < (m.audio || []).length; i++) {
      var id = m.audio[i].id, tag = '<!--SODA-AUDIO-' + id + '-->';
      if (html.indexOf(tag) < 0) continue;
      var u8 = new Uint8Array(await (await fetch(await got.audio.get(id))).arrayBuffer()), parts = [], step = 32760;
      for (var k = 0; k < u8.length; k += step) parts.push(btoa(String.fromCharCode.apply(null, u8.subarray(k, k + step))));
      var b64 = parts.join(''); html = html.replace(tag, function () { return b64; });
    }
    return html;
  }
  function openReader(m, got, mode, view) {
    closeReader(true);
    KMODE = mode || 'stu';
    var html = got.html;
    if (KMODE !== 'lehrer') html = stuStage(html);
    lastHtml = html; reading = m; kapKey = got.kb || null; viewNow = view || ''; viewWant = view || '';
    window.SODA_AUDIO = got.audio;
    notizNow = got.notiz; window.SODA_NOTIZ = KMODE === 'lehrer' ? got.notiz.save : null;
    $('reader').removeAttribute('data-bar');
    var f = document.createElement('iframe');
    f.srcdoc = injectFS(html); f.title = '챕터 본문'; f.setAttribute('allow', 'autoplay');
    $('reader').appendChild(fsBar(f)); $('reader').appendChild(f); $('reader').className = 'on';
    document.body.style.overflow = 'hidden';
    document.title = kapName(m);
    try { history.replaceState({ read: 1 }, '', '#read'); } catch (e) {}
    noteOpen();
  }
  function closeReader(silent) {
    var r = $('reader');
    if (r.className !== 'on') return;
    r.className = ''; r.textContent = ''; r.removeAttribute('data-bar');
    if (window.SODA_AUDIO) { try { window.SODA_AUDIO.close(); } catch (e) {} window.SODA_AUDIO = null; }
    if (notizNow) { notizNow.close(); notizNow = null; } window.SODA_NOTIZ = null;
    lastHtml = null; reading = null; kapKey = null; viewNow = ''; viewWant = ''; noteOpen();
    document.body.style.overflow = '';
    document.title = TITLE;
    if (!silent) show('list');
  }
  var TITLE = document.title;

  async function tryOpen(m, pass, o) {
    if (busy) return; busy = true;
    o = o || {};
    var again = false;
    $('go').disabled = true; $('pw').disabled = true; say('준비하는 중입니다…');
    await frame();
    try {
      var got = await decrypt(m, pass), mode = await kursMode();
      if (got.html.indexOf('/SODA-LERNPORTAL/kurs/kapitel.js') < 0) got.html = await inlineOld(m, got);
      if (mode === 'lehrer') {
        var le = await got.lehrer(), hd = got.html.indexOf('</head>');
        if (le && hd >= 0) got.html = got.html.slice(0, hd) + le + got.html.slice(hd);
      }
      ss(pwKey(m.no), pass);
      if (admKey(m)) ls(admKey(m), pass);
      if (cur !== m || root.getAttribute('data-page') !== 'lock') { got.audio.close(); return; } /* 여는 동안 목록으로 돌아갔다 */
      say(''); openReader(m, got, mode, o.view);
    } catch (e) {
      if (e && e.wrong) {
        wrongPw[m.no + '|' + pass] = 1;
        if (ss(pwKey(m.no)) === pass) drop(pwKey(m.no));
        if (admKey(m) && ls(admKey(m)) === pass) ls(admKey(m), null);
        if (o.auto) { var nx = savedPw(m); say(''); if (nx) { again = true; busy = false; tryOpen(m, nx, o); return; } }
        else { say('비밀번호가 맞지 않습니다. 다시 입력해 주세요.', true); $('pw').classList.add('bad'); }
      } else {
        if (!$('pw').value) $('pw').value = pass; /* 「열기」만 다시 누르면 되게 */
        if (e && e.message === 'file') say('이 파일은 웹 주소(GitHub Pages)에서 열어야 합니다. 내려받은 파일로는 열리지 않습니다.', true);
        else if (e && e.message === 'unsupported') say('이 브라우저에서는 열 수 없습니다. Chrome, Safari, Edge 최신 버전으로 열어 주세요.', true);
        else if (e && e.message === 'net') say('챕터를 받지 못했습니다. 인터넷 연결을 확인하고 「열기」를 다시 눌러 주세요.', true);
        else if (e && e.message === 'fetch') say('챕터 파일을 찾지 못했습니다. 페이지를 새로고침한 뒤 다시 시도해 주세요. 계속 안 되면 선생님께 알려 주세요.', true);
        else say('챕터를 여는 중 문제가 생겼습니다. 페이지를 새로고침한 뒤 다시 시도해 주세요.', true);
      }
    } finally {
      if (!again) { busy = false; $('go').disabled = false; $('pw').disabled = false; if (root.getAttribute('data-page') === 'lock' && $('reader').className !== 'on') { $('pw').focus(); if ($('pw').value) $('pw').select(); } }
    }
  }

  function openLock(m) {
    cur = m;
    $('lock-e').textContent = 'Deutsch ' + LV + ' · Kapitel ' + m.no + (lehrerWanted() ? ' · 선생님용' : '');
    $('lock-t').textContent = m.title; $('lock-s').textContent = m.topic || '';
    $('pw').value = ''; $('pw').classList.remove('bad'); say('');
    show('lock');
    textOf(m).catch(function () {});
    var saved = savedPw(m);
    if (!saved) $('pw').focus();
    return saved;
  }
  function byNo(no) { for (var i = 0; i < META.length; i++) if (+META[i].no === +no) return META[i]; return null; }
  function go(hash, st) { try { history.pushState(st || null, '', hash || location.pathname + location.search); } catch (e) {} }
  function put(hash) { try { history.replaceState(null, '', hash); } catch (e) {} }

  $('start').addEventListener('click', function () { go('#list'); show('list'); });
  $('toCover').addEventListener('click', function () { go(''); show('cover'); });
  $('toList').addEventListener('click', function () {
    if (history.state && history.state.lock) history.back(); else { put('#list'); show('list'); }
  });
  Array.prototype.forEach.call(document.querySelectorAll('.toc button'), function (b) {
    b.addEventListener('click', function () {
      if (busy) return;
      var m = META[+b.getAttribute('data-i')];
      go('#kapitel-' + m.no, { lock: 1 });
      var saved = openLock(m);
      if (saved) tryOpen(m, saved, { auto: 1 });
    });
  });
  $('f').addEventListener('submit', function (ev) {
    ev.preventDefault();
    var v = $('pw').value.trim(); $('pw').classList.remove('bad');
    if (v.length !== PWLEN) { say('비밀번호는 모두 ' + PWLEN + '자입니다.', true); $('pw').classList.add('bad'); return; }
    tryOpen(cur, v);
  });
  window.addEventListener('message', function (ev) {
    var f = $('reader').querySelector('iframe'), d = ev.data;
    if (!f || ev.source !== f.contentWindow || !d) return;
    var fb = $('reader').querySelector('.fsbar');
    if (d === 'soda-list') { closeReader(false); put('#list'); return; }
    if (d.soda === 'view') { if (fb) fb.setAttribute('data-view', d.view || ''); viewNow = d.view || ''; noteOpen(); return; }
    if (d.soda === 'bar') {
      $('reader').setAttribute('data-bar', d.hidden ? 'off' : 'on');
      if (fb) fb.style.marginTop = d.hidden ? (-fb.offsetHeight) + 'px' : '';
    }
  });
  /* 주소에 맞는 화면: #list 목록, #kapitel-03 비밀번호, #read 읽던 챕터(새로고침), 그 밖에는 표지 */
  function route(first) {
    var h = location.hash, k = /^#kapitel-(\d+)$/.exec(h), m, o = null, pw;
    if (h === '#read') {
      if (first) { try { o = JSON.parse(ss(OPEN) || 'null'); } catch (e) {} }
      m = o && byNo(o.no); pw = m && savedPw(m);
      if (m && pw) { put('#kapitel-' + m.no); openLock(m); tryOpen(m, pw, { auto: 1, view: o.view }); return; }
      put('#list'); show('list'); return;
    }
    if (k && (m = byNo(k[1]))) { pw = openLock(m); if (pw && first) tryOpen(m, pw, { auto: 1 }); return; }
    show(h === '#list' ? 'list' : 'cover');
  }
  window.addEventListener('popstate', function () { closeReader(true); route(false); });
  route(true);
})();
