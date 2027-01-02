/* SODA 과정 챕터 공통 코드 (A2·B1·B2·C1) — 1 파트 전환과 음원, 2 Explikation, 3 Übungen 쓰기(SODA_W), 4 직접 쓰는 문항(SODA_T)
   챕터 본문에는 자료(문장 해설 #sda-data, 문항 window.EXERCISE_DATA, 설정 window.SODA_UEB)만 있고, 움직임은 이 파일과 uebungen.js 가 맡는다.
   고친 뒤에는 shell.js 의 V 를 올린다. */
(function () {
  'use strict';
  var VIEWS = ['exp', 'arb', 'ueb'];
  var cur = null, saved = {};
  var root = document.documentElement;
  var SODA = window.SODA = {};

  /* ── 음원 ──
     음원은 챕터를 열 때 받지 않는다. 위 창(shell.js)의 SODA_AUDIO 가 부를 때 하나씩 받아 풀어 준다.
     예전 첫 화면이 열었을 때는 본문의 <script id="b64-…"> 에 base64 로 끼워져 있으므로 그것을 쓴다. */
  var up = null, made = {};
  try { up = window.parent && window.parent !== window ? window.parent.SODA_AUDIO || null : null; } catch (e) { up = null; }
  function inline(id) {
    var el = document.getElementById('b64-' + id), t = el ? el.textContent.replace(/\s+/g, '') : '';
    return !t || t.slice(0, 4) === '<!--' ? '' : t;
  }
  SODA.hasAudio = function (id) { try { return !!(inline(id) || (up && up.has(id))); } catch (e) { return false; } };
  /* 챕터에는 있는 음원인데 받을 길이 없음: 예전 첫 화면이 아직 열려 있는 경우. 새로고침하면 나온다 */
  SODA.staleAudio = function (id) { return !!document.getElementById('b64-' + id) && !SODA.hasAudio(id); };
  var progs = {};
  SODA.audio = function (id, prog) {
    if (prog) (progs[id] = progs[id] || []).push(prog);
    if (made[id]) return made[id];
    var b = inline(id), p;
    if (b) p = new Promise(function (ok) {
      var bin = atob(b), n = bin.length, a = new Uint8Array(n);
      for (var i = 0; i < n; i++) a[i] = bin.charCodeAt(i);
      ok(URL.createObjectURL(new Blob([a], { type: 'audio/mpeg' })));
    });
    else if (up && up.has(id)) p = up.get(id, function (x) { (progs[id] || []).forEach(function (f) { f(x); }); });
    else return Promise.reject(new Error('none'));
    made[id] = p;
    p.then(function () { delete progs[id]; }, function () { delete progs[id]; if (made[id] === p) delete made[id]; });
    return p;
  };
  /* 곧 쓸 음원을 미리 받아 둔다. 데이터 절약을 켠 기기에서는 받지 않는다(누를 때 받음). f: 다 받은 뒤에 할 일 */
  SODA.warm = function (id, f) {
    var c = navigator.connection;
    if ((c && c.saveData) || !SODA.hasAudio(id)) return;
    SODA.audio(id).then(function () { if (f) f(); }, function () {});
  };
  /* <audio> 하나와 음원 하나를 잇는다. tell(t) 로 상태를 알린다: t.state = none(음원 없음) · idle · loading(t.pct %) · ready · error
     run(f): 누른 순간에 부른다. 음원이 준비되면 f 를 한다. iOS 는 누른 순간에 재생을 시작한 <audio> 만 나중에 이어서 재생할 수 있으므로,
     받는 동안 소리 없는 음원을 먼저 재생해 둔다. */
  var MUTE = 'data:audio/wav;base64,UklGRrQBAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YZABAACA' + new Array(134).join('gICA');
  SODA.track = function (a, id, tell) {
    var t = { state: SODA.hasAudio(id) ? 'idle' : 'none', pct: 0, rate: 1 }, next = null, open = false;
    function say() { if (tell) tell(t); }
    t.load = function () {
      if (t.state !== 'idle' && t.state !== 'error') return;
      t.state = 'loading'; t.pct = 0; say();
      SODA.audio(id, function (p) { t.pct = p; say(); }).then(function (u) {
        function ok() {
          a.removeEventListener('loadedmetadata', ok); a.removeEventListener('error', no);
          t.state = 'ready'; a.playbackRate = t.rate; say();
          var f = next; next = null; if (f) f();
        }
        function no() { a.removeEventListener('loadedmetadata', ok); a.removeEventListener('error', no); next = null; t.state = 'error'; say(); }
        a.addEventListener('loadedmetadata', ok); a.addEventListener('error', no);
        a.preload = 'auto'; a.src = u; a.load();
      }).catch(function () { next = null; t.state = 'error'; say(); });
    };
    t.run = function (f) {
      if (t.state === 'none') return;
      if (t.state === 'ready') { f(); return; }
      if (!open) { open = true; try { a.src = MUTE; var p = a.play(); if (p && p.catch) p.catch(function () {}); } catch (e) {} }
      next = f; t.load();
    };
    t.setRate = function (r) { t.rate = r; a.playbackRate = r; };
    return t;
  };
  SODA.play = function (a) {
    Array.prototype.forEach.call(document.querySelectorAll('audio'), function (x) { if (x !== a && !x.paused) x.pause(); }); /* 한 번에 하나만 들린다 */
    var p = a.play(); if (p && p.catch) p.catch(function () {});
  };

  function jump(y) {
    try { window.scrollTo({ top: y, left: 0, behavior: 'instant' }); }
    catch (e) { window.scrollTo(0, y); }
  }
  function page() { return root.getAttribute('data-page') || 'cover'; }
  function setUrl(p, v, push) {
    var hash = p === 'view' ? '#' + v : p === 'toc' ? '#toc' : '';
    var url = location.href.split('#')[0] + hash;
    try { history[push ? 'pushState' : 'replaceState'](null, '', url); } catch (e) {}
  }
  function pauseAll(el) {
    Array.prototype.forEach.call(document.querySelectorAll('audio'), function (a) { if ((!el || !el.contains(a)) && !a.paused) a.pause(); });
  }

  /* 표지 · 차례 · 본문(세 파트) — 한 번에 한 쪽만 보인다 */
  function goPage(p, o) {
    o = o || {};
    var was = page();
    if (was === p) return;
    if (was === 'view') { if (cur) saved[cur] = window.scrollY; pauseAll(); }
    root.setAttribute('data-page', p);
    if (!o.pop) setUrl(p, null, true);
    jump(0);
    var f = p === 'toc' ? document.querySelector('.toc a') : p === 'cover' ? document.querySelector('.cover-start') : null;
    if (f) f.focus({ preventScroll: true });
  }
  function show(v, opts) {
    opts = opts || {};
    if (VIEWS.indexOf(v) < 0) return;
    var was = page();
    var changed = cur !== v;
    if (changed) {
      if (cur && was === 'view') saved[cur] = window.scrollY;
      var el = document.getElementById('v-' + v);
      VIEWS.forEach(function (k) {
        var on = k === v;
        document.getElementById('v-' + k).classList.toggle('on', on);
        var t = document.getElementById('tab-' + k);
        t.setAttribute('aria-selected', on ? 'true' : 'false');
        t.tabIndex = on ? 0 : -1;
      });
      pauseAll(el);
      cur = v;
      document.dispatchEvent(new CustomEvent('soda:view', { detail: v }));
    }
    if (opts.init) return;
    root.setAttribute('data-page', 'view');
    if (location.hash !== '#' + v) setUrl('view', v, was !== 'view' && !opts.pop);
    var y = null;
    if (was !== 'view' || opts.top) y = 0;
    else if (changed) y = saved[v] != null ? saved[v] : 0;
    if (y !== null) jump(y);
  }
  SODA.show = show;
  SODA.scrollToViewTop = function () { jump(0); };
  SODA.view = function () { return cur; };
  SODA.page = page;
  SODA.start = function () { goPage('toc'); };
  SODA.toc = function () { goPage('toc'); };
  SODA.cover = function () { goPage('cover'); };

  document.addEventListener('click', function (e) {
    var g = e.target.closest('[data-view-go]');
    if (g) { e.preventDefault(); show(g.getAttribute('data-view-go'), { top: !!g.closest('.toc') }); return; }
    if (e.target.closest('[data-start]')) { e.preventDefault(); SODA.start(); return; }
    if (e.target.closest('[data-back]')) { e.preventDefault(); SODA.toc(); return; }
    if (e.target.closest('[data-list]')) { e.preventDefault(); try { window.parent.postMessage('soda-list', '*'); } catch (x) {} }
  });
  document.querySelector('.vtabs').addEventListener('keydown', function (e) {
    var i = VIEWS.indexOf(cur), j = -1;
    if (e.key === 'ArrowRight') j = (i + 1) % VIEWS.length; else if (e.key === 'ArrowLeft') j = (i + VIEWS.length - 1) % VIEWS.length;
    if (j >= 0) { e.preventDefault(); show(VIEWS[j]); document.getElementById('tab-' + VIEWS[j]).focus(); }
  });
  function applyHash() {
    var h = location.hash.replace('#', '');
    if (VIEWS.indexOf(h) >= 0) show(h, { pop: true });
    else goPage(h === 'toc' ? 'toc' : 'cover', { pop: true });
  }
  window.addEventListener('popstate', applyHash);
  window.addEventListener('hashchange', applyHash);

  /* 처음 화면: 주소의 #파트, 또는 새로고침 뒤에 위 창이 알려 준 보던 파트(SODA_VIEW0) */
  var h0 = location.hash.replace('#', ''), v0 = VIEWS.indexOf(h0) >= 0 ? h0 : VIEWS.indexOf(window.SODA_VIEW0) >= 0 ? window.SODA_VIEW0 : '';
  show(v0 || 'exp', { init: true });
  if (v0) { root.setAttribute('data-page', 'view'); jump(0); }
})();
/* ───── Explikation: 문장별 해설 ───── */
(function () {
  'use strict';
  var D = JSON.parse(document.getElementById('sda-data').textContent);
  var V = document.getElementById('v-exp');
  /* 구어체 예문 앞의 이모지를 지우고 따옴표를 독일어식으로 */
  D.sentences.forEach(function (s) {
    s.coll.forEach(function (b) {
      b.items.forEach(function (it) {
        if (it.k === 'ex' && it.de) it.de = it.de.replace(/^\u{1F5E3}\uFE0F?\s*/u, '').replace(/^"(.*)"$/, '\u201E$1\u201C');
      });
    });
  });
  var byN = {}; D.sentences.forEach(function (s) { byN[s.n] = s; });
  /* 선생님용(2026-12-25): 위 창(shell.js)이 선생님용으로 열 때만 넣는 자료(#sda-lehrer, 저장소의 'NN lehrer.bin').
     s[문장 번호] = {d 독일어 문장, l 독일어 어순 그대로의 직역, k 부문장을 앞으로 빼지 않은 번역, w [[종류, 낱말, 설명, 동의어, 반의어, 뉘앙스 차이, 딸린 핵심 낱말, …], …], c [결합, …](전치사 결합과 NVV. 아래 ltComb)}. 종류 g 문법 · n 낱말(뒤쪽의 빈 칸은 뺀다). 칸의 뜻은 README 「선생님용 Explikation」과 아래 ltTip 에 있다.
     자료가 있으면 원문 읽기 · 문장별 해설 대신 문장마다 독일어 · 직역 · 번역 세 줄을 보인다(아래 「선생님용 본문」). 학생용에는 이 자료가 오지 않는다 */
  var LT = null;
  try { var lt0 = document.getElementById('sda-lehrer'); LT = lt0 ? JSON.parse(lt0.textContent) : null; if (LT && !LT.s) LT = null; } catch (e) { LT = null; }
  var KEY = 'sda-explikation:' + (D.skey || D.title);
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var C1 = D.target === 'C1' || D.sentences.some(function (s) { return s.level === 'C1'; });
  var LV = ['A1', 'A2', 'B1', 'B2'].concat(C1 ? ['C1'] : []);
  var TIER = { 3: '필수', 2: '중요', 1: (D.tiers && D.tiers['1']) || '보충' };
  var RUBRIC = [
    ['A1', '기본 문장', '현재형, 화법조동사 현재형, 분리동사, 명령문, 1·3·4격의 기본 쓰임'],
    ['A2', '기초 복문과 시제', '현재완료, sein·haben·화법조동사 과거형, weil·dass·wenn·ob·als 부문장, 간접의문문, deshalb·trotzdem·denn, 비교급·최상급, 재귀동사, zu-부정사, 공손한 Konjunktiv II(könnte·würde gern·sollte), 대명사적 부사, 형용사 어미, 전치사와 쓰는 동사'],
    ['B1', '확장 복문과 수동', '과거형 서술, 과거완료, 수동태(현재·과거·화법조동사), 관계문, obwohl·damit·um … zu·ohne … zu, bevor·nachdem·während·seitdem, 현실과 다른 가정·소망(wenn … hätte/wäre/würde), 접속법 2식 과거, 미래형, 2격, 이중 접속사(zwar … aber, nicht nur … sondern auch 등), sodass, da(r)- + 부문장, 사역 lassen'],
    ['B2', '심화', '접속법 1식(간접화법), 완료·미래·접속법 수동, 수동 대체형(sich lassen), als ob, 2격 관계대명사']
  ].concat(C1 ? [
    ['C1', '고급', '격식 있는 글의 명사-동사 결합(einen Antrag stellen), 2격 전치사(seitens·mangels·ungeachtet·binnen), 양보문 so … auch · wie auch immer, 비현실 결과문 zu …, als dass, 접속법 2식 과거 수동, beinahe + 접속법 2식, 결론을 이끄는 접속 부사(folglich·demnach·somit), 화법조동사 풀어 쓰기(imstande sein · in der Lage sein), 관용구']
  ] : []);
  var TGT = D.target || (C1 ? 'C1' : 'B1');
  var TGT_O = TGT + ({ A2: '를', B2: '를' }[TGT] || '을');
  var STARS = [
    [3, '필수', '이 과의 목표 문법입니다. 과마다 3~5개만 표시합니다. 직접 문장을 만들어 쓸 수 있어야 합니다.'],
    [2, '중요', '목표 문법은 아니지만 ' + TGT + '까지 정확히 알아야 하는 문법입니다.'],
    [1, '보충', '어휘·관용 표현, 문체, ' + TGT_O + ' 넘는 심화 문법입니다. 알아 두면 좋습니다.']
  ];
  if (D.stars) STARS = D.stars;
  if (D.rubric) RUBRIC = D.rubric;
  var ICON = {
    play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M7 4.5v15l13-7.5z"/></svg>',
    pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M6 4h4.5v16H6zM13.5 4H18v16h-4.5z"/></svg>'
  };
  /* 원문 음원: Übungen 독해 지문과 원문이 같은 챕터는 그 음원(D.aid = 'reading-ueb')을 같이 쓴다 */
  var AID = D.aid || 'reading', AUDIO = !!D.audio && SODA.hasAudio(AID);
  var TIMED = AUDIO && D.sentences.some(function (s) { return s.t; });
  var RATES = [0.6, 0.8, 1, 1.2];

  var done = [];
  try { done = JSON.parse(localStorage.getItem(KEY) || '[]'); } catch (e) { done = []; }
  var doneSet = {}; done.forEach(function (n) { doneSet[n] = true; });
  function saveDone() { try { localStorage.setItem(KEY, JSON.stringify(Object.keys(doneSet).map(Number))); } catch (e) {} }

  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var RUN = /S(\d{1,2})(?![0-9A-Za-zÄÖÜäöüß])|[A-Za-zÄÖÜäöüß][A-Za-zÄÖÜäöüß0-9'’.\-]*(?:(?:, | )(?=[A-Za-zÄÖÜäöüß…])[A-Za-zÄÖÜäöüß0-9'’.…\-]*)*/g;
  function fmt(s) {
    s = String(s == null ? '' : s);
    var out = '', last = 0, m; RUN.lastIndex = 0;
    while ((m = RUN.exec(s))) {
      out += esc(s.slice(last, m.index));
      var prev = m.index > 0 ? s.charAt(m.index - 1) : '';
      if (m[1] && byN[+m[1]] && !/[A-Za-z0-9]/.test(prev)) out += '<a class="sref" href="#s-' + m[1] + '" data-go="' + m[1] + '">' + m[1] + '번 문장</a>';
      else out += '<span class="de" lang="de">' + esc(m[0]) + '</span>';
      last = RUN.lastIndex;
    }
    return out + esc(s.slice(last));
  }
  function lv(l) { return '<span class="lv lv-' + l + '" title="' + l + '"><span>' + l + '</span></span>'; }
  function stars(t) { return '<span class="st" aria-hidden="true">' + new Array(t + 1).join('<i class="star"></i>') + '</span>'; }

  /* ---------- hero ---------- */
  function hero() {
    var counts = { A1: 0, A2: 0, B1: 0, B2: 0, C1: 0 };
    D.sentences.forEach(function (s) { counts[s.level]++; });
    var core = [];
    D.sentences.forEach(function (s) { s.points.forEach(function (p) { if (p.tier === 3) core.push({ n: s.n, t: p.title }); }); });
    var h = '<header class="hero" id="hero"><p class="eyebrow">Explikation · 문장별 해설</p><h1 lang="de">' + esc(D.title) + '</h1>';
    if (D.subtitle) h += '<p class="sub" lang="de">' + esc(D.subtitle) + '</p>';
    if (D.note) h += '<p class="lead note">' + esc(D.note) + '</p>'; /* 다른 과와의 관계 같은 안내(예: B2 17) */
    h += '<p class="lead">문장 ' + D.sentences.length + '개를 차례로 풀어 봅니다. 원문을 먼저 끝까지 읽고, 문장별 해설에서 문법과 표현을 확인한 다음, 핵심 정리로 마무리하세요.</p>';
    h += '<div class="dist" role="img" aria-label="레벨 분포: ' + LV.filter(function (l) { return counts[l]; }).map(function (l) { return l + ' ' + counts[l] + '문장'; }).join(', ') + '">' +
      LV.map(function (l) { return counts[l] ? '<div class="seg seg-' + l + '" style="flex:' + counts[l] + '"><span>' + l + '</span><b>' + counts[l] + '</b></div>' : ''; }).join('') + '</div>';
    var above = LV.slice(LV.indexOf(TGT) + 1).filter(function (l) { return counts[l]; });
    h += '<p class="dist-cap">' + (D.target ? '목표 레벨 <b>' + TGT + '</b> 교재입니다. 막대는 문장별 문법 레벨입니다.' + (above.length ? ' ' + above.join('·') + ' 문장은 다음 단계 문법을 미리 보는 문장입니다.' : '') + ' 기준은 핵심 정리 맨 아래에 있습니다.' : '문장별 문법 레벨 분포입니다. 기준은 핵심 정리 맨 아래에 있습니다.') + '</p>';
    if (D.focus && D.focus.title) {
      h += '<div class="focus"><h2>이 과의 문법 초점</h2><p lang="de">' + esc(D.focus.title) + '</p>';
      if (D.focus.tags && D.focus.tags.length) h += '<ul>' + D.focus.tags.map(function (t) { return '<li>' + fmt(t) + '</li>'; }).join('') + '</ul>';
      h += '</div>';
    }
    h += '<div class="core"><h2>이 과의 필수 포인트</h2><ol>' + core.map(function (c) {
      return '<li><a href="#s-' + c.n + '" data-go="' + c.n + '"><span class="mk">' + esc(c.t) + '</span></a><span class="cn">' + c.n + '번 문장</span></li>';
    }).join('') + '</ol></div>' + comic() + '</header>';
    return h;
  }

  /* ---------- reading ---------- */
  function player() {
    return '<div class="player"><button class="play" data-action="play" aria-label="원문 듣기">' + ICON.play + '</button>' +
      '<span class="time" id="ptime"><span id="tcur">0:00</span> / <span id="tdur">0:00</span></span>' +
      '<input type="range" id="seek" min="0" max="1000" step="1" value="0" aria-label="재생 위치">' +
      '<div class="rates" role="group" aria-label="재생 속도">' + RATES.map(function (r) { return '<button data-rate="' + r + '" aria-pressed="' + (r === 1) + '">' + r + '×</button>'; }).join('') + '</div>' +
      (TIMED ? '<label class="step"><input type="checkbox" id="stepmode"><span>한 문장씩 멈추기</span></label>' : '') +
      (D.audioNote ? '<p class="player-note">' + esc(D.audioNote) + '</p>' : '') + '</div>';
  }
  function reading() {
    var h = '<section class="sec" id="sec-read" aria-labelledby="h-read"><div class="sec-h"><span class="no" aria-hidden="true">1</span><div><h2 id="h-read">원문 읽기</h2><p>문장이나 작은 번호를 누르면 그 문장의 해설로 이동합니다.</p></div></div><div class="sheet">';
    if (AUDIO) h += player();
    h += '<div class="sheet-tools"><button class="linkbtn" data-action="allko" aria-pressed="false">해석 모두 보기</button></div>';
    D.paragraphs.forEach(function (ns, i) {
      h += '<p class="para" lang="de">' + ns.map(function (n) {
        return '<span class="rs" id="r-' + n + '" data-open="' + n + '"><a href="#s-' + n + '" data-go="' + n + '" aria-label="' + n + '번 문장 해설">' + n + '</a>' + esc(byN[n].de) + '</span>';
      }).join(' ') + '</p>';
      h += '<div class="para-tools"><button class="linkbtn" data-action="pko" data-p="' + i + '" aria-expanded="false" aria-controls="pko-' + i + '">이 단락 해석</button></div>';
      h += '<p class="para-ko" id="pko-' + i + '" hidden>' + ns.map(function (n) { return esc(byN[n].ko); }).join(' ') + '</p>';
    });
    return h + '</div></section>';
  }

  /* ---------- entries ---------- */
  function panel(s, k) {
    if (k === 'g') return '<ol class="gl">' + s.grammar.map(function (g) { return '<li><h4>' + fmt(g.t) + (g.core ? '<span class="gcore">핵심 문법</span>' : '') + '</h4>' + String(g.b == null ? '' : g.b).split('\n').map(function (x) { return x.trim() ? '<p>' + fmt(x) + '</p>' : ''; }).join('') + '</li>'; }).join('') + '</ol>';
    if (k === 'v') return '<dl class="vl">' + s.vocab.map(function (v) { return '<dt lang="de">' + esc(v.term) + '</dt><dd>' + fmt(v.desc) + '</dd>'; }).join('') + '</dl>';
    if (k === 'a') return '<ol class="ladder">' + s.apps.map(function (a) { return '<li>' + lv(a.level) + '<div><p class="app-de" lang="de">' + esc(a.de) + '</p><p class="app-ko">' + esc(a.ko) + '</p></div></li>'; }).join('') + '</ol>';
    if (k === 'c') return s.coll.map(function (b) {
      var h = '<div class="cb">' + (b.title ? '<h4>' + fmt(b.title) + '</h4>' : '');
      b.items.forEach(function (it) {
        if (it.k === 'ex') h += '<div class="ex"><p class="d" lang="de">' + esc(it.de) + '</p>' + (it.ko ? '<p class="kk">' + fmt(it.ko) + '</p>' : '') + '</div>';
        else h += '<p class="warn"><b>주의</b>' + fmt(it.text) + '</p>';
      });
      if (b.cmp.length) h += '<div class="cmp">' + b.cmp.map(function (c) { return '<div><span class="lab">' + esc(c.label) + '</span><p class="d" lang="de">' + esc(c.de) + '</p>' + (c.ko ? '<p class="kk">' + fmt(c.ko) + '</p>' : '') + '</div>'; }).join('') + '</div>';
      return h + '</div>';
    }).join('');
    if (k === 'p') return '<ul class="pl">' + s.points.map(function (p) { return '<li class="t' + p.tier + '"><h4><span class="tier">' + stars(p.tier) + TIER[p.tier] + '</span>' + fmt(p.title) + '</h4>' + (p.text ? '<p>' + fmt(p.text) + '</p>' : '') + '</li>'; }).join('') + '</ul>';
    return '';
  }
  /* 문장 하나의 해설 칸(문법 해설 · 중요 표현 · 응용 문장 · 구어체 · 학습 포인트) */
  function details(s) {
    var tabs = [], h;
    if (s.grammar.length) tabs.push(['g', '문법 해설', s.grammar.length]);
    if (s.vocab.length) tabs.push(['v', '중요 표현', s.vocab.length]);
    if (s.apps.length) tabs.push(['a', '응용 문장', s.apps.length]);
    if (s.coll.length) tabs.push(['c', '구어체', s.coll.length]);
    if (s.points.length) tabs.push(['p', '학습 포인트', s.points.length]);
    h = '<div class="details" id="d-' + s.n + '" hidden><div class="tabs" role="tablist" aria-label="' + s.n + '번 문장 해설">' + tabs.map(function (t, i) {
      return '<button class="tab" role="tab" id="t-' + s.n + t[0] + '" aria-controls="p-' + s.n + t[0] + '" aria-selected="' + (i === 0) + '" tabindex="' + (i === 0 ? 0 : -1) + '">' + t[1] + '<small>' + t[2] + '</small></button>';
    }).join('') + '</div>';
    tabs.forEach(function (t, i) {
      h += '<section class="panel" role="tabpanel" id="p-' + s.n + t[0] + '" aria-labelledby="t-' + s.n + t[0] + '" data-label="' + t[1] + '"' + (i === 0 ? '' : ' hidden') + '>' + panel(s, t[0]) + '</section>';
    });
    return h + '</div>';
  }
  function sayBtn(s) { return TIMED && s.t ? '<button class="btn ghost say" data-action="say" aria-pressed="false">' + ICON.play + '<span>문장 듣기</span></button>' : ''; }
  function entry(s) {
    var core = s.points.some(function (p) { return p.tier === 3; });
    var h = '<article class="entry' + (doneSet[s.n] ? ' is-done' : '') + '" id="s-' + s.n + '" data-n="' + s.n + '" data-level="' + s.level + '" data-core="' + (core ? 1 : 0) + '">';
    h += '<div class="num" aria-hidden="true">' + s.n + '</div><div class="body">';
    h += '<div class="meta">' + lv(s.level) + (s.why ? '<span class="why">' + esc(s.why) + '</span>' : '') + (core ? '<span class="coremark">' + stars(3) + '필수 포인트</span>' : '') +
      '<label class="done"><input type="checkbox" data-action="done"' + (doneSet[s.n] ? ' checked' : '') + '><span>학습 완료</span></label></div>';
    h += '<div class="sent"><h3 class="de-line" lang="de"><span class="sr">' + s.n + '번 문장 </span><span class="de-t">' + esc(s.de) + '</span></h3><button class="reveal reveal-de" data-action="rev-de">독일어 문장 보기</button>';
    h += '<p class="ko-line">' + esc(s.ko) + '</p><button class="reveal reveal-ko" data-action="rev-ko">해석 보기</button></div>';
    if (s.points.length) h += '<ul class="chips" aria-label="이 문장의 학습 포인트">' + s.points.map(function (p) { return '<li class="t' + p.tier + '">' + stars(p.tier) + fmt(p.title) + '</li>'; }).join('') + '</ul>';
    h += '<div class="acts"><button class="btn" data-action="toggle" aria-expanded="false" aria-controls="d-' + s.n + '">해설 보기</button>' +
      sayBtn(s) + '<button class="btn ghost" data-action="totext">원문에서 보기</button></div>';
    return h + details(s) + '</div></article>';
  }
  function explain() {
    var counts = { A1: 0, A2: 0, B1: 0, B2: 0, C1: 0 };
    D.sentences.forEach(function (s) { counts[s.level]++; });
    var h = '<section class="sec" id="sec-exp" aria-labelledby="h-exp"><div class="sec-h"><span class="no" aria-hidden="true">2</span><div><h2 id="h-exp">문장별 해설</h2><p>해설 보기를 누르면 문법, 표현, 응용 문장을 차례로 볼 수 있습니다.</p></div></div>';
    h += '<div class="filter" role="group" aria-label="문장 거르기"><button class="chip" data-lvf="all" aria-pressed="true">전체</button>' +
      LV.filter(function (l) { return counts[l]; }).map(function (l) { return '<button class="chip" data-lvf="' + l + '" aria-pressed="false">' + l + ' ' + counts[l] + '</button>'; }).join('') +
      '<button class="chip core-f" data-action="core" aria-pressed="false">' + stars(3) + '필수 포인트 문장만</button><span class="count" id="fcount" aria-live="polite"></span></div>';
    h += D.sentences.map(entry).join('');
    return h + '</section>';
  }

  /* ---------- summary ---------- */
  function summary() {
    var core = [], imp = [];
    D.sentences.forEach(function (s) { s.points.forEach(function (p) { if (p.tier === 3) core.push([s, p]); else if (p.tier === 2) imp.push([s, p]); }); });
    var h = '<section class="sec" id="sec-sum" aria-labelledby="h-sum"><div class="sec-h"><span class="no" aria-hidden="true">' + (LT ? 2 : 3) + '</span><div><h2 id="h-sum">핵심 정리</h2><p>' + (LT ? '이 과의 필수 포인트와 중요 포인트입니다. 문장 번호를 누르면 그 문장으로 이동합니다.' : '필수 포인트를 다시 읽고, 포인트마다 직접 예문을 하나씩 만들어 보세요.') + '</p></div></div>';
    h += '<h3 class="sum-h">필수 포인트 ' + core.length + '개</h3><ol class="core-full">' + core.map(function (c) {
      return '<li><h4>' + fmt(c[1].title) + '</h4>' + (c[1].text ? '<p>' + fmt(c[1].text) + '</p>' : '') + '<p class="src"><a href="#s-' + c[0].n + '" data-go="' + c[0].n + '">' + c[0].n + '번 문장</a> <span lang="de">' + esc(c[0].de) + '</span></p></li>';
    }).join('') + '</ol>';
    h += '<h3 class="sum-h">중요 포인트 ' + imp.length + '개</h3><ul class="imp">' + imp.map(function (c) {
      return '<li><a href="#s-' + c[0].n + '" data-go="' + c[0].n + '"><span class="cn">' + c[0].n + '</span><span>' + esc(c[1].title) + '</span></a></li>';
    }).join('') + '</ul>';
    h += '<h3 class="sum-h">레벨 기준</h3><table class="rubric"><tbody>' + RUBRIC.map(function (r) { return '<tr><th scope="row">' + lv(r[0]) + '</th><td><b>' + r[1] + '</b><span>' + fmt(r[2]) + '</span></td></tr>'; }).join('') + '</tbody></table>';
    h += '<p class="rubric-note">' + (D.rubric ? '문장 옆의 레벨 표시는 위 난이도 기준에 따른 문장별 난이도입니다.' : '문장 레벨은 그 문장에 쓰인 문법 가운데 가장 높은 단계입니다. 어휘 난이도는 따지지 않습니다. 레벨 옆의 설명은 그 레벨로 정해진 이유입니다.') + '</p>';
    h += '<h3 class="sum-h">별점 기준</h3><table class="rubric"><tbody>' + STARS.map(function (r) { return '<tr><th scope="row">' + stars(r[0]) + '</th><td><b>' + r[1] + '</b><span>' + r[2] + '</span></td></tr>'; }).join('') + '</tbody></table>';
    h += '<footer class="foot"><p>© ' + D.year + ' ' + esc(D.academy) + '</p><p lang="de">' + esc(D.title) + ' Explikation</p></footer>';
    return h + '</section>';
  }

  /* ---------- 선생님용 본문 ----------
     문장마다 독일어 · 직역 · 번역 세 줄. 설명이 있는 낱말에는 밑줄이 있고(문법 g 실선, 낱말 n 점선) 마우스를 올리면 학생에게 전할 설명이, 핵심 낱말에는 동의어와 뉘앙스 차이가 나온다.
     직역은 낱말 묶음을 ' / ' 로 나누고, 옮길 뜻이 따로 없는 자리는 [완료] · [an] 처럼 대괄호로 적는다. */
  var LET = /[A-Za-zÀ-ÖØ-öø-ÿ0-9]/;
  /* 낱말 자리 찾기: 떨어져 있는 말은 'rufe … an' 처럼 ' … ' 로 잇고, 같은 말이 여러 번 나오면 'die#2' 처럼 몇 번째인지 적는다. 못 찾으면 null */
  function spots(de, pat) {
    var out = [], from = 0, ok = String(pat).split(' … ').every(function (p) {
      var m = /^([\s\S]*?)(?:#(\d+))?$/.exec(p), w = m[1], k = m[2] ? +m[2] : 1, at = m[2] ? -1 : from - 1;
      if (!w) return false;
      while (k > 0) {
        at = de.indexOf(w, at + 1);
        if (at < 0) return false;
        if ((at && LET.test(de.charAt(at - 1)) && LET.test(w.charAt(0))) || (LET.test(de.charAt(at + w.length)) && LET.test(w.charAt(w.length - 1)))) continue;
        k--;
      }
      out.push([at, at + w.length]); from = at + w.length;
      return true;
    });
    return ok ? out : null;
  }
  /* 핵심 낱말: 동의어와 뉘앙스 차이가 있는 설명 */
  function ltKern(w) { return !!((w[3] && w[3].length) || (w[4] && w[4].length) || w[5] || (w[6] && w[6].length)); }
  /* 본문의 낱말이 전치사 p 인지: für, fürs, dafür, wofür, füreinander */
  var LTK = { am: 'an', im: 'in', beim: 'bei', vom: 'von', zur: 'zu' };
  function ltPr(t, p) { return LTK[t.toLowerCase()] === p || new RegExp('^((da|wo|hier)r?)?' + p + '([msn]|r?einander)?$', 'i').test(t); }
  /* 결합(x.c)에서 글자 색을 달리할 자리: NVV는 자리 모두, 나머지는 전치사만. zu gehören 의 zu 는 전치사가 아니다 */
  function ltFarbe(de, y, r) {
    if (y[0] === 'n') return [r];
    var out = [], t = de.slice(r[0], r[1]), re = /[A-Za-zÀ-ÖØ-öø-ÿ]+/g, m;
    while ((m = re.exec(t))) if (ltPr(m[0], y[3]) && !(m[0].toLowerCase() === 'zu' && re.lastIndex < t.length)) out.push([r[0] + m.index, r[0] + re.lastIndex]);
    return out;
  }
  function ltDe(s, x) {
    var cuts = [], neu = [], out = '', last = 0, col = {}; /* col = 글자마다 색: 결합(lt-kb)과 그 위에 분리전철(lt-v, w[11]의 마지막 칸) */
    function farbe(r, c) { for (var i = r[0]; i < r[1]; i++) col[i] = c; }
    ((x && x.w) || []).forEach(function (w, i) {
      (spots(s.de, w[1]) || []).forEach(function (r) { cuts.push([r[0], r[1], i, (w[0] === 'n' ? 'n' : 'g') + (ltKern(w) ? ' k' : ''), []]); });
    });
    cuts.sort(function (a, b) { return a[0] - b[0] || b[1] - a[1]; });
    /* 결합의 자리와 겹치는 낱말에는 결합 설명을 함께 달고, 낱말 설명이 없는 자리에는 밑줄을 새로 긋는다 */
    ((x && x.c) || []).forEach(function (y, j) {
      (spots(s.de, y[y.length - 1]) || []).forEach(function (r) {
        var at = r[0];
        function add(a, b) {
          while (a < b && !LET.test(s.de.charAt(a))) a++;
          while (a < b && !LET.test(s.de.charAt(b - 1))) b--;
          if (a < b) neu.push([a, b, '', 'c', [j]]);
        }
        cuts.forEach(function (c) {
          if (c[1] <= r[0] || c[0] >= r[1]) return;
          c[4].push(j); add(at, c[0]); at = Math.max(at, c[1]);
        });
        add(at, r[1]);
        ltFarbe(s.de, y, r).forEach(function (f) { farbe(f, 'lt-kb'); });
      });
    });
    if (x && x.d === s.de) (x.w || []).forEach(function (w) { (w[11] || []).forEach(function (v) { if (!v[8]) farbe(v[10], 'lt-v'); }); });
    cuts = cuts.concat(neu).sort(function (a, b) { return a[0] - b[0] || b[1] - a[1]; });
    function txt(a, b) {
      var o = '', i = a, k, t;
      for (; i < b; i = k) {
        for (k = i + 1; k < b && col[k] === col[i];) k++;
        t = esc(s.de.slice(i, k)); o += col[i] ? '<span class="' + col[i] + '">' + t + '</span>' : t;
      }
      return o;
    }
    cuts.forEach(function (c) {
      if (c[0] < last) return;
      out += txt(last, c[0]) + '<span class="lt-w ' + c[3] + '" tabindex="0" data-w="' + c[2] + '" data-c="' + c[4].filter(function (j, i, L) { return L.indexOf(j) === i; }).join(' ') + '">' + txt(c[0], c[1]) + '</span>';
      last = c[1];
    });
    return out + txt(last, s.de.length);
  }
  function ltLit(t) {
    return esc(t).replace(/~/g, '~\u2060').replace(/(\S)\(/g, '$1\u2060(').replace(/\[[^\]]+\]/g, '<span class="lt-m">$&</span>').replace(/ \/ /g, '\u00a0<span class="lt-sl">/</span> ');
  }
  function ltRow(s) {
    var x = LT.s[s.n] || {}, old = x.d && x.d !== s.de;
    return '<article class="lt-s" id="s-' + s.n + '" data-n="' + s.n + '"><div class="num" aria-hidden="true">' + s.n + '</div><div class="body">' +
      '<p class="lt-de" lang="de" id="r-' + s.n + '"><span class="sr">' + s.n + '번 문장 </span>' + ltDe(s, x) + '</p>' +
      (x.l ? '<p class="lt-ln lt-l"><b>직역</b><span class="lt-tx">' + ltLit(x.l) + '</span></p>' : '') +
      '<div class="lt-foot"><p class="lt-ln lt-k"><b>번역</b><span class="lt-tx">' + esc(x.k || s.ko) + '</span></p>' +
      '<div class="acts">' + sayBtn(s) + '<button class="btn ghost" data-action="toggle" aria-expanded="false" aria-controls="d-' + s.n + '">해설 보기</button></div></div>' +
      (old ? '<p class="lt-old">이 문장은 직역을 쓴 뒤에 본문이 바뀌었습니다. 직역과 번역을 다시 확인해야 합니다.</p>' : '') + details(s) + '</div></article>';
  }
  /* 「직역에 쓴 표시」: 이 챕터의 직역에 나오는 표시만 설명한다 */
  function ltKey() {
    var t = D.sentences.map(function (s) { return (LT.s[s.n] || {}).l || ''; }).join(' '), pre = [], par = [], out = [];
    function has(m) { return t.indexOf(m) >= 0; }
    (t.match(/\[[a-zäöüß]+\]/g) || []).forEach(function (m) {
      if (m === '[es]' || m === '[sich]') return;
      var to = /^\[(ja|doch|mal|eben|halt|denn|bloß|etwa|ruhig|aber|vielleicht|wohl|schon)\]$/.test(m) ? par : pre;
      if (to.indexOf(m) < 0) to.push(m);
    });
    function list(x) { return x.slice(0, 4).join(' ') + (x.length > 4 ? ' 등' : ''); }
    [['[완료]', 'haben 또는 sein의 자리입니다. 뜻은 과거분사에 담았습니다.'],
     ['[수동]', 'werden의 자리입니다. ‘~되다’라는 뜻은 과거분사에 담았습니다.'],
     ['[미래]', 'werden의 자리입니다. 뜻은 뒤의 부정사에 담았습니다.'],
     ['[추측]', 'werden의 자리입니다. ‘아마 ~일 것이다’라는 뜻은 뒤의 부정사에 담았습니다.'],
     ['[가정]', 'würde의 자리입니다. 뜻은 뒤의 부정사에 담았습니다.'],
     ['[가정·완료]', 'hätte 또는 wäre의 자리입니다. 일어나지 않은 지난 일을 가정합니다.'],
     ['(가정)', '접속법 2식 동사입니다.'],
     ['(간접화법)', '남의 말이나 생각을 전하는 접속법 동사입니다.'],
     ['[부정]', 'kein의 자리입니다. 뒤의 명사를 부정합니다.'],
     ['(안)', 'nichts, niemand, kaum, nie처럼 그 자체로 부정하는 말입니다.'],
     [['[sich]', '[es]'].filter(has).join(' '), '따로 옮길 뜻이 없는 말입니다.'],
     [list(pre), '동사에서 떨어져 나간 말입니다. 뜻은 앞의 동사에 담았습니다.'],
     [list(par), '말하는 사람의 느낌을 더하는 말입니다. 느낌은 낱말 설명에 적었습니다.'],
     ['(여성)', '여성을 가리키는 명사입니다.']
    ].forEach(function (x, i) { if (x[0] && (i > 9 && i < 13 || has(x[0]))) out.push('<dt>' + esc(x[0]) + '</dt><dd>' + esc(x[1]) + '</dd>'); });
    return out.join('');
  }
  function lehrerHero() {
    var h = '<header class="hero lt-hero" id="hero"><p class="eyebrow">Explikation · 선생님용</p><h1 lang="de">' + esc(D.title) + '</h1>';
    if (D.subtitle) h += '<p class="sub" lang="de">' + esc(D.subtitle) + '</p>';
    if (D.note) h += '<p class="lead note">' + esc(D.note) + '</p>';
    if (notiz()) h += '<div class="lt-dl"><button type="button" class="lt-pdf" data-action="notiz" title="이 챕터의 설명을 모은 수업 노트를 PDF로 내려받습니다"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 3v9.2M6.2 8.6 10 12.4l3.8-3.8M4 16.2h12" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg><span>수업 노트 PDF</span></button><p role="status"></p></div>';
    return h + '</header>';
  }
  /* 수업 노트 PDF(2026-12-29): 이 챕터의 설명을 모아 둔 PDF. 위 창(shell.js)이 선생님용으로 열 때만 넘기는 SODA_NOTIZ 가 받아서 저장한다 */
  function notiz() { try { return typeof parent.SODA_NOTIZ === 'function' ? parent.SODA_NOTIZ : null; } catch (e) { return null; } }
  function saveNotiz(b) {
    var f = notiz(), s = $('span', b), st = $('p', b.parentNode), name = '수업 노트 PDF';
    if (!f || b.getAttribute('aria-busy')) return;
    function say(t, bad) { st.textContent = t; st.className = bad ? 'x' : ''; }
    b.setAttribute('aria-busy', 'true'); s.textContent = '받는 중…'; say('');
    f(function (p) { s.textContent = '받는 중 ' + p + '%'; }).then(function () {
      say(/KAKAOTALK|NAVER\(inapp|Instagram|FBAN|FBAV|FB_IAB|Line\/|DaumApps/i.test(navigator.userAgent) ? '앱 안의 화면에서는 저장되지 않을 수 있습니다. 그때는 다른 브라우저로 여십시오.' : '내려받기를 시작했습니다.');
    }, function (e) {
      say(e && e.message === 'fetch' ? '이 챕터의 수업 노트가 아직 없습니다.' : '받지 못했습니다. 인터넷 연결을 확인하고 다시 눌러 주십시오.', true);
    }).then(function () { b.removeAttribute('aria-busy'); s.textContent = name; });
  }
  function lehrer() {
    var h = '<section class="sec lt" id="sec-lt" aria-labelledby="h-lt"><div class="sec-h"><span class="no" aria-hidden="true">1</span><div><h2 id="h-lt">본문 해설</h2><p>밑줄이 있는 말에 마우스를 올리면 설명이 나옵니다. 색을 칠한 핵심 낱말에는 동의어와 뉘앙스 차이가, 분리동사에는 다른 전철이 붙었을 때의 뜻이, 전치사 결합과 NVV에는 다른 전치사 · 동사와 쓸 때의 차이가 나옵니다. 누르면 그대로 남아 있습니다.</p></div></div>';
    if (AUDIO) h += player();
    h += '<div class="lt-bar"><p class="lt-key"><span class="lt-w n k">핵심 낱말</span><span class="lt-w g">문법</span><span class="lt-w n">낱말</span><span class="lt-v">분리전철</span><span class="lt-kb">전치사 결합 · NVV</span></p>' +
      '<div class="lt-tg" role="group" aria-label="줄 가리기"><button class="chip" data-action="lt-l" aria-pressed="false">직역 가리기</button><button class="chip" data-action="lt-k" aria-pressed="false">번역 가리기</button></div>' +
      '<p class="lt-hint" hidden>가린 줄을 누르면 그 줄만 보입니다.</p></div>';
    h += D.paragraphs.map(function (ns) { return '<div class="lt-p">' + ns.map(function (n) { return ltRow(byN[n]); }).join('') + '</div>'; }).join('');
    h += '<div class="lt-note"><h3>직역에 쓴 표시</h3><p>직역은 독일어 단어 순서를 그대로 따랐고, 낱말 묶음을 / 로 나눴습니다. 주문장의 동사는 ‘~습니다’로, 부문장 끝의 동사와 부정사는 기본형 ‘~다’로 적었습니다.</p><dl>' + ltKey() + '</dl></div></section>';
    /* 인쇄는 학생용과 같이 제목과 독일어 본문만 (shell.js 의 PRINT_CSS 가 #sec-read .para 만 찍는다) */
    return h + '<section id="sec-read" class="lt-print"><div class="sheet">' + D.paragraphs.map(function (ns) {
      return '<p class="para" lang="de">' + ns.map(function (n) { return '<span class="rs"><a>' + n + '</a>' + esc(byN[n].de) + '</span>'; }).join(' ') + '</p>';
    }).join('') + '</div></section>';
  }
  /* 설명 상자의 내용. 설명 하나 = [종류, 낱말, 설명, 동의어, 반의어, 뉘앙스 차이, 딸린 핵심 낱말, 틀리기 쉬운 문장, 기본형, 낱말 예문, 품사, 전철] (README 「선생님용 Explikation」) */
  function ltEx(L) { /* 예문 [독일어, 한국어] · [틀린 문장, 맞는 문장, 1] */
    return (L || []).map(function (y) {
      return y[2] ? '<p class="lt-ex no"><span lang="de"><i class="sr">틀린 문장 </i>' + esc(y[0]) + '</span><span lang="de"><i class="sr">맞는 문장 </i>' + esc(y[1]) + '</span></p>'
        : '<p class="lt-ex"><span lang="de">' + esc(y[0]) + '</span> <span>' + esc(y[1]) + '</span></p>';
    }).join('');
  }
  function ltTip(x) {
    function tx(s) { return fmt(s).replace(/<\/span>(?=[가-힣])/g, '</span>\u2060'); } /* 독일어 낱말과 조사 사이에서 줄이 나뉘지 않게 */
    function head(w, base, kind, wa) {
      return '<p class="lt-ph"><b lang="de">' + esc(w) + '</b>' + (base ? '<i lang="de">' + esc(base) + '</i>' : '') + (wa ? '<em>' + esc(wa) + '</em>' : '') + '<span class="' + kind + '</span></p>';
    }
    function part(syn, ant, nu, ex) {
      var a = syn && syn.length ? '<div class="lt-syn"><h4>동의어</h4>' + syn.map(function (y) { return '<div class="lt-it"><p><b lang="de">' + esc(y[0]) + '</b> ' + tx(y[1]) + '</p>' + ltEx(y[2]) + '</div>'; }).join('') + '</div>' : '';
      var b = (nu ? '<div class="lt-nu"><h4>뉘앙스 차이</h4><p>' + tx(nu) + '</p>' + ltEx(ex) + '</div>' : '') +
        (ant && ant.length ? '<p class="lt-ant"><span>반의어</span>' + ant.map(function (y) { return '<b lang="de">' + esc(y[0]) + '</b> ' + esc(y[1]); }).join(', ') + '</p>' : '');
      return a || b ? '<div class="lt-cols">' + (a ? '<div class="lt-c">' + a + '</div>' : '') + (b ? '<div class="lt-c">' + b + '</div>' : '') + '</div>' : '';
    }
    /* 동사에서 전철만 색을 달리한다. 전철은 뒤에서부터 찾는다: sich einlassen auf, es geht … zu */
    function vb(t, v) {
      var L = t.split(' '), i = L.length - 1;
      while (i > 0 && L[i].toLowerCase().indexOf(v) !== 0) i--;
      return '<b lang="de">' + L.map(function (y, j) { return j === i && y.toLowerCase().indexOf(v) === 0 ? '<u>' + esc(y.slice(0, v.length)) + '</u>' + esc(y.slice(v.length)) : esc(y); }).join(' ') + '</b>';
    }
    /* 전철 하나 = [전철, 느낌, 전철의 뜻, 바탕, 바탕 뜻, 동사, 뜻, 덧붙임, 비분리 1, [[전철, 느낌, 동사, 뜻, 비분리 1], …], 자리] */
    function pre(L) {
      return (L || []).map(function (y) {
        var ein = y[9].length && y[9].every(function (z) { return z[0] === y[0]; }); /* 바탕 동사에 다른 전철이 붙지 않는 말은 전철이 같은 동사를 보인다 */
        return '<div class="lt-vs"><div class="lt-va"><h4>전철의 뜻</h4><p><b lang="de"><u>' + esc(y[0]) + '-</u></b> ' + tx(y[2]) + '</p>' +
          '<p class="lt-vq">' + (y[3] === '-' ? '' : '<span><b lang="de"><u>' + esc(y[0]) + '-</u> + ' + esc(y[3]) + '</b>' + (y[4] ? ' ' + esc(y[4]) : '') + '</span> <span>→ ') + vb(y[5], y[0]) + ' ' + esc(y[6]) + (y[3] === '-' ? '' : '</span>') + '</p>' +
          (y[7] ? '<p>' + tx(y[7]) + '</p>' : '') + '</div>' +
          (y[9].length ? '<div class="lt-vb"><h4>' + (ein ? '같은 전철이 붙은 동사' : '다른 전철이 붙으면') + '</h4><div class="lt-vt">' + y[9].map(function (z) {
            return '<p>' + vb(z[2], z[0]) + '<i>' + (z[4] ? '비분리' : esc(z[1])) + '</i><span>' + esc(z[3]) + '</span></p>';
          }).join('') + '</div></div>' : '') + '</div>';
      }).join('');
    }
    if (!x) return '';
    var c = part(x[3], x[4], x[5], x[7]), n = x[0] === 'n', v = x[11] && x[11].length;
    return head(x[1].replace(/#\d+/g, ''), x[8], n && c ? 'k">핵심 낱말' : n && v ? 'v">' + (x[11][0][8] ? '비분리동사' : '분리동사') : n ? 'n">낱말' : 'g">문법', x[10]) +
      (x[2] ? '<p>' + tx(x[2]) + '</p>' : '') + ltEx(x[9]) + c + (x[6] || []).map(function (y) {
        return '<div class="lt-sub">' + head(y[0], '', 'k">핵심 낱말', y[7]) + '<p>' + tx(y[1]) + '</p>' + ltEx(y[6]) + part(y[2], y[3], y[4], y[5]) + '</div>';
      }).join('') + pre(x[11]);
  }
  /* 결합 상자가 이미 말하는 뜻풀이(sich ärgern über + 4격은 ‘…’입니다.)뿐인 설명인지. 그런 설명은 상자 위에 되풀이하지 않는다 */
  function ltDoppelt(x, C) {
    var m = x && !ltKern(x) && !(x[9] && x[9].length) && !(x[11] && x[11].length) && /^(.+?)(?: \+ \d격)?[은는] ‘[^’]*’이?입니다\.$/.exec(x[2] || '');
    return !!m && C.some(function (y) { return y[1] === m[1]; });
  }
  /* 결합 하나 = ['p', 표현, 종류, 전치사, 격, 느낌, 전치사의 뜻, 뜻, 예, [[견줄 표현, 전치사, 격, 느낌, 뜻, 예, 본문 말의 대비어, 견줄 말의 대비어]], 뉘앙스, 본문, 자리]
     또는 명사 + 동사 = ['n', 표현, 뜻, 한 낱말, 설명, [[견줄 표현, 뜻, 본문 말의 대비어, 견줄 말의 대비어]], 뉘앙스, 본문, 자리] (README 「선생님용 Explikation」)
     본문의 말과 견줄 말 하나를 나란히 놓고, 위의 대비어와 아래의 뉘앙스 한 줄로 차이를 한눈에 보인다. 전치사의 뜻과 설명은 자료에만 두고 상자에는 적지 않는다 */
  function ltComb(y) {
    function tx(s) { return fmt(s).replace(/<\/span>(?=[가-힣])/g, '</span>\u2060'); }
    var p = y[0] === 'p', R = y[p ? 9 : 5], z = R[0] || [], neu = z.length > (p ? 6 : 2), ART = /^(der|die|das|den|dem|des|ein|eine|einen|einem|einer)$/;
    /* 수업 노트의 글(nz) {표현=뜻: [이럴 때, 쓰임, 예문, 번역]}. NVV의 쓰임과 예문은 여기에서 가져온다 */
    var nz = ((LT.nz && LT.nz.x || {})[[y[1] + '=' + y[p ? 7 : 2]].concat(R.map(function (r) { return r[0] + '=' + r[p ? 4 : 1]; })).sort().join('|')] || {}).w || {};
    function wort(t, pr, k, m, b, g) {
      var e = /^(.*?)((?: \+ (?:\d격|부정사))+)$/.exec(t), q = nz[t + '=' + m] || [], w = e ? e[1] : t, c = k || (e ? e[2].slice(1) : p ? '' : (q[1] || '').replace(new RegExp('^' + w.split(' ').pop() + ' (?=\\+)'), ''));
      return { T: w.split(' '), p: pr, k: c, m: m, b: b || q[2] || '', g: g || q[0] || '' };
    }
    var A = wort(y[1], p ? y[3] : '', p ? y[4] : '', y[p ? 7 : 2], p ? y[8] : '', neu ? z[p ? 6 : 2] : ''), B = z.length ? wort(z[0], p ? z[1] : '', p ? z[2] : '', z[p ? 4 : 1], p ? z[5] : '', neu ? z[p ? 7 : 3] : '') : null;
    /* 전치사와, 두 표현에서 서로 다른 낱말의 색을 달리한다(eine Chance nutzen · eine Chance verpassen). 관사는 그것만 다를 때 */
    function nur(a, b) { return a.T.filter(function (t) { return b.T.indexOf(t) < 0 && t !== a.p; }); }
    var gl = B && A.T.some(function (t) { return t !== A.p && !ART.test(t) && B.T.indexOf(t) >= 0; }), ua = gl ? nur(A, B) : [], ub = gl ? nur(B, A) : [], viel = ua.concat(ub).some(function (t) { return !ART.test(t); });
    function karte(x, u, ist) {
      var at = x.p ? x.T.lastIndexOf(x.p) : -1;
      return '<div class="lt-kc' + (ist ? ' ist' : '') + '"><p class="lt-kl"><strong>' + esc(x.g) + '</strong>' + (ist ? '<i>본문</i>' : '') + '</p><p class="lt-ke"><b lang="de">' +
        x.T.map(function (t, i) { return i === at || u.indexOf(t) >= 0 && !(viel && ART.test(t)) ? '<u>' + esc(t) + '</u>' : esc(t); }).join(' ') + '</b>' + (x.k ? '<em' + (p && !x.p ? ' class="x"' : '') + '>' + esc(x.k).replace(/\+ /g, '+\u00a0') + '</em>' : '') + '</p><p class="lt-km">' + esc(x.m).replace(/\)(?=[가-힣])/g, ')\u2060') + '</p>' +
        (ist && !p && y[3] ? '<p class="lt-k1">= <b lang="de">' + esc(y[3]) + '</b></p>' : '') + (x.b ? '<p class="lt-kx" lang="de">' + esc(x.b) + '</p>' : '') + '</div>';
    }
    var nu = y[p ? 10 : 6], hier = y[p ? 11 : 7];
    if (!neu && nu && !(nu.match(/[A-Za-zÄÖÜäöüß]+/g) || []).every(function (t) { return A.T.indexOf(t) >= 0 || B && B.T.indexOf(t) >= 0; })) nu = ''; /* 예전 자료의 「고르는 법」이 보이지 않는 표현을 말하면 적지 않는다 */
    return '<div class="lt-ks"><p class="lt-ph"><span class="c">' + (p ? esc(y[2]) : '명사 + 동사 (NVV)') + '</span></p><div class="lt-k2">' + karte(A, ua, true) + (B ? karte(B, ub) : '') + '</div>' +
      (nu ? '<p class="lt-kn">' + tx(nu) + '</p>' : '') + (hier ? '<p class="lt-kh">' + tx(hier) + '</p>' : '') + '</div>';
  }
  /* 설명 상자: 낱말 위에(자리가 없으면 아래에) 뜬다. 떨어져 있는 말은 함께 표시한다. 위아래로 넘치면 두 단으로 놓고, 그래도 넘치면 글씨를 줄인다. 그래도 넘치면 마우스를 올렸을 때는 화면 안으로 옮기고(낱말을 가릴 수 있다), 눌렀을 때는 넘친 만큼 화면을 내린다 */
  function lehrerTips() {
    var pop = document.createElement('div'), at = null, pin = false, timer = 0;
    pop.className = 'lt-pop'; pop.id = 'lt-pop'; pop.setAttribute('role', 'tooltip'); pop.hidden = true;
    V.appendChild(pop);
    function mates(w) { /* 같은 설명의 자리와, 같은 결합에 드는 자리 */
      var c = w.dataset.c ? w.dataset.c.split(' ') : [];
      return $$('.lt-w', w.closest('.lt-de')).filter(function (y) {
        return y === w || w.dataset.w !== '' && y.dataset.w === w.dataset.w || c.some(function (k) { return (' ' + y.dataset.c + ' ').indexOf(' ' + k + ' ') >= 0; });
      });
    }
    function hide() {
      clearTimeout(timer);
      if (at) mates(at).forEach(function (x) { x.classList.remove('on'); x.removeAttribute('aria-describedby'); });
      at = null; pin = false; pop.hidden = true; pop.classList.remove('pin');
    }
    function place(w, px, down) {
      var rs = w.getClientRects(), r = rs[0], b = V.getBoundingClientRect(), i;
      if (px != null) for (i = 0; i < rs.length; i++) if (px.x >= rs[i].left - 2 && px.x <= rs[i].right + 2 && px.y >= rs[i].top - 4 && px.y <= rs[i].bottom + 4) r = rs[i];
      var nav = document.querySelector('.topnav'), top = nav ? Math.max(0, nav.getBoundingClientRect().bottom) : 0, H = window.innerHeight;
      var up, y, over = 0, wide = V.clientWidth >= 820;
      pop.classList.remove('two', 'tight', 'over');
      var room = Math.max(r.top - 12 - top, H - r.bottom - 14);
      if (wide && pop.offsetHeight > room && pop.querySelector('.lt-c+.lt-c, .lt-va+.lt-vb')) pop.classList.add('two');
      if (wide && pop.offsetHeight > room) pop.classList.add('tight');
      var pw = pop.offsetWidth, ph = pop.offsetHeight, cx = r.left + r.width / 2, x = Math.max(12, Math.min(cx - pw / 2, V.clientWidth - pw - 12));
      up = r.top - ph - 12 >= top; y = up ? r.top - ph - 11 : r.bottom + 11;
      if (!up && y + ph > H - 6) {
        if (down) over = Math.max(0, Math.min(y + ph - H + 10, r.top - top - 12)); /* 낱말은 화면에 남게 */
        else { y = Math.max(top + 8, H - ph - 8); pop.classList.add('over'); }
      }
      pop.classList.toggle('below', !up);
      pop.style.left = (x - b.left) + 'px';
      pop.style.top = y - b.top + 'px';
      pop.style.setProperty('--ax', Math.max(14, Math.min(cx - x, pw - 14)) + 'px');
      return over;
    }
    function open(w, px, down) {
      clearTimeout(timer);
      if (at !== w) {
        hide();
        var S = LT.s[+w.closest('.lt-s').dataset.n];
        var x = w.dataset.w === '' ? null : S.w[+w.dataset.w], C = w.dataset.c ? w.dataset.c.split(' ').map(function (k) { return S.c[+k]; }) : [];
        pop.innerHTML = ((ltDoppelt(x, C) ? '' : ltTip(x)) + C.map(ltComb).join('')).replace(/’(?=[가-힣])/g, '’\u2060'); /* ‘뜻’ 과 ‘입니다’ 사이에서 줄이 나뉘지 않게 */
        pop.hidden = false; at = w;
        mates(w).forEach(function (y) { y.classList.add('on'); y.setAttribute('aria-describedby', 'lt-pop'); });
      }
      return place(w, px, down);
    }
    function hold(w, px) { /* 눌러서 연 설명: 다른 곳을 누를 때까지 남고, 아래로 넘치면 그만큼 화면을 내린다 */
      var over = open(w, px, true); pin = true; pop.classList.add('pin');
      if (over > 0) window.scrollBy({ top: over, behavior: reduce ? 'auto' : 'smooth' });
    }
    V.addEventListener('mouseover', function (e) {
      var w = e.target.closest && e.target.closest('.lt-de .lt-w');
      if (w) { if (!pin) open(w, { x: e.clientX, y: e.clientY }); }
    });
    V.addEventListener('mouseout', function (e) {
      var w = e.target.closest && e.target.closest('.lt-de .lt-w');
      if (!w || pin) return;
      clearTimeout(timer); timer = setTimeout(function () { if (!pin) hide(); }, 90);
    });
    V.addEventListener('focusin', function (e) { var w = e.target.closest && e.target.closest('.lt-de .lt-w'); if (w && !pin && w.matches(':focus-visible')) open(w); });
    V.addEventListener('focusout', function (e) { if (!pin && at && e.target === at) hide(); });
    document.addEventListener('click', function (e) {
      if (e.target.closest && e.target.closest('.lt-pop')) return;
      var w = e.target.closest && e.target.closest('.lt-de .lt-w');
      if (!w) { hide(); return; }
      if (pin && at && mates(at).indexOf(w) >= 0) { hide(); return; }
      hold(w, { x: e.clientX, y: e.clientY });
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') hide();
      else if ((e.key === 'Enter' || e.key === ' ') && e.target.closest && e.target.closest('.lt-de .lt-w')) { e.preventDefault(); if (pin) hide(); else hold(e.target); }
    });
    window.addEventListener('resize', function () { if (at) place(at, null, pin); }); /* 위쪽 메뉴가 숨거나 나타나도 창 크기가 바뀐다 */
    document.addEventListener('soda:view', hide);
  }
  /* 직역 · 번역 가리기: 이 탭에서 챕터를 옮겨도 그대로 둔다 */
  function ltMask(k, on) {
    V.classList.toggle('m-lt-' + k, on);
    var b = $('[data-action="lt-' + k + '"]');
    b.setAttribute('aria-pressed', on); b.textContent = (k === 'l' ? '직역' : '번역') + (on ? ' 보이기' : ' 가리기');
    $$('.lt-' + k + '.open').forEach(function (p) { p.classList.remove('open'); });
    $('.lt-hint').hidden = !(V.classList.contains('m-lt-l') || V.classList.contains('m-lt-k'));
    try { sessionStorage.setItem('soda-lehrer-exp:' + k, on ? '1' : ''); } catch (e) {}
  }

  /* ---------- mount ---------- */
  function comic() { var t = document.getElementById('tpl-comic'); return t ? t.innerHTML : ''; }
  $('#col').innerHTML = LT ? lehrerHero() + lehrer() + summary() : hero() + reading() + explain() + summary();
  if (LT) {
    V.classList.add('is-lehrer'); lehrerTips();
    ['l', 'k'].forEach(function (k) { var on = ''; try { on = sessionStorage.getItem('soda-lehrer-exp:' + k); } catch (e) {} if (on) ltMask(k, true); });
  }

  /* ---------- behaviour ---------- */
  var state = { level: 'all', core: false, allKo: false };
  function scrollTo(el) { el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' }); }
  function flash(el) { el.classList.add('flash'); setTimeout(function () { el.classList.remove('flash'); }, 1800); }
  function setOpen(art, open) {
    var b = $('[data-action="toggle"]', art), d = $('.details', art);
    d.hidden = !open; b.setAttribute('aria-expanded', open); b.textContent = open ? '해설 접기' : '해설 보기';
  }
  function openAndGo(n) {
    var art = document.getElementById('s-' + n); if (!art) return;
    if (art.hidden) { state.level = 'all'; state.core = false; applyFilter(); }
    if (!LT) setOpen(art, true); /* 선생님용은 그 문장으로 옮기기만 한다 */
    scrollTo(art); flash(art);
  }
  function toText(n) { var r = document.getElementById('r-' + n); if (!r) return; scrollTo(r); flash(r); }
  function applyFilter() {
    if (LT) return; /* 선생님용에는 문장 거르기가 없다 */
    var shown = 0;
    $$('.entry').forEach(function (a) {
      var ok = (state.level === 'all' || a.dataset.level === state.level) && (!state.core || a.dataset.core === '1');
      a.hidden = !ok; if (ok) shown++;
    });
    $$('[data-lvf]').forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.lvf === state.level); });
    $('[data-action="core"]').setAttribute('aria-pressed', state.core);
    $('#fcount').textContent = shown === D.sentences.length ? '' : shown + '개 문장 표시 중';
  }
  function selectTab(tab) {
    var list = tab.parentNode;
    $$('.tab', list).forEach(function (t) {
      var on = t === tab; t.setAttribute('aria-selected', on); t.tabIndex = on ? 0 : -1;
      document.getElementById(t.getAttribute('aria-controls')).hidden = !on;
    });
  }
  V.addEventListener('click', function (e) {
    var t = e.target;
    var go = t.closest('[data-go]'); if (go) { e.preventDefault(); openAndGo(+go.dataset.go); return; }
    var rs = t.closest('.rs'); if (rs) { openAndGo(+rs.dataset.open); return; }
    var lf = t.closest('[data-lvf]'); if (lf) { state.level = lf.dataset.lvf; applyFilter(); return; }
    var tab = t.closest('.tab'); if (tab) { selectTab(tab); return; }
    var rt = t.closest('[data-rate]'); if (rt) { setRate(+rt.dataset.rate); return; }
    var a = t.closest('[data-action]');
    if (!a) { var ln = t.closest('.lt-ln'); if (ln && V.classList.contains(ln.classList.contains('lt-l') ? 'm-lt-l' : 'm-lt-k')) ln.classList.toggle('open'); return; }
    var art = a.closest('.entry, .lt-s');
    switch (a.dataset.action) {
      case 'toggle': setOpen(art, $('.details', art).hidden); break;
      case 'totext': toText(+art.dataset.n); break;
      case 'rev-de': art.classList.add('rev-de'); break;
      case 'rev-ko': art.classList.add('rev-ko'); break;
      case 'pko':
        var p = document.getElementById('pko-' + a.dataset.p), open = p.hidden;
        p.hidden = !open; a.setAttribute('aria-expanded', open); a.textContent = open ? '이 단락 해석 닫기' : '이 단락 해석'; break;
      case 'allko':
        state.allKo = !state.allKo; a.setAttribute('aria-pressed', state.allKo); a.textContent = state.allKo ? '해석 모두 닫기' : '해석 모두 보기';
        $$('.para-ko').forEach(function (p) { p.hidden = !state.allKo; });
        $$('[data-action="pko"]').forEach(function (b) { b.setAttribute('aria-expanded', state.allKo); b.textContent = state.allKo ? '이 단락 해석 닫기' : '이 단락 해석'; }); break;
      case 'core': state.core = !state.core; applyFilter(); break;
      case 'play': togglePlay(); break;
      case 'say': playSeg(+art.dataset.n); break;
      case 'notiz': saveNotiz(a); break;
      case 'lt-l': case 'lt-k': var lk = a.dataset.action.slice(3); ltMask(lk, !V.classList.contains('m-lt-' + lk)); break;
    }
  });
  V.addEventListener('change', function (e) {
    if (e.target.id === 'stepmode') { if (e.target.checked && au && !au.paused) armStep(); else stepStop = 0; return; }
    if (!e.target.matches('[data-action="done"]')) return;
    var art = e.target.closest('.entry'), n = +art.dataset.n;
    if (e.target.checked) doneSet[n] = true; else delete doneSet[n];
    art.classList.toggle('is-done', e.target.checked);
    saveDone();
  });
  V.addEventListener('keydown', function (e) {
    var tab = e.target.closest && e.target.closest('.tab'); if (!tab) return;
    var tabs = $$('.tab', tab.parentNode), i = tabs.indexOf(tab), j = -1;
    if (e.key === 'ArrowRight') j = (i + 1) % tabs.length; else if (e.key === 'ArrowLeft') j = (i - 1 + tabs.length) % tabs.length;
    else if (e.key === 'Home') j = 0; else if (e.key === 'End') j = tabs.length - 1;
    if (j >= 0) { e.preventDefault(); selectTab(tabs[j]); tabs[j].focus(); }
  });

  /* ---------- audio ---------- */
  var au = AUDIO ? document.getElementById('audio') : null, trk = null;
  var seg = null, raf = 0, curN = 0, stepStop = 0;
  function mmss(t) { if (!t || isNaN(t) || t === Infinity) return '0:00'; var m = Math.floor(t / 60), s = Math.floor(t % 60); return m + ':' + (s < 10 ? '0' : '') + s; }
  function sayLabel(b, on, txt) { b.setAttribute('aria-pressed', on ? 'true' : 'false'); $('span', b).textContent = txt || (on ? '멈추기' : '문장 듣기'); }
  function stopSeg() {
    seg = null;
    $$('.say[aria-pressed="true"]').forEach(function (b) { sayLabel(b, false); });
  }
  function follow() {
    if (!TIMED || !au) return;
    var t = au.currentTime, n = 0;
    for (var i = 0; i < D.sentences.length; i++) { var x = D.sentences[i]; if (x.t && t >= x.t[0] - 0.03 && t < x.t[1]) { n = x.n; break; } }
    if (n === curN) return;
    if (curN) { var o = document.getElementById('r-' + curN); if (o) o.classList.remove('speaking'); }
    if (n) { var r = document.getElementById('r-' + n); if (r) r.classList.add('speaking'); }
    curN = n;
  }
  function loop() {
    if (seg && au.currentTime >= seg.end) { au.pause(); au.currentTime = seg.end; stopSeg(); }
    else if (!seg && stepStop && au.currentTime >= stepStop) { au.pause(); stepStop = 0; }
    follow();
    if (!au.paused) raf = requestAnimationFrame(loop);
  }
  function armStep() {
    stepStop = 0;
    var box = document.getElementById('stepmode');
    if (!box || !box.checked || seg) return;
    var t = au.currentTime;
    for (var i = 0; i < D.sentences.length; i++) { var x = D.sentences[i]; if (x.t && t < x.t[1] - 0.05) { stepStop = x.t[1]; break; } }
  }
  function playSeg(n) {
    var s = byN[n]; if (!au || !s || !s.t) return;
    if (seg && seg.n === n && !au.paused) { au.pause(); stopSeg(); return; }
    var b = $('#s-' + n + ' .say');
    if (b && trk.state !== 'ready') sayLabel(b, true, '받는 중…');
    trk.run(function () {
      stopSeg(); seg = { n: n, end: s.t[1] };
      au.currentTime = s.t[0]; SODA.play(au);
      if (b) sayLabel(b, true);
    });
  }
  function togglePlay() {
    if (!au) return;
    if (trk.state === 'ready' && !au.paused) { au.pause(); return; }
    trk.run(function () { stopSeg(); armStep(); SODA.play(au); });
  }
  function setRate(r) { if (!au) return; trk.setRate(r); $$('[data-rate]').forEach(function (b) { b.setAttribute('aria-pressed', +b.dataset.rate === r); }); }
  if (au) {
    var pb = $('.play'), seek = $('#seek'), box = $('.player', V), note = null, dragging = false;
    var paint = function () {
      var on = trk.state === 'ready' && !au.paused;
      pb.innerHTML = on ? ICON.pause : ICON.play;
      pb.setAttribute('aria-label', on ? '일시 정지' : '원문 듣기');
      box.classList.toggle('busy', trk.state === 'loading');
      var msg = trk.state === 'loading' ? '음원을 받는 중입니다' + (trk.pct ? ' · ' + trk.pct + '%' : '…') : trk.state === 'error' ? '음원을 받지 못했습니다. 인터넷 연결을 확인하고 재생 버튼을 다시 누르십시오.' : '';
      if (msg && !note) { note = document.createElement('p'); note.className = 'player-note'; note.setAttribute('role', 'status'); box.appendChild(note); }
      if (note) { note.textContent = msg; note.hidden = !msg; }
      if (trk.state === 'error') stopSeg();
      if (trk.state === 'ready') $('#tdur').textContent = mmss(au.duration);
    };
    trk = SODA.track(au, AID, paint);
    var live = function () { return trk.state === 'ready'; };
    au.addEventListener('timeupdate', function () { if (!live()) return; $('#tcur').textContent = mmss(au.currentTime); if (!dragging && au.duration) seek.value = Math.round(1000 * au.currentTime / au.duration); });
    au.addEventListener('play', function () { if (!live()) return; paint(); cancelAnimationFrame(raf); raf = requestAnimationFrame(loop); });
    au.addEventListener('pause', function () { if (!live()) return; paint(); if (seg && !au.ended) stopSeg(); });
    au.addEventListener('ended', function () { if (!live()) return; stopSeg(); follow(); paint(); });
    au.addEventListener('seeked', function () { if (live()) follow(); });
    seek.addEventListener('input', function () { dragging = true; if (live() && au.duration) $('#tcur').textContent = mmss(au.duration * seek.value / 1000); });
    seek.addEventListener('change', function () {
      var v = seek.value / 1000; dragging = false;
      if (live()) { stopSeg(); if (au.duration) au.currentTime = au.duration * v; armStep(); }
      else trk.run(function () { if (au.duration) au.currentTime = au.duration * v; SODA.play(au); });
    });
    /* 해설을 연 뒤 잠시 있으면 미리 받아 둔다 */
    var pre = function () {
      if (trk.state !== 'idle' || SODA.page() !== 'view' || SODA.view() !== 'exp') return;
      setTimeout(function () { if (trk.state === 'idle' && SODA.page() === 'view' && SODA.view() === 'exp') SODA.warm(AID, function () { if (trk.state === 'idle') trk.load(); }); }, 1200);
    };
    document.addEventListener('soda:view', pre);
    new MutationObserver(pre).observe(document.documentElement, { attributes: true, attributeFilter: ['data-page'] });
    pre();
  }


  applyFilter();
  if (!LT) memoPad();

  /* ---------- 메모장(학생용, 2026-12-27) ----------
     글 옆에 고정된 긴 메모장. 스크롤해도 화면 높이만큼 길게 옆에 남는다. 좁은 화면(860px 이하)에서는 옆 자리가 없어 오른쪽 아래 「메모」 버튼으로 위쪽에 열고 닫는다.
     글은 양쪽 정렬이고, 「가」 두 개로 메모 글씨 크기를 바꾼다. 화면 전체의 글씨 크기(--sfz)도 함께 곱해진다. 인쇄에는 나오지 않는다.
     저장: localStorage 'soda-memo|a2-17' = {v:1, t 글, f 글씨 크기(px, 16이면 없음)}. 포탈에 로그인한 학생의 값은 sync.js 가 서버에 올린다.
     전에 쓰던 메모 상자('soda-box|a2-17' = {b:[{a 붙은 곳, y, t, f}…]})의 글은 위에서부터 차례로 이어 붙여 보여 주고, 학생이 고치면 새 이름으로 저장한다. 예전 값은 지우지 않는다. */
  function memoPad() {
    var U = window.SODA_UEB || {}, id = U.level && U.no ? String(U.level).toLowerCase() + '-' + U.no : D.skey || D.title, MK = 'soda-memo|' + id;
    var IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (/Mac/.test(navigator.platform) && navigator.maxTouchPoints > 1);
    var FZ = [12, 13, 14, 15, 16, 18, 20, 22, 24, 28, 32, 36, 42, 48], LOW = IOS ? 4 : 0, size = 16, timer = 0, dirty = false;
    var box = document.createElement('aside'), btn = document.createElement('button');
    var SVG = function (d) { return '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + d + '</svg>'; };
    function read(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }

    box.className = 'memo'; box.id = 'memo'; box.setAttribute('aria-label', '메모장');
    box.innerHTML = '<div class="memo-h"><b>메모</b><small>자동 저장</small>' +
      '<button type="button" class="memo-f" data-f="-1" aria-label="메모 글씨 작게" title="글씨 작게">가</button><button type="button" class="memo-f up" data-f="1" aria-label="메모 글씨 크게" title="글씨 크게">가</button>' +
      '<button type="button" class="memo-x" aria-label="메모장 닫기" title="닫기">' + SVG('<path d="M6 6l12 12M18 6L6 18"/>') + '</button></div>' +
      '<textarea class="memo-t" data-soda-fs="own" placeholder="여기에 적으세요" aria-label="메모" spellcheck="false" autocomplete="off"></textarea>';
    btn.type = 'button'; btn.className = 'memo-b'; btn.setAttribute('aria-controls', 'memo'); btn.setAttribute('aria-expanded', 'false');
    btn.innerHTML = SVG('<path d="M4 20l4.2-1L19 8.2a2.1 2.1 0 0 0-3-3L5.2 16z"/>') + '<span>메모</span>';
    V.classList.add('has-memo'); $('#col').parentNode.appendChild(box); V.appendChild(btn);
    var tx = $('.memo-t', box);

    /* 예전 메모 상자의 글: 제목 → 원문 → 문장 → 정리 차례로 잇고, 문장 곁에 있던 메모에는 문장 번호를 적는다 */
    function old() {
      var o = read('soda-box|' + id), L = o && Array.isArray(o.b) ? o.b.filter(function (b) { return b && String(b.t || '').trim(); }) : [];
      function at(b) { var m = /^([hRrEsz])(\d*)$/.exec(String(b.a || '')) || ['', 'h', 0]; return 'hRrEsz'.indexOf(m[1]) * 1e4 + (+m[2] || 0); }
      L.sort(function (a, b) { return at(a) - at(b) || (+a.y || 0) - (+b.y || 0); });
      if (L.length) size = +L[L.length - 1].f || 16;
      return L.map(function (b) { var m = /^s(\d+)$/.exec(String(b.a || '')); return (m ? '[' + m[1] + '번 문장] ' : '') + String(b.t).trim(); }).join('\n\n');
    }
    function save() {
      clearTimeout(timer); timer = 0; if (!dirty) return; dirty = false;
      var o = { v: 1, t: tx.value }; if (size !== 16) o.f = size;
      try { localStorage.setItem(MK, JSON.stringify(o)); } catch (e) {}
    }
    function later() { dirty = true; clearTimeout(timer); timer = setTimeout(save, 400); }
    /* 글씨 크기. 아이폰 · 아이패드는 16px보다 작은 칸에 적으려 하면 화면을 확대하므로 16px 아래로는 보이지 않게 한다 */
    function font() {
      if (FZ.indexOf(size) < 0) size = 16;
      tx.style.setProperty('--tf', (IOS ? Math.max(16, size) : size) + 'px');
      $('[data-f="-1"]', box).disabled = FZ.indexOf(size) <= LOW; $('[data-f="1"]', box).disabled = FZ.indexOf(size) >= FZ.length - 1;
    }
    var o = read(MK);
    if (o && typeof o.t === 'string') { tx.value = o.t; size = +o.f || 16; } else tx.value = old();
    font();

    $$('.memo-f', box).forEach(function (f) {
      f.addEventListener('pointerdown', function (e) { e.preventDefault(); }); /* 적던 자리를 그대로 둔다(핸드폰 자판도 닫히지 않게) */
      f.addEventListener('click', function () { size = FZ[Math.max(LOW, Math.min(FZ.length - 1, FZ.indexOf(size) + +f.dataset.f))]; font(); later(); });
    });
    tx.addEventListener('input', later); tx.addEventListener('blur', save);
    /* 좁은 화면: 열고 닫기. 자판이 아래를 가리므로 메모장은 위쪽에 연다 */
    function open(on) { save(); box.classList.toggle('open', on); V.classList.toggle('memo-open', on); btn.setAttribute('aria-expanded', on ? 'true' : 'false'); if (!on) { tx.blur(); btn.focus({ preventScroll: true }); } }
    btn.addEventListener('click', function () { open(!box.classList.contains('open')); });
    $('.memo-x', box).addEventListener('click', function () { open(false); });
    box.addEventListener('keydown', function (e) { if (e.key === 'Escape' && box.classList.contains('open')) open(false); });
    document.addEventListener('soda:view', save);
    document.addEventListener('visibilitychange', function () { if (document.hidden) save(); });
    window.addEventListener('pagehide', save);
  }
})();
/* SODA Übungen · Teil 6 Schreiben mit Kurzübungen (2026-11) */
(function(){
/* SODA 글쓰기 자동 확인 엔진 (A2 · B1 · B2) */
var ENG = (function(){
  var L = 'a-zäöüß';
  var ABBR = ['z.','b.','z.b.','bzw.','ca.','usw.','etc.','d.h.','u.a.','nr.','dr.','vgl.','evtl.','bzw.'];
  var PRON = ['ich','du','er','sie','es','wir','ihr','man'];
  var DET = ['der','die','das','den','dem','des','ein','eine','einen','einem','einer','mein','meine','meinen','meinem','meiner','unser','unsere','unseren','unserem','unserer','dein','deine','deinen','deinem','deiner'];
  var FRONT = ['am samstagmorgen','am sonntagmorgen','am samstagabend','am sonntagabend','am samstag','am sonntag','am montag','am dienstag','am mittwoch','am donnerstag','am freitag',
    'am wochenende','am morgen','am vormittag','am mittag','am nachmittag','am abend','am ende','in der nacht','in der woche','nach dem frühstück','nach dem essen','nach dem mittagessen',
    'letztes wochenende','letzten samstag','letzten sonntag','letzten sommer','letzten winter','letztes jahr','letzte woche','im sommer','im winter','im urlaub','in den ferien',
    'zuerst','dann','danach','später','also','deshalb','deswegen','trotzdem','außerdem','leider','dort','gestern','heute','normalerweise','meistens','manchmal','oft',
    'schließlich','anschließend','abends','morgens','nachmittags','plötzlich','endlich','vielleicht','zum glück','zum beispiel','meiner meinung nach','am liebsten','jetzt'];
  var FRONT_W = FRONT.map(function(p){ return p.split(' '); }).sort(function(a,b){ return b.length - a.length; });
  var TIMEN = ['abend','morgen','nachmittag','vormittag','mittag','nacht','früh'];
  var CONJ = ['weil','dass','wenn','ob','obwohl','nachdem','bevor','sodass','falls','sobald','seitdem'];
  var WW = ['wann','wo','wie','was','wer','warum','wohin','woher','wieso','weshalb'];
  var CUT = ['und','oder','aber','sondern'];
  var FINITE = ('habe hast hat habt hatte hattest hatten hattet bin bist ist sind seid war warst waren wart kann kannst könnt konnte konntest konnten muss musst müsst musste musstest mussten '+
    'will willst wollt wollte wolltest wollten darf darfst dürft durfte durften soll sollst sollt sollte solltest sollten mag magst möchte möchtest möchten wird wirst werdet wurde wurdest wurden '+
    'würde würdest würden hätte hättest hätten wäre wärst wären könnte könntest könnten müsste müssten gibt gab geht ging gehst gehe kommt kam komme kommst fährt fuhr fahre fährst steht stand stehe '+
    'liegt lag sitzt saß beginnt begann fängt fing findet fand finde macht machte mache machst kostet kostete heißt hieß bleibt blieb bleibe sieht sah sehe siehst nimmt nahm nehme isst aß esse trinkt trinke '+
    'liest lese schläft schlafe arbeitet arbeite wohnt wohne lernt lerne spielt spiele kocht koche kauft kaufe läuft hilft zeigt bringt denkt denke glaubt glaube braucht brauche kennt kenne kannte '+
    'dauert regnet regnete scheint gefällt gefiel schmeckt passt fehlt erinnert erinnere treffe trifft traf fährst gehst hast').split(' ');
  var HAB = ['habe','hast','hat','haben','habt','hatte','hattest','hatten','hattet'];
  var SEI = ['bin','bist','ist','sind','seid','war','warst','waren','wart'];
  var PASS = ['wurde','wurden','wird','werden','worden','werde','wirst','werdet','würde','würden'];
  var MODAL = ['kann','kannst','könnt','konnte','konnten','muss','musst','müsst','musste','mussten','will','willst','wollte','wollten','möchte','möchtest','möchten','soll','sollst','sollte','sollten','darf','darfst','durfte','durften','könnte','könnten','müsste','müssten'];
  var SEIN_ONLY = ['gegangen','gekommen','geblieben','gewesen','geworden','aufgestanden','eingeschlafen','aufgewacht','angekommen','ausgefallen','mitgekommen','zurückgekommen','weggegangen','losgegangen',
    'ausgestiegen','eingestiegen','umgestiegen','gestorben','passiert','geschehen','verschwunden','gereist','gewandert','aufgewachsen','abgefahren','begegnet','gestiegen','gelandet','gerannt'];
  var HABEN_ONLY = ['gegessen','getrunken','gespielt','getanzt','gelernt','gelesen','geschlafen','gearbeitet','gelacht','gewartet','geregnet','geschienen','gefrühstückt','telefoniert','angerufen','gesehen',
    'gelegt','geduscht','gekannt','gesagt','gefeiert','gesungen'];
  var NOTINF = ['lassen','haben','sein','werden','können','müssen','wollen','dürfen','sollen','mögen','morgen','einen','deinen','meinen','seinen','ihren','unseren','keinen','kleinen','großen','guten','neuen','alten',
    'schönen','anderen','vielen','allen','beiden','wenigen','oben','unten','neben','wegen','eben','offen','zusammen','eigenen','jeden','diesen','welchen','solchen','ganzen','letzten','nächsten','ersten','zweiten'];
  var PART_RE = new RegExp('^(ge['+L+']+(t|en)|(ab|an|auf|aus|bei|ein|mit|nach|vor|weg|zu|zurück|los|fest|hin|her|teil|statt|fern|kennen|spazieren|heraus|herein|hinaus|hinein|herum|vorbei|zusammen|weiter|wieder|um|fort|nieder|voran|voraus|zurecht|frei)ge['+L+']+(t|en)|(be|emp|ent|er|ver|zer|miss)['+L+']+(t|en)|['+L+']+iert)$');
  var WEAK_RE = new RegExp('^((ab|an|auf|aus|bei|ein|mit|nach|vor|weg|zu|zurück|los|fest|hin|her|teil|statt|fern|kennen|spazieren|heraus|herein|hinaus|hinein|herum|vorbei|zusammen|weiter|wieder|um|fort|nieder|voran|voraus|zurecht|frei)?ge['+L+']{2,}t|['+L+']{3,}iert)$');
  var INSEP_T = new RegExp('^(be|emp|ent|er|ver|zer|miss)['+L+']{2,}t$');
  var STRONG = ('gegeben abgegeben ausgegeben angegeben angefangen gefunden geschrieben gelesen gesehen gegessen getrunken geschlafen genommen mitgenommen gesprochen getroffen gefahren gegangen gekommen '+
    'geblieben geholfen geworden gewesen eingeladen geschienen gebacken gewaschen gestanden gesessen gelegen geflogen gelaufen geschwommen gesungen verloren verstanden geschnitten gestohlen '+
    'aufgestanden eingeschlafen angekommen ausgefallen mitgekommen zurückgekommen weggegangen losgegangen ausgestiegen eingestiegen umgestiegen gestorben verschwunden aufgewachsen abgefahren').split(' ');
  var GE_INF = ['geben','gehen','gewinnen','genießen','gehören','gelingen','geschehen','gelten','gewöhnen','gestehen','gefallen','gehorchen','gebrauchen','gestalten','genügen','gefährden','gelangen','geraten','gestatten','gewähren','gewährleisten','gedenken','genesen','gebühren','geleiten','gebieten'];
  var STRONG_RE = new RegExp('^(ab|an|auf|aus|bei|ein|mit|nach|vor|weg|zu|zurück|los|fest|hin|her|teil|statt|fern|heraus|herein|hinaus|hinein|herum|vorbei|zusammen|weiter|wieder|um|fort|nieder|voran|voraus|zurecht|frei)?(ge['+L+']{2,}en)$');
  function isPart(n){
    if (WEAK_RE.test(n) || STRONG.indexOf(n) >= 0 || SEIN_ONLY.indexOf(n) >= 0 || HABEN_ONLY.indexOf(n) >= 0) return true;
    var m = n.match(STRONG_RE);
    return !!(m && GE_INF.indexOf(m[2]) < 0);
  }
  function isPartLoose(n){ return isPart(n) || INSEP_T.test(n); }

  function tok(t){
    var out = [];
    (t||'').trim().split(/\s+/).forEach(function(raw){
      if (!new RegExp('['+L+'0-9]','i').test(raw)){
        if (/^[–—\-:;()]+$/.test(raw) && out.length) out[out.length-1].comma = true;
        return;
      }
      var core = raw.replace(/^[^A-Za-zÄÖÜäöüß0-9]+/, '').replace(/[^A-Za-zÄÖÜäöüß0-9]+$/, '');
      var end = /[.!?]["“”»«']?$/.test(raw) && ABBR.indexOf(raw.toLowerCase()) < 0 && !/^\d+\.$/.test(raw);
      out.push({ raw: raw, core: core, n: core.toLowerCase().replace(new RegExp('[^'+L+'0-9]','g'), ''),
        comma: /[,;:–)]["“”»«']?$/.test(raw) || (!end && /["“”»«]$/.test(raw)), end: end, q: /\?["“”»«']?$/.test(raw) });
    });
    return out;
  }
  function sents(t){
    var out = [], cur = [];
    tok(t).forEach(function(w){ cur.push(w); if (w.end){ out.push(cur); cur = []; } });
    if (cur.length) out.push(cur);
    return out;
  }
  function stext(s){ return s.map(function(w){ return w.raw; }).join(' '); }
  function wc(t){ return tok(t).length; }
  function words(t){ return tok(t).map(function(w){ return w.n; }).filter(Boolean); }
  function match(list, w){
    w = w.toLowerCase();
    var a = w.charAt(0) === '*', b = w.slice(-1) === '*', core = w.replace(/^\*|\*$/g, '');
    return list.some(function(x){
      if (a && b) return x.indexOf(core) >= 0;
      if (b) return x.indexOf(core) === 0;
      if (a) return x.slice(-core.length) === core;
      return x === core;
    });
  }
  function hasAny(t, list){
    var ws = words(t), joined = ' ' + ws.join(' ') + ' ';
    return list.some(function(w){
      if (w.indexOf(' ') >= 0) return joined.indexOf(' ' + w.toLowerCase() + ' ') >= 0;
      return match(ws, w);
    });
  }
  function countAny(t, list){
    var ws = words(t); var n = 0;
    ws.forEach(function(x){ if (list.indexOf(x) >= 0) n++; });
    return n;
  }
  function frontAt(s, i){
    for (var k = 0; k < FRONT_W.length; k++){
      var p = FRONT_W[k], ok = true;
      for (var j = 0; j < p.length; j++){ if (!s[i+j] || s[i+j].n !== p[j]){ ok = false; break; } }
      if (ok){
        var len = p.length;
        if ((p[0] === 'heute' || p[0] === 'gestern') && s[i+len] && TIMEN.indexOf(s[i+len].n) >= 0) len++;
        return len;
      }
    }
    return 0;
  }
  function clauses(s){
    var out = [], cur = [], coord = false;
    s.forEach(function(w, i){
      if (CUT.indexOf(w.n) >= 0 && cur.length){ out.push({ ws: cur, coord: coord }); cur = []; coord = true; return; }
      if (CONJ.indexOf(w.n) >= 0 && cur.length){ out.push({ ws: cur, coord: coord }); cur = []; coord = false; }
      cur.push(w);
      if (w.comma){ out.push({ ws: cur, coord: coord }); cur = []; coord = false; }
    });
    if (cur.length) out.push({ ws: cur, coord: coord });
    return out;
  }
  function hasFinite(ns){ return ns.some(function(x){ return HAB.indexOf(x) >= 0 || SEI.indexOf(x) >= 0 || MODAL.indexOf(x) >= 0 || FINITE.indexOf(x) >= 0 || PASS.indexOf(x) >= 0; }); }
  function isInf(w){
    if (!w || w.core.charAt(0) !== w.core.charAt(0).toLowerCase()) return false;
    var n = w.n;
    if (n.length < 4 || !/en$/.test(n)) return false;
    if (NOTINF.indexOf(n) >= 0) return false;
    if (/^(ge|be|emp|ent|er|ver|zer|miss|unter|über|hinter|wider|voll)/.test(n)) return false;
    if (isPart(n)) return false;
    return true;
  }
  /* 2격 꾸밈: am Ende des Tages · am Anfang der Woche */
  var GEN = ['des','eines','dieses','meines','deines','seines','ihres','unseres','eures','der','einer','dieser','meiner','deiner','seiner','ihrer','unserer','eurer'];
  function isCap(w){ var c = w.core.charAt(0); return c !== c.toLowerCase(); }
  function genEnd(s, k){
    var last = s[k-1];
    if (!last || last.comma || !isCap(last) || !s[k] || GEN.indexOf(s[k].n) < 0) return k;
    for (var j = k + 1; j < s.length && j <= k + 4; j++){
      if (isCap(s[j])) return j + 1;
      if (s[j].comma) return k;
    }
    return k;
  }
  var QUANT = ['viele','alle','manche','einige','beide','wenige','mehrere','kein','keine','keiner','jeder','jede','jedes','diese','dieser','dieses','solche'];
  function advSeit(nx){
    return !!(nx && nx.core && nx.core === nx.n && PRON.indexOf(nx.n) < 0 && DET.indexOf(nx.n) < 0 && QUANT.indexOf(nx.n) < 0);
  }
  /* 쉼표 · 문장 끝 전까지 정동사가 있는지 */
  function finAhead(s, from){
    for (var q = from; q < s.length; q++){
      var w = s[q];
      if (FINITE.indexOf(w.n) >= 0 || HAB.indexOf(w.n) >= 0 || SEI.indexOf(w.n) >= 0 || MODAL.indexOf(w.n) >= 0 || (w.core === w.n && /^[a-zäöüß]{3,}t$/.test(w.n) && DET.indexOf(w.n) < 0)) return true;
      if (w.comma || w.end) return false;
    }
    return false;
  }
  /* 동사 두 번째 자리 */
  function v2(s){
    var errs = [];
    var k = frontAt(s, 0);
    if (k) k = genEnd(s, k);
    if (k && s[k]){
      var nx = s[k].n;
      if (s[k-1].comma ? frontAt(s, k) : (PRON.indexOf(nx) >= 0 || DET.indexOf(nx) >= 0 || frontAt(s, k))) errs.push({ s: stext(s), msg: '「' + s.slice(0, k).map(function(w){ return w.core; }).join(' ') + '」 다음에는 바로 동사를 씁니다.' });
    }
    var MID = ['deshalb','deswegen','trotzdem','dann','danach','außerdem','also','später','zuerst'];
    for (var m = 1; m < s.length - 1; m++){
      var pv = s[m-1];
      if (MID.indexOf(s[m].n) >= 0 && (pv.comma || pv.n === 'und' || pv.n === 'aber') && !s[m].comma){
        var n3 = s[m+1].n;
        if (PRON.indexOf(n3) >= 0 || (DET.indexOf(n3) >= 0 && finAhead(s, m + 2))) errs.push({ s: stext(s), msg: '「' + s[m].core + '」 다음에는 바로 동사를 씁니다.' });
      }
    }
    var c0 = s[0] ? s[0].n : '';
    if (c0 === 'seitdem' && advSeit(s[1])) c0 = '';
    var sub = (CONJ.indexOf(c0) >= 0 && !(s[1] && (FINITE.indexOf(s[1].n) >= 0 || ['weiß','weißt','wusste','wussten','lebe','lebt','lebte','lebten'].indexOf(s[1].n) >= 0))) || ((c0 === 'als' || c0 === 'während') && s[1] && PRON.indexOf(s[1].n) >= 0);
    if (sub){
      for (var i = 0; i < s.length - 1; i++){
        if (s[i].comma){
          var n2 = s[i+1].n, fin = finAhead(s, i + 2);
          if (PRON.indexOf(n2) >= 0 || (DET.indexOf(n2) >= 0 && fin)) errs.push({ s: stext(s), msg: s[0].core + ' … 부분 다음 쉼표 뒤에는 동사를 먼저 씁니다.' });
          break;
        }
      }
    }
    return errs;
  }
  /* 접속사 · 의문사 뒤 동사 맨 끝 */
  function vEnd(s){
    var errs = [], isQ = s.length && s[s.length-1].q;
    for (var j = 0; j < s.length; j++){
      var w = s[j].n, prev = s[j-1], nx = s[j+1];
      /* 부사로 쓴 seitdem (Seitdem arbeite ich …)은 접속사가 아님 */
      if (w === 'seitdem' && advSeit(nx)) continue;
      var c = CONJ.indexOf(w) >= 0 ||
        ((w === 'als' || w === 'während') && nx && PRON.indexOf(nx.n) >= 0) ||
        (w === 'damit' && prev && prev.comma) ||
        (WW.indexOf(w) >= 0 && prev && prev.comma && !isQ);
      if (!c) continue;
      var cl = [];
      for (var k = j + 1; k < s.length; k++){
        if (CUT.indexOf(s[k].n) >= 0 || (s[k].n === 'als' && k > j + 1)) break;
        cl.push(s[k]);
        if (s[k].comma || s[k].end) break;
      }
      if (cl.length < 2) continue;
      for (var f = 0; f < cl.length; f++){
        if (FINITE.indexOf(cl[f].n) >= 0 && cl[f].core.charAt(0) === cl[f].core.charAt(0).toLowerCase()){
          if (f < cl.length - 1) errs.push({ s: stext(s), msg: s[j].core + ' 부분의 동사(' + cl[f].core + ')는 맨 끝에 씁니다.' });
          break;
        }
      }
    }
    return errs;
  }
  /* 완료형 · 조동사 뒤 형태 */
  function forms(s){
    var errs = [], last = null;
    clauses(s).forEach(function(c){
      var cl = c.ws;
      var ns = cl.map(function(w){ return w.n; });
      var h = ns.some(function(x){ return HAB.indexOf(x) >= 0; }), se = ns.some(function(x){ return SEI.indexOf(x) >= 0; });
      var pass = ns.some(function(x){ return PASS.indexOf(x) >= 0; });
      var mod = ns.some(function(x){ return MODAL.indexOf(x) >= 0; });
      var t = h && se ? 'mix' : h ? 'h' : se ? 's' : null;
      var eff = t || (c.coord && !hasFinite(ns) ? last : null);
      if (t) last = t;
      if (!pass && (eff === 'h' || eff === 's')){
        cl.forEach(function(w){
          if (eff === 'h' && SEIN_ONLY.indexOf(w.n) >= 0) errs.push({ s: stext(s), msg: w.core + ': haben이 아니라 sein과 씁니다.' });
          if (eff === 's' && HABEN_ONLY.indexOf(w.n) >= 0) errs.push({ s: stext(s), msg: w.core + ': sein이 아니라 haben과 씁니다.' });
        });
      }
      var lastW = cl[cl.length-1], prevW = cl[cl.length-2];
      /* 쉼표로 이어진 형용사(einer stillen, romantischen Stadt)는 동사가 아님 */
      var li = s.indexOf(lastW), nxA = s[li+1], nxB = s[li+2];
      var adjSeries = lastW && lastW.comma && ((prevW && DET.indexOf(prevW.n) >= 0) || (nxA && nxA.core === nxA.n && /(e|en|er|es|em)$/.test(nxA.n) && nxB && isCap(nxB)));
      if (h && !mod && !pass && !adjSeries){
        var zu = prevW && prevW.n === 'zu';
        if (lastW && HAB.indexOf(lastW.n) < 0 && !zu && isInf(lastW) && !isInf(prevW)) errs.push({ s: stext(s), msg: 'haben과 함께 쓰면 ' + lastW.core + ' 대신 과거분사를 씁니다.' });
        if (lastW && HAB.indexOf(lastW.n) >= 0 && isInf(prevW) && !(cl[cl.length-3] && cl[cl.length-3].n === 'zu')) errs.push({ s: stext(s), msg: 'haben과 함께 쓰면 ' + prevW.core + ' 대신 과거분사를 씁니다.' });
      }
      var passLater = s.slice(li + 1).some(function(w){ return PASS.indexOf(w.n) >= 0; });
      if (mod && !pass && !passLater && lastW && isPart(lastW.n) && !(prevW && isPart(prevW.n))){
        var m = cl.filter(function(w){ return MODAL.indexOf(w.n) >= 0; })[0];
        if (!h && !se) errs.push({ s: stext(s), msg: '조동사(' + m.core + ')와 함께 쓰면 ' + lastW.core + ' 대신 원형을 씁니다.' });
      }
    });
    return errs;
  }
  /* 명사 대문자 */
  function nounCase(t, nouns){
    var seen = {}, out = [], ws = tok(t);
    ws.forEach(function(w, i){
      var c = w.core, nx = ws[i+1];
      if (!c || c !== c.toLowerCase() || nouns.indexOf(w.n) < 0 || seen[w.n]) return;
      /* 꾸밈말로 쓴 형용사(die wichtigste Frage · herzliche Grüße)는 제외 */
      if (nx && !w.comma && !w.end && nx.core && nx.core.charAt(0) !== nx.core.charAt(0).toLowerCase()) return;
      seen[w.n] = 1; out.push(c);
    });
    return out;
  }
  function run(a, b){
    var best = 0, prev = new Array(b.length + 1).fill(0);
    for (var i = 1; i <= a.length; i++){
      var cur = new Array(b.length + 1).fill(0);
      for (var j = 1; j <= b.length; j++){ if (a[i-1] === b[j-1]){ cur[j] = prev[j-1] + 1; if (cur[j] > best) best = cur[j]; } }
      prev = cur;
    }
    return best;
  }
  function lcs(a, b){
    var prev = new Array(b.length + 1).fill(0);
    for (var i = 1; i <= a.length; i++){
      var cur = new Array(b.length + 1).fill(0);
      for (var j = 1; j <= b.length; j++) cur[j] = a[i-1] === b[j-1] ? prev[j-1] + 1 : Math.max(prev[j], cur[j-1]);
      prev = cur;
    }
    return prev[b.length];
  }
  function copyFlags(t, src, minRun){
    var mr = minRun || 6;
    var srcW = src.map(function(x){ return { tag: x.tag, de: x.de, w: words(x.de) }; });
    var out = [];
    sents(t).forEach(function(s){
      var a = s.map(function(w){ return w.n; }).filter(Boolean);
      if (a.length < 4) return;
      var best = null;
      srcW.forEach(function(x){
        var r = run(a, x.w), l = lcs(a, x.w);
        if (r >= mr || (l >= mr && l / a.length >= 0.6)){ var sc = Math.max(r, l); if (!best || sc > best.sc) best = { tag: x.tag, de: x.de, sc: sc }; }
      });
      if (best) out.push({ s: stext(s), tag: best.tag, de: best.de });
    });
    return out;
  }
  function provided(t, starters){
    var segs = [];
    starters.forEach(function(st){ st.split(/…|\.\.\./).forEach(function(p){ var w = words(p); if (w.length >= 3) segs.push(w); }); });
    var ss = sents(t), n = 0;
    ss.forEach(function(s){
      var a = s.map(function(w){ return w.n; }).filter(Boolean);
      if (segs.some(function(g){ return run(a, g) >= 3; })) n++;
    });
    return { n: n, total: ss.length };
  }
  function perfCount(t){
    var n = 0;
    sents(t).forEach(function(s){ clauses(s).forEach(function(c){
      var ns = c.ws.map(function(w){ return w.n; });
      if (ns.some(function(x){ return HAB.indexOf(x) >= 0 || SEI.indexOf(x) >= 0; }) && ns.some(function(x){ return isPartLoose(x); })) n++;
    }); });
    return n;
  }
  /* 단어 이야기: 과거분사와 haben · sein */
  function keyParts(t, keys){
    var ss = sents(t);
    return keys.map(function(k){
      var found = false, auxOk = false;
      ss.forEach(function(s){
        var last = null;
        clauses(s).forEach(function(c){
          var ns = c.ws.map(function(w){ return w.n; });
          var h = ns.some(function(x){ return HAB.indexOf(x) >= 0; }), se = ns.some(function(x){ return SEI.indexOf(x) >= 0; });
          var t2 = h && se ? 'mix' : h ? 'h' : se ? 's' : null;
          var eff = t2 || (c.coord && !hasFinite(ns) ? last : null); if (t2) last = t2;
          if (ns.indexOf(k.part) >= 0){
            found = true;
            if (eff === 'mix' ? (k.aux === 'h' ? h : se) : eff === k.aux) auxOk = true;
          }
        });
      });
      return { k: k, found: found, ok: found && auxOk };
    });
  }
  function structure(t, nouns){
    var a = [], b = [], c = [];
    sents(t).forEach(function(s){ a = a.concat(v2(s)); b = b.concat(vEnd(s)); c = c.concat(forms(s)); });
    return { v2: a, vend: b, forms: c, nouns: nounCase(t, nouns) };
  }
  return { tok: tok, sents: sents, stext: stext, wc: wc, words: words, hasAny: hasAny, countAny: countAny, structure: structure,
    copyFlags: copyFlags, provided: provided, perfCount: perfCount, keyParts: keyParts, v2: v2, vEnd: vEnd, forms: forms, nounCase: nounCase };
})();

var SC = (function(){
  function norm(s){
    return (s || '').replace(/[„“”"»«]/g, '').replace(/[’‘]/g, "'").replace(/\s+/g, ' ').replace(/\s*,\s*/g, ', ').trim().replace(/\s*[.!?]+$/, '');
  }
  function canon(s){
    return norm(s).replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/Ä/g, 'Ae').replace(/Ö/g, 'Oe').replace(/Ü/g, 'Ue').replace(/ß/g, 'ss');
  }
  function lf(s){ return s.charAt(0).toLowerCase() + s.slice(1); }
  function noComma(s){ return s.replace(/,/g, '').replace(/\s+/g, ' '); }
  /* 뜻이 같은 다른 표기를 하나로 맞춘다. 정답과 학생 답에 똑같이 적용하므로 어느 쪽으로 써도 맞는다
     (umso/desto, gern/gerne, zuhause/zu Hause, 숫자/수사, viele/viele Menschen, Wer …, (der) …, Obwohl … (trotzdem) …, 두 문장/쉼표로 이은 문장) */
  var NUM = { zwei: 2, drei: 3, vier: 4, fuenf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9, zehn: 10, elf: 11, zwoelf: 12, dreizehn: 13, vierzehn: 14, fuenfzehn: 15, sechzehn: 16, siebzehn: 17,
    achtzehn: 18, neunzehn: 19, zwanzig: 20, dreissig: 30, vierzig: 40, fuenfzig: 50, sechzig: 60, siebzig: 70, achtzig: 80, neunzig: 90, hundert: 100, tausend: 1000 };
  function soft(s){
    s = s.replace(/\bumso\b/g, 'desto').replace(/\bgerne\b/g, 'gern').replace(/\bzuhause\b/g, 'zu Hause')
      .replace(/\b([Aa])uf Grund\b/g, '$1ufgrund').replace(/\b([Mm])it Hilfe\b/g, '$1ithilfe').replace(/\b([Aa])n Stelle\b/g, '$1nstelle')
      .replace(/\bin Frage\b/g, 'infrage').replace(/\bso dass\b/g, 'sodass').replace(/\bim Stande\b/g, 'imstande').replace(/\bausser Stande\b/g, 'ausserstande')
      .replace(/\bkennen zu lernen\b/g, 'kennenzulernen').replace(/\bkennen (lernen|gelernt|lernte|lernt|lerne)\b/g, 'kennen$1').replace(/\bspazieren (gehen|gegangen)\b/g, 'spazieren$1')
      .replace(/selbststaendig/g, 'selbstaendig').replace(/\b([Vv])iele (?:Menschen|Leute)\b/g, '$1iele')
      .replace(/[.;:!] (Deshalb|Deswegen|Daher|Darum|Trotzdem|Dennoch|Dann|Danach|Ausserdem)\b/gi, function(m, w){ return ', ' + w.toLowerCase(); })
      .replace(/[A-Za-z]+/g, function(w){ var n = NUM[w.toLowerCase()]; return n ? String(n) : w; });
    if (/^wer /i.test(s)) s = s.replace(/, der (?=[a-z])/, ', ');
    if (/^(obwohl|obgleich|auch wenn|selbst wenn) /i.test(s)) s = s.replace(/ (?:trotzdem|dennoch)\b/, '');
    return s;
  }
  function same(a, b){ return lf(a) === lf(b) || lf(soft(a)) === lf(soft(b)); }
  function rw(input, item){
    var c = canon(input);
    if (!c) return { ok: false, empty: true, msg: '문장을 쓰십시오.' };
    var ans = item.ans.concat(item.alt || []).map(canon); /* alt: 화면에는 보이지 않는 다른 바른 답 */
    if (ans.some(function(a){ return same(a, c); })) return { ok: true, msg: '맞습니다.' };
    if (ans.some(function(a){ return same(noComma(a), noComma(c)); })) return { ok: false, msg: '쉼표 자리를 확인하십시오.' };
    if (ans.some(function(a){ return a.toLowerCase() === c.toLowerCase(); })) return { ok: false, msg: '대문자와 소문자를 확인하십시오. 명사는 대문자로 씁니다.' };
    if (item.cue && item.cue.trim().indexOf('…') !== 0){
      var cue = canon(item.cue.replace(/…/g, '')).replace(/,\s*$/, '').trim();
      if (cue && lf(c).indexOf(lf(cue)) !== 0) return { ok: false, msg: '시작 말을 그대로 쓰십시오: ' + item.cue.replace(/\s*…\s*$/, '') };
    }
    var st = ENG.structure(input, []);
    var fl = st.v2.concat(st.vend, st.forms);
    if (fl.length) return { ok: false, msg: fl[0].msg };
    var it = c.toLowerCase().split(' '), best = null;
    ans.forEach(function(a){
      var at = a.toLowerCase().split(' '), i = 0;
      while (i < at.length && i < it.length && at[i] === it[i]) i++;
      if (!best || i > best.i) best = { i: i, n: at.length };
    });
    if (best.i >= it.length) return { ok: false, msg: '문장이 아직 끝나지 않았습니다.' };
    var w = (norm(input).split(' ')[best.i] || '').replace(/[,.!?]/g, '');
    return { ok: false, msg: '「' + w + '」 부분부터 다시 확인하십시오.' };
  }
  /* 빈칸: 대소문자는 보지 않는다. ä·ö·ü·ß 는 ae·oe·ue·ss 로 써도 맞고, 앞의 - 와 끝의 문장부호는 보지 않는다 */
  function gkey(s){ return canon(String(s || '').trim().replace(/^-\s*/, '').replace(/[,;:]+$/, '')).toLowerCase(); }
  function gap(v, g){
    var n = gkey(v);
    return !!n && g.a.some(function(a){ return gkey(a) === n; });
  }
  return { rw: rw, gap: gap, canon: canon, soft: soft, same: same };
})();

var SODA_W = (function(){
  'use strict';
  var C = { navy: '#2E3A55', text: '#3B4863', sub: '#4A5570', gray: '#626C80', muted: '#6C768A', line: '#D9D3C3', line2: '#E4DFD3',
    beige: '#F5F2E9', beige2: '#EEEAE0', paper: '#FBF8F1', quote: '#F7F3E8', ok: '#2F7D5B', okBg: '#E6F2EA', bad: '#A8482F', badBg: '#F7E4DE', brown: '#85571F', brownBg: '#F7EDD9' };
  var DE = { fontFamily: 'var(--serif)' };
  function h(){ return React.createElement.apply(React, arguments); }
  function S(a, b){ var o = {}, k; for (k in a) o[k] = a[k]; if (b) for (k in b) o[k] = b[k]; return o; }
  function badge(){ return null; } /* 문제 앞 레벨 표시는 쓰지 않는다 */
  var CARD = { background: '#fff', borderRadius: 14, padding: '24px', border: '1px solid var(--border)' };
  var CAP = { fontSize: 12, fontWeight: 600, color: C.gray, marginBottom: 8, letterSpacing: '0.02em' };
  var INSTR = { fontSize: 14, color: C.sub, padding: '12px 16px', background: C.beige, borderRadius: 10, borderLeft: '3px solid #C9C2B0', lineHeight: 1.65 };
  var BTN = { background: C.navy, color: '#fff', border: '1px solid ' + C.navy, padding: '7px 14px', borderRadius: 8, fontSize: 13, cursor: 'pointer', fontWeight: 600 };
  var BTN2 = { background: '#fff', color: C.sub, border: '1px solid ' + C.line, padding: '7px 14px', borderRadius: 8, fontSize: 13, cursor: 'pointer' };
  function btnOff(s){ return S(s, { opacity: 0.45, cursor: 'default' }); }

  /* ── 글 확인 도우미 ── */
  function matchW(x, p){
    var a = p.charAt(0) === '*', b = p.slice(-1) === '*', core = p.replace(/^\*|\*$/g, '');
    if (a && b) return x.indexOf(core) >= 0;
    if (b) return x.indexOf(core) === 0;
    if (a) return x.slice(-core.length) === core;
    return x === core;
  }
  function countPat(t, list){
    var ws = ENG.words(t), joined = ' ' + ws.join(' ') + ' ', n = 0;
    list.forEach(function(p){
      p = p.toLowerCase();
      if (p.indexOf(' ') >= 0){
        var i = 0, k;
        while ((k = joined.indexOf(' ' + p + ' ', i)) >= 0){ n++; i = k + p.length + 1; }
      } else ws.forEach(function(x){ if (matchW(x, p)) n++; });
    });
    return n;
  }
  function lastIsQ(t){ var ss = ENG.sents(t); if (!ss.length) return false; var l = ss[ss.length - 1]; return !!l[l.length - 1].q; }
  function frontCount(t, list){
    var n = 0;
    ENG.sents(t).forEach(function(s){
      var joined = s.slice(0, 3).map(function(w){ return w.n; });
      if (list.some(function(p){ var ps = p.split(' '); return ps.every(function(x, i){ return joined[i] === x; }); })) n++;
    });
    return n;
  }
  function lenLabel(t, n){
    if (t.unit === 's') return t.min + '–' + t.max + '문장 (현재 ' + n + '문장)';
    if (t.max) return t.min + '–' + t.max + '단어 (현재 ' + n + '단어)';
    return t.min + '단어 이상 (현재 ' + n + '단어)';
  }
  function evalTask(t, txt){
    var w = ENG.wc(txt), sN = ENG.sents(txt).length, n = t.unit === 's' ? sN : w;
    var inRange = n >= t.min && (!t.max || n <= t.max);
    var items = [{ l: lenLabel(t, n), ok: inRange }], keys = null;
    (t.checks || []).forEach(function(c){
      var ok = false, cnt = null;
      if (c.any) ok = ENG.hasAny(txt, c.any);
      else if (c.all) ok = c.all.every(function(g){ return ENG.hasAny(txt, g); });
      else if (c.cnt){ cnt = countPat(txt, c.cnt); ok = cnt >= (c.min || 1); }
      else if (c.perf){ cnt = ENG.perfCount(txt); ok = cnt >= c.perf; }
      else if (c.none) ok = !ENG.hasAny(txt, c.none);
      else if (c.lastq) ok = lastIsQ(txt);
      else if (c.front){ cnt = frontCount(txt, c.front); ok = cnt >= (c.min || 1); }
      else if (c.keys){ keys = ENG.keyParts(txt, c.keys); cnt = keys.filter(function(x){ return x.ok; }).length; ok = cnt === c.keys.length; }
      else if (c.prov){ var pv = ENG.provided(txt, t.starters || []); cnt = pv.n + ' / ' + pv.total; ok = pv.total > 0 && pv.n / pv.total < 0.5; }
      items.push({ l: c.l.replace('{n}', cnt === null ? '' : cnt), ok: ok, keys: c.keys ? keys : null });
    });
    var flags = [];
    if (t.copySrc && t.copySrc.length){
      flags = ENG.copyFlags(txt, t.copySrc, t.copyRun || 6);
      items.push({ l: t.copyL || '본문 문장을 그대로 옮긴 문장 없음', ok: !flags.length });
    }
    return { items: items, flags: flags, keys: keys, n: n, w: w, sN: sN, empty: w === 0, inRange: inRange };
  }

  /* ── 작문 ── */
  function tkey(t){ return t.key || t.n; }
  function legacyList(sec, answers){
    var out = [], cur = {};
    (sec.tasks || []).forEach(function(t){ if ((t.key || t.n) !== undefined) cur[tkey(t)] = 1; });
    (sec.legacy || []).forEach(function(x){
      var from = x.from || sec.legacyId;
      if (from === sec.id && cur[x.n]) return;
      var v = ((answers || {})[from] || {})[x.n];
      if (v && String(v).trim()) out.push({ n: x.n, title: x.title, text: String(v) });
    });
    return out;
  }
  function kurzSlots(ks){
    var out = [];
    ((ks && ks.ex) || []).forEach(function(ex){
      if (ex.kind === 'gap') ex.parts.forEach(function(x){ if (typeof x !== 'string') out.push(x.s); });
      else ex.items.forEach(function(it){ out.push(it.s); });
    });
    return out;
  }
  function filled(v){ return v !== undefined && v !== null && String(v).trim() !== ''; }
  function writingTotal(sec){ return (sec.tasks || []).length + (sec.kurz ? kurzSlots(sec.kurz).length : 0); }
  function fixCounts(counts, answers){
    var D = window.EXERCISE_DATA;
    ((D && D.sections) || []).forEach(function(sec){
      if (sec.type !== 'writing' || !sec.w6) return;
      var a = (answers || {})[sec.id] || {}, n = 0;
      sec.tasks.forEach(function(t){ if (filled(a[tkey(t)])) n++; });
      if (sec.kurz){ var k = (answers || {})[sec.kurz.id] || {}; kurzSlots(sec.kurz).forEach(function(s){ if (filled(k[s])) n++; }); }
      counts[sec.id] = n;
    });
    return counts;
  }
  function logSecs(data){
    var out = [];
    ((data && data.sections) || []).forEach(function(s){
      if (s.type === 'writing' && s.kurz) out.push({ id: s.kurz.id, title: s.title + ' · Kurzübungen', titleKo: '단편 문제', type: 'kurz' });
      out.push(s);
    });
    return out;
  }
  function logVals(log, id){
    var v = Object.values((log || {})[id] || {}), D = window.EXERCISE_DATA;
    var s = ((D && D.sections) || []).filter(function(x){ return x.id === id; })[0];
    if (s && s.kurz) v = v.concat(Object.values((log || {})[s.kurz.id] || {}));
    return v;
  }
  function liStyle(state){
    return { position: 'relative', paddingLeft: 24, margin: '0 0 6px', fontSize: 13.5, lineHeight: 1.6, color: state === 'wait' ? C.muted : C.text, textAlign: 'left' };
  }
  function mark(state){
    var t = state === 'ok' ? '✓' : state === 'no' ? '✗' : '·';
    var col = state === 'ok' ? C.ok : state === 'no' ? C.bad : C.muted;
    return h('span', { role: 'img', 'aria-label': state === 'ok' ? '완료' : state === 'no' ? '확인 필요' : '아직', style: { position: 'absolute', left: 4, top: 0, fontWeight: 700, color: col } }, t);
  }
  function checkLi(key, label, state, extra){
    return h('li', { key: key, style: liStyle(state) }, mark(state), label, extra || null);
  }
  function fxRow(i, s, why){
    return h('div', { key: i, style: { margin: '4px 0 0', padding: '6px 10px', background: C.paper, borderRadius: 8, border: '1px solid ' + C.beige2 } },
      h('div', { style: S(DE, { fontSize: 13.5, color: C.text }) }, s), h('div', { style: { fontSize: 12.5, color: C.bad, marginTop: 2 } }, why));
  }
  function structBox(st, empty){
    function rows(arr){
      var seen = {}, u = [];
      arr.forEach(function(x){ var k = x.s + '|' + x.msg; if (!seen[k]){ seen[k] = 1; u.push(x); } });
      var out = u.slice(0, 3).map(function(x, i){ return fxRow(i, x.s, x.msg); });
      if (u.length > 3) out.push(h('div', { key: 'm', style: { fontSize: 12, color: C.muted, marginTop: 4 } }, '외 ' + (u.length - 3) + '곳'));
      return out;
    }
    var R = [
      ['v2', '동사 두 번째 자리 (시간 표현 · deshalb · Weil … 부분 다음)', st ? st.v2 : []],
      ['ve', '접속사 · 의문사 뒤 동사 맨 끝 (weil · dass · wann …)', st ? st.vend : []],
      ['fo', '완료형 · 조동사 뒤 형태 (bin gegangen · habe gespielt · kann kommen)', st ? st.forms : []]
    ];
    var lis = R.map(function(r){
      var state = empty ? 'wait' : (r[2].length ? 'no' : 'ok');
      return checkLi(r[0], r[1], state, !empty && r[2].length ? h('div', null, rows(r[2])) : null);
    });
    var nn = st ? st.nouns : [];
    lis.push(checkLi('nc', '명사 대문자', empty ? 'wait' : (nn.length ? 'no' : 'ok'), !empty && nn.length ? h('div', null, fxRow(0, nn.map(function(x){ return x + ' → ' + x.charAt(0).toUpperCase() + x.slice(1); }).join(', '), '명사는 대문자로 시작합니다.')) : null));
    return h('div', { style: { marginTop: 14, paddingTop: 12, borderTop: '1px dashed ' + C.line } },
      h('div', { style: CAP }, '문장 구조 자동 확인'),
      h('ul', { style: { listStyle: 'none', margin: 0, padding: 0 } }, lis),
      h('p', { style: { fontSize: 12, color: C.muted, margin: '8px 0 0', lineHeight: 1.6 } }, '자주 틀리는 형태만 찾습니다.', h('br'), '관사 · 어미 · 철자는 첨삭에서 확인합니다.'));
  }
  function keyChips(keys, empty){
    return h('div', { style: { display: 'flex', flexWrap: 'wrap', gap: 6, margin: '6px 0 2px' } }, keys.map(function(x, i){
      var k = x.k, aux = k.aux === 's' ? 'sein' : 'haben', st = { fontSize: 12.5, padding: '3px 9px', borderRadius: 99, border: '1px solid ' + C.line2, background: C.paper, color: C.sub };
      if (empty) return h('span', { key: i, style: st }, '· ', h('span', { style: DE }, k.inf));
      if (x.ok) return h('span', { key: i, style: S(st, { background: C.okBg, borderColor: '#BFDCCB', color: C.ok }) }, '✓ ', h('span', { style: DE }, k.part), ' · ' + aux);
      if (x.found) return h('span', { key: i, style: S(st, { background: C.badBg, borderColor: '#E9C3B8', color: C.bad }) }, '✗ ', h('span', { style: DE }, k.part), ': ' + aux + '과 씁니다');
      return h('span', { key: i, style: S(st, { background: C.badBg, borderColor: '#E9C3B8', color: C.bad }) }, '✗ ', h('span', { style: DE }, k.inf), ' → 과거분사 없음');
    }));
  }
  function numDot(n, size){
    return h('span', { style: { flexShrink: 0, width: size || 20, height: size || 20, borderRadius: 99, background: C.navy, color: '#fff', fontSize: size ? 13 : 11, fontWeight: 700,
      display: 'inline-flex', alignItems: 'center', justifyContent: 'center', marginTop: 2 } }, n);
  }
  function planBox(plan){
    var CHIP = { display: 'inline-flex', flexDirection: 'column', gap: 1, padding: '5px 10px', borderRadius: 8, background: '#fff', border: '1px solid ' + C.line, maxWidth: '100%', boxSizing: 'border-box', textAlign: 'left' };
    return h('div', { key: 'pl', style: { background: C.beige, border: '1px solid ' + C.beige2, borderRadius: 10, padding: '12px 16px', margin: '0 0 12px' } },
      h('div', { style: CAP }, 'Schreibplan / 쓰기 계획'),
      h('p', { style: { fontSize: 13, color: C.sub, margin: '0 0 4px', lineHeight: 1.6 } }, '단계마다 질문에 답하듯 한두 문장씩 쓰십시오.', h('br'), '아이디어는 단어 묶음입니다. 하나를 골라 동사 형태와 어순을 바꿔 내 문장으로 만드십시오.'),
      plan.map(function(s, i){
        return h('div', { key: i, style: { display: 'flex', gap: 10, padding: '10px 0 8px', borderTop: '1px solid ' + C.beige2 } }, numDot(i + 1),
          h('div', { style: { minWidth: 0, flex: 1 } },
            h('div', { style: S(DE, { fontSize: 14.5, fontWeight: 600, color: C.navy }) }, s.name, h('span', { style: { fontWeight: 400, fontSize: 12.5, color: C.gray, marginLeft: 8 } }, s.size)),
            h('div', { style: { fontSize: 13.5, color: C.text, lineHeight: 1.6, margin: '2px 0 6px' } }, s.q),
            s.ideas && s.ideas.length ? h('div', { style: { fontSize: 12, color: C.muted, margin: '0 0 4px' } }, '아이디어') : null,
            s.ideas && s.ideas.length ? h('div', { style: { display: 'flex', flexWrap: 'wrap', gap: 6 } }, s.ideas.map(function(x, j){
              return h('span', { key: j, style: CHIP }, h('span', { lang: 'de', style: S(DE, { fontSize: 14, color: C.text, lineHeight: 1.45, overflowWrap: 'anywhere' }) }, x[0]),
                h('span', { style: { fontSize: 12, color: C.gray, lineHeight: 1.4 } }, x[1])); })) : null,
            s.start && s.start.length ? h('div', { style: { fontSize: 13, color: C.sub, marginTop: 8, lineHeight: 1.6 } }, '시작 말: ',
              s.start.map(function(x, j){ return h('span', { key: j, lang: 'de', style: S(DE, { fontWeight: 600, color: C.navy, marginRight: 12, overflowWrap: 'anywhere' }) }, x.replace(/ …/g, '\u00a0…')); })) : null));
      }));
  }
  function partHead(n, de, ko){
    return h('div', { style: { display: 'flex', gap: 10, alignItems: 'center', padding: '6px 2px 0' } }, numDot(n, 28),
      h('div', { style: { minWidth: 0 } }, h('div', { style: S(DE, { fontSize: 18, fontWeight: 600, color: C.navy }) }, de), h('div', { style: { fontSize: 13, color: C.gray } }, ko)));
  }
  function WTask(p){
    var t = p.task, sec = p.sec, txt = p.answer || '';
    var hs = React.useState(false), showHints = hs[0], setShowHints = hs[1];
    var r = evalTask(t, txt), empty = r.empty;
    var st = sec.struct !== false && !empty ? ENG.structure(txt, sec.nouns || []) : null;
    var P = S(DE, { fontSize: 15, lineHeight: 1.7, color: C.text, margin: '0 0 12px', textAlign: 'justify', hyphens: 'auto', whiteSpace: 'pre-line' });
    var kids = [];
    kids.push(h('div', { key: 'hd', style: { display: 'flex', gap: 10, alignItems: 'flex-start', marginBottom: 4 } }, badge(t.l),
      h('h3', { style: { margin: 0, fontSize: 17, color: C.navy, fontWeight: 600 } }, t.head || ('Aufgabe ' + t.n + ': ' + t.title))));
    kids.push(h('div', { key: 'mt', style: { fontSize: 13, color: C.gray, margin: '0 0 14px' } }, [t.ko, t.target, t.time ? '약 ' + t.time + '분' : ''].filter(Boolean).join(' · ')));
    kids.push(h('p', { key: 'pr', className: 'ue-just', style: P }, t.prompt));
    if (t.points && t.points.length) kids.push(h('ul', { key: 'pt', style: S(DE, { listStyle: 'none', fontSize: 15, lineHeight: 1.7, color: C.text, margin: '-4px 0 12px', padding: 0 }) },
      t.points.map(function(x, i){ return h('li', { key: i, style: { display: 'flex', gap: 8, marginBottom: 2 } }, h('span', { style: { color: C.muted } }, '→'), h('span', null, x)); })));
    if (t.quote) kids.push(h('div', { key: 'qt', style: { background: C.quote, borderLeft: '3px solid ' + C.line, borderRadius: 6, padding: '10px 14px', margin: '0 0 12px' } },
      h('div', { style: { fontSize: 12, fontWeight: 600, color: C.gray, marginBottom: 4 } }, t.quote.src || 'Online-Gästebuch'),
      h('p', { style: S(DE, { fontSize: 15, lineHeight: 1.7, color: C.text, margin: 0 }) }, '„' + t.quote.text + '“'),
      h('div', { style: S(DE, { fontSize: 13.5, color: C.gray, marginTop: 4, textAlign: 'right' }) }, t.quote.who)));
    if (t.prompt2) kids.push(h('p', { key: 'p2', style: P }, t.prompt2));
    if (t.keyLines) kids.push(h('div', { key: 'kl', style: { background: C.beige, border: '1px solid ' + C.beige2, borderRadius: 10, padding: '12px 16px', margin: '0 0 12px' } },
      h('div', { style: CAP }, 'Stichwörter / 단어'),
      t.keyLines.map(function(k, i){ return h('div', { key: i, style: S(DE, { fontSize: 14.5, lineHeight: 1.6, color: C.text, padding: '4px 0', borderTop: i ? '1px solid ' + C.beige2 : 'none', textAlign: 'left' }) },
        h('strong', { style: { color: C.navy } }, k[0]), h('span', { style: { color: C.muted } }, ' → '), k[1]); })));
    if (t.outline) kids.push(h('div', { key: 'ol', style: { background: C.beige, border: '1px solid ' + C.beige2, borderRadius: 10, padding: '12px 16px', margin: '0 0 12px' } },
      h('div', { style: CAP }, 'Gliederung / 아웃라인'),
      t.outline.map(function(o, i){ return h('div', { key: i, style: { display: 'flex', gap: 10, padding: '5px 0', borderTop: i ? '1px solid ' + C.beige2 : 'none' } },
        h('span', { style: { flexShrink: 0, width: 20, height: 20, borderRadius: 99, background: C.navy, color: '#fff', fontSize: 11, fontWeight: 700, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', marginTop: 2 } }, i + 1),
        h('div', { style: { minWidth: 0 } }, h('div', { style: S(DE, { fontSize: 14.5, fontWeight: 600, color: C.navy }) }, o[0], h('span', { style: { fontWeight: 400, fontSize: 12.5, color: C.gray, marginLeft: 8 } }, o[1])),
          h('div', { style: S(DE, { fontSize: 14, color: C.text, lineHeight: 1.6 }) }, o[2]))); })));
    if (t.plan) kids.push(planBox(t.plan));
    if (!t.plan && t.starters && t.starters.length) kids.push(h('div', { key: 'st', style: { margin: '0 0 12px' } }, h('div', { style: CAP }, 'Satzanfänge / 문장 첫머리 예시'),
      h('div', { style: { display: 'flex', flexWrap: 'wrap', gap: 6 } }, t.starters.map(function(s, i){ return h('span', { key: i, style: S(DE, { fontSize: 14, padding: '3px 10px', borderRadius: 8, background: '#F1EDE0', border: '1px solid ' + C.line, color: C.text }) }, s); }))));
    if ((t.hints && t.hints.length) || (t.nv && t.nv.length)){
      kids.push(h('button', { key: 'hb', type: 'button', onClick: function(){ setShowHints(!showHints); }, 'aria-expanded': showHints,
        style: { background: 'none', border: '1px solid ' + C.line, padding: '6px 14px', borderRadius: 8, fontSize: 13, cursor: 'pointer', color: C.sub, margin: '2px 0 12px', display: 'flex', alignItems: 'center', gap: 6 } },
        showHints ? '−' : '+', ' Nützliche Ausdrücke / 유용한 표현'));
      if (showHints) kids.push(h('div', { key: 'hl', style: { background: C.beige, borderRadius: 10, padding: '14px 18px', marginBottom: 14, border: '1px solid ' + C.beige2 } },
        [['Ausdrücke', t.hints], ['Nomen-Verb-Verbindungen', t.nv]].filter(function(g){ return g[1] && g[1].length; }).map(function(g, gi){
          return h('div', { key: gi, style: { marginTop: gi ? 12 : 0 } }, h('div', { style: CAP }, g[0]), g[1].map(function(x, i){
            return h('div', { key: i, style: { fontSize: 13.5, lineHeight: 1.6, color: C.text } }, h('span', { style: S(DE, { fontWeight: 600 }) }, '• ' + x[0]), h('span', { style: { color: C.gray } }, ' — ' + x[1])); })); })));
    }
    kids.push(h('textarea', { key: 'ta', value: txt, lang: 'de', spellCheck: false, 'aria-label': (t.head || 'Aufgabe ' + t.n) + ' 답안', rows: t.rows || 9,
      onChange: function(e){ p.onChange(sec.id, tkey(t), e.target.value); }, placeholder: 'Schreiben Sie hier …',
      style: { width: '100%', padding: '14px 16px', fontSize: 15, borderRadius: 12, border: '1.5px solid ' + C.line, outline: 'none', resize: 'vertical', fontFamily: 'var(--serif)',
        lineHeight: 1.7, color: C.navy, background: C.paper, boxSizing: 'border-box', minHeight: 180, transition: 'border-color 0.2s' },
      onFocus: function(e){ e.target.style.borderColor = C.navy; }, onBlur: function(e){ e.target.style.borderColor = C.line; } }));
    kids.push(h('div', { key: 'wc', style: { textAlign: 'right', fontSize: 12.5, color: r.inRange ? C.ok : C.muted, marginTop: 6, fontWeight: r.inRange ? 600 : 400 } },
      (t.unit === 's' ? r.sN + ' Sätze · ' + r.w + ' Wörter' : r.w + ' Wörter') + ' · Ziel: ' + t.goal));
    var lis = r.items.map(function(it, i){
      var state = empty ? 'wait' : (it.ok ? 'ok' : 'no');
      return checkLi(i, it.l, state, it.keys ? keyChips(it.keys, empty) : null);
    });
    var flagEls = empty ? [] : r.flags.map(function(f, i){
      return h('div', { key: i, style: { margin: '6px 0 0', padding: '8px 12px', background: C.badBg, borderRadius: 8, border: '1px solid #E9C3B8' } },
        h('div', { style: { fontSize: 12.5, fontWeight: 600, color: C.bad } }, f.tag + ' 문장과 거의 같은 문장입니다. 내 말로 바꾸어 쓰십시오.'),
        h('div', { style: S(DE, { fontSize: 13.5, color: C.text, marginTop: 2 }) }, f.s),
        h('div', { style: S(DE, { fontSize: 12.5, color: C.gray, marginTop: 2 }) }, f.tag + ': ' + f.de));
    });
    kids.push(h('div', { key: 'ck', style: { marginTop: 12, padding: '12px 16px', background: '#fff', border: '1px solid ' + C.line2, borderRadius: 10 } },
      h('div', { style: CAP }, '스스로 점검' + (empty ? ' · 글을 쓰면 바로 확인됩니다' : '')),
      h('ul', { style: { listStyle: 'none', margin: 0, padding: 0 } }, lis), flagEls,
      sec.struct !== false ? structBox(st, empty) : null));
    return h('div', { style: CARD, className: 'q-card' }, kids);
  }
  function LegacyBox(p){
    return h('div', { style: S(CARD, { background: C.paper }) },
      h('div', { style: { fontSize: 15, fontWeight: 600, color: C.navy, marginBottom: 4 } }, '이전 작문 과제에 쓴 글'),
      h('p', { style: { fontSize: 13.5, color: C.sub, margin: '0 0 12px', lineHeight: 1.6 } }, '작문 과제가 바뀌기 전에 쓴 글입니다.', h('br'), '여기서는 고칠 수 없고, 제출하면 새 과제 답안과 함께 전송됩니다.'),
      p.items.map(function(x, i){ return h('div', { key: i, style: { marginTop: i ? 12 : 0 } },
        h('div', { style: { fontSize: 13, fontWeight: 600, color: C.gray, marginBottom: 4 } }, 'Aufgabe ' + x.n + ': ' + x.title),
        h('div', { style: S(DE, { fontSize: 14.5, lineHeight: 1.7, color: C.text, whiteSpace: 'pre-wrap', background: '#fff', border: '1px solid ' + C.line2, borderRadius: 10, padding: '10px 14px' }) }, x.text)); }));
  }
  function WritingSection(p){
    var sec = p.section, secAns = p.secAns || {}, kids = [], A = p.answers || {};
    if (sec.instruction || sec.note) kids.push(h('div', { key: 'in', style: INSTR }, sec.instruction ? h('div', { style: S(DE, { color: C.text }) }, sec.instruction) : null,
      sec.note ? h('div', { style: { marginTop: sec.instruction ? 6 : 0, whiteSpace: 'pre-line' } }, sec.note) : null));
    if (sec.kurz){
      kids.push(h('div', { key: 'k0' }, partHead(1, 'Kurzübungen', '단편 문제 · 작문 전에 문장 구조를 연습합니다' + (sec.kurz.minutes ? ' (약 ' + sec.kurz.minutes + '분)' : ''))));
      kids.push(h(KurzSection, { key: 'k1', section: sec.kurz, secAns: A[sec.kurz.id] || {}, answers: A, onChange: p.onChange }));
      kids.push(h('div', { key: 'w0' }, partHead(2, 'Schreibaufgabe', '작문 · 위에서 연습한 구조를 한 번 이상 써 봅니다')));
    }
    var leg = legacyList(sec, A);
    if (leg.length) kids.push(h(LegacyBox, { key: 'lg', items: leg }));
    sec.tasks.forEach(function(t){ kids.push(h(WTask, { key: 'w' + tkey(t), task: t, sec: sec, answer: secAns[tkey(t)], onChange: p.onChange })); });
    return h('div', { style: { display: 'grid', gap: 24 } }, kids);
  }

  /* ── 단편 문제 ── */
  function parseSt(v){ try { return v ? JSON.parse(v) || {} : {}; } catch (e) { return {}; } }
  /* 확인 기록 한 번 더하기. 처음 답을 남기기 전의 옛 기록에는 v1 이 없다 */
  function tally(sv, ok, v1, o1){
    var old = sv.c || (sv.t || 0) + (sv.ok ? 1 : 0), o = { t: (sv.t || 0) + (ok ? 0 : 1), s: sv.s || 0, ok: ok ? 1 : 0, c: old + 1 };
    if (!old){ o.v1 = v1; o.o1 = o1; } else if (sv.v1 !== undefined){ o.v1 = sv.v1; o.o1 = sv.o1; }
    return o;
  }
  function shownSt(sv, ok){ var o = {}, k; for (k in sv) o[k] = sv[k]; o.t = sv.t || 0; o.s = 1; o.ok = ok; return o; }
  function fbLine(fb){
    if (!fb) return null;
    return h('div', { role: 'status', style: { marginTop: 8, fontSize: 13.5, lineHeight: 1.55, color: fb.ok ? C.ok : C.bad, fontWeight: 600 } }, (fb.empty ? '' : fb.ok ? '✓ ' : '✗ ') + fb.msg);
  }
  function KItem(p){
    var it = p.it, sid = p.sec.id, v = p.secAns[it.s] || '', sv = parseSt(p.st[it.s]);
    var fs = React.useState(null), fb = fs[0], setFb = fs[1];
    var ss = React.useState(!!sv.s), shown = ss[0], setShown = ss[1];
    function save(o){ p.onChange(sid + '_st', it.s, JSON.stringify(o)); }
    function check(){
      var r = SC.rw(v, it);
      if (r.empty){ setFb({ ok: false, empty: true, msg: r.msg }); return; }
      setFb({ ok: r.ok, msg: r.msg });
      save(tally(sv, r.ok, v.trim(), r.ok ? 1 : 0));
    }
    var canShow = (sv.t || 0) >= 2 || shown;
    var cueLab = it.cue && it.cue.trim().indexOf('…') === 0 ? '문장 모양: ' : '시작 말: ';
    return h('div', { style: { padding: '14px 0', borderTop: p.i ? '1px solid ' + C.beige2 : 'none' } },
      h('div', { style: { display: 'flex', gap: 10, alignItems: 'flex-start' } },
        h('strong', { style: { fontSize: 14, color: C.navy, minWidth: 18, paddingTop: 7 } }, (p.i + 1) + '.'),
        h('div', { style: { flex: 1, minWidth: 0 } },
          h('div', { style: S(DE, { fontSize: 15, lineHeight: 1.65, color: C.text, background: C.beige, borderRadius: 8, padding: '7px 12px' }) }, it.src),
          h('div', { style: { fontSize: 13.5, color: C.sub, margin: '8px 0 6px', lineHeight: 1.55 } }, it.ins ? it.ins + ' ' : '', it.cue ? h('span', null, cueLab, h('span', { style: S(DE, { fontWeight: 600, color: C.navy }) }, it.cue)) : null),
          h('textarea', { value: v, lang: 'de', spellCheck: false, autoComplete: 'off', rows: it.ans[0].length > 64 ? 3 : 2, 'aria-label': p.ex.t + ' ' + (p.i + 1) + '번 답',
            onChange: function(e){ setFb(null); p.onChange(sid, it.s, e.target.value.replace(/\s*\n\s*/g, ' ')); },
            onKeyDown: function(e){ if (e.key === 'Enter'){ e.preventDefault(); check(); } },
            placeholder: 'Schreiben Sie den Satz hier …',
            style: { width: '100%', boxSizing: 'border-box', padding: '9px 14px', fontSize: 16, lineHeight: 1.5, borderRadius: 10, outline: 'none', color: C.navy, fontFamily: 'var(--serif)', background: C.paper, resize: 'vertical', display: 'block',
              border: '1.5px solid ' + (fb && !fb.empty ? (fb.ok ? C.ok : C.bad) : C.line) } }),
          h('div', { style: { display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 8 } },
            h('button', { type: 'button', onClick: check, style: BTN }, '확인하기'),
            h('button', { type: 'button', disabled: !canShow, title: canShow ? '' : '두 번 틀린 뒤에 볼 수 있습니다', onClick: function(){ if (!canShow) return; setShown(true); if (!sv.s) save(shownSt(sv, sv.ok || 0)); },
              style: canShow ? BTN2 : btnOff(BTN2) }, '정답 보기')),
          fbLine(fb),
          shown ? h('div', { style: { marginTop: 8, padding: '8px 12px', background: C.okBg, borderRadius: 8, fontSize: 14, color: C.text, lineHeight: 1.6 } },
            h('div', { style: { fontSize: 12, fontWeight: 600, color: C.ok } }, '정답'), h('div', { style: DE }, it.ans[0]),
            it.ans.length > 1 ? h('div', { style: { fontSize: 12, fontWeight: 600, color: C.ok, marginTop: 4 } }, '다른 정답') : null,
            it.ans.slice(1).map(function(a, i){ return h('div', { key: i, style: DE }, a); })) : null)));
  }
  function KGap(p){
    var ex = p.ex, sid = p.sec.id, gaps = ex.parts.filter(function(x){ return typeof x !== 'string'; }), key = gaps[0].s, sv = parseSt(p.st[key]);
    var fs = React.useState(null), fb = fs[0], setFb = fs[1];
    var ms = React.useState({}), marks = ms[0], setMarks = ms[1];
    var bs = React.useState(false), bank = bs[0], setBank = bs[1];
    function save(o){ p.onChange(sid + '_st', key, JSON.stringify(o)); }
    function val(g){ return p.secAns[g.s] || ''; }
    function check(){
      var bad = 0, blank = 0, m = {};
      gaps.forEach(function(g){ var v = val(g).trim(); if (!v){ blank++; return; } var ok = SC.gap(v, g); m[g.s] = ok ? 'ok' : 'no'; if (!ok) bad++; });
      setMarks(m);
      if (blank){ setFb({ ok: false, empty: true, msg: '빈칸 ' + blank + '곳을 채우십시오.' }); return; }
      setFb(bad ? { ok: false, msg: bad + '곳을 다시 확인하십시오.' } : { ok: true, msg: '모두 맞았습니다.' });
      save(tally(sv, !bad, gaps.map(function(g){ return val(g).trim(); }), gaps.map(function(g){ return SC.gap(val(g), g) ? 1 : 0; })));
    }
    function reset(){ gaps.forEach(function(g){ if (val(g)) p.onChange(sid, g.s, ''); }); setMarks({}); setFb(null); }
    var canShow = (sv.t || 0) >= 2 || !!sv.s;
    function show(){ if (!canShow) return; var m = {}; gaps.forEach(function(g){ m[g.s] = 'ok'; if (val(g) !== g.a[0]) p.onChange(sid, g.s, g.a[0]); }); setMarks(m); setFb({ ok: true, msg: '정답을 넣었습니다.' }); if (!sv.s) save(shownSt(sv, 0)); }
    function gin(g, idx){
      var mk = marks[g.s], w = g.w || (ex.end ? 2.6 : 3.8);
      return h('input', { key: 'g' + idx, type: 'text', value: val(g), lang: 'de', spellCheck: false, autoComplete: 'off', 'aria-label': '빈칸 ' + (idx + 1),
        onChange: function(e){ var m2 = S(marks); delete m2[g.s]; setMarks(m2); setFb(null); p.onChange(sid, g.s, e.target.value); },
        style: { width: w + 'em', margin: '0 3px', padding: '2px 6px', fontSize: 15, fontFamily: 'var(--serif)', color: C.navy, textAlign: 'center', borderRadius: 6, outline: 'none',
          background: mk === 'ok' ? C.okBg : mk === 'no' ? C.badBg : C.paper, border: '1.5px solid ' + (mk === 'ok' ? C.ok : mk === 'no' ? C.bad : C.line), verticalAlign: 'baseline' } });
    }
    var out = [], gi = 0;
    for (var i = 0; i < ex.parts.length; i++){
      var x = ex.parts[i], nx = ex.parts[i + 1];
      if (typeof x !== 'string'){ out.push(gin(x, gi++)); continue; }
      if (ex.end && nx && typeof nx !== 'string'){
        var m = x.match(/^([\s\S]*?)(\S+)$/);
        if (m){ out.push(m[1]); out.push(h('span', { key: 'n' + i, style: { whiteSpace: 'nowrap' } }, m[2], gin(nx, gi++))); i++; continue; }
      }
      out.push(x);
    }
    return h('div', { style: { paddingTop: 6 } },
      h('div', { style: S(DE, { fontSize: 15.5, lineHeight: 2.3, color: C.text, textAlign: 'left' }) }, out),
      ex.bank && bank ? h('div', { style: { display: 'flex', flexWrap: 'wrap', gap: 6, margin: '8px 0 0' } }, ex.bank.map(function(b, i){ return h('span', { key: i, style: S(DE, { fontSize: 14, padding: '3px 10px', borderRadius: 8, background: '#F1EDE0', border: '1px solid ' + C.line, color: C.text }) }, b); })) : null,
      h('div', { style: { display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 10 } },
        h('button', { type: 'button', onClick: check, style: BTN }, '확인하기'),
        ex.bank ? h('button', { type: 'button', onClick: function(){ setBank(!bank); }, 'aria-expanded': bank, style: BTN2 }, bank ? '보기 단어 닫기' : '보기 단어 보기') : null,
        h('button', { type: 'button', onClick: reset, style: BTN2 }, '처음부터'),
        h('button', { type: 'button', disabled: !canShow, title: canShow ? '' : '두 번 틀린 뒤에 볼 수 있습니다', onClick: show, style: canShow ? BTN2 : btnOff(BTN2) }, '정답 보기')),
      fbLine(fb));
  }
  function KEx(p){
    var ex = p.ex;
    return h('div', { style: CARD, className: 'q-card' },
      h('div', { style: { display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: '4px 10px', marginBottom: 6 } },
        h('span', { style: { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', minWidth: 24, height: 24, borderRadius: 6, background: C.navy, color: '#fff', fontSize: 13, fontWeight: 700 } }, ex.tag),
        h('h3', { style: { margin: 0, fontSize: 16.5, color: C.navy, fontWeight: 600 } }, ex.t),
        h('span', { style: S(DE, { fontSize: 13.5, color: C.gray }) }, ex.de)),
      ex.aim ? h('div', { style: { fontSize: 13, color: C.gray, margin: '0 0 6px' } }, '연습: ' + ex.aim) : null,
      h('div', { style: { fontSize: 13.5, color: C.sub, fontWeight: 600, margin: '8px 0 2px' } }, ex.cap || (ex.kind === 'gap' ? (ex.end ? '빈칸에 어미를 쓰십시오.' : '빈칸에 알맞은 말을 쓰십시오.') : '시작 말에 이어 문장 전체를 쓰십시오.')),
      ex.kind === 'gap' ? h(KGap, p) : ex.items.map(function(it, i){ return h(KItem, { key: i, it: it, i: i, ex: ex, sec: p.sec, secAns: p.secAns, st: p.st, onChange: p.onChange }); }));
  }
  function KurzSection(p){
    var sec = p.section, secAns = p.secAns || {}, st = (p.answers || {})[sec.id + '_st'] || {};
    return h('div', { style: { display: 'grid', gap: 20 } },
      h('div', { style: INSTR }, h('div', { style: S(DE, { color: C.text }) }, sec.instruction), sec.note ? h('div', { style: { marginTop: 6, whiteSpace: 'pre-line' } }, sec.note) : null),
      sec.ex.map(function(ex, i){ return h(KEx, { key: i, ex: ex, sec: sec, secAns: secAns, st: st, onChange: p.onChange }); }));
  }
  function kurzTotal(sec){
    var n = 0;
    (sec.ex || []).forEach(function(ex){ n += ex.kind === 'gap' ? ex.parts.filter(function(x){ return typeof x !== 'string'; }).length : ex.items.length; });
    return n;
  }

  /* ── 답안 파일 ── */
  function exportWriting(sec, secAns, answers, log, lines, sub, stamp){
    log = log || {};
    if (sec.kurz){
      lines.push('  [1단계] 단편 문제 (Kurzübungen)');
      lines.push('');
      exportKurz(sec.kurz, (answers || {})[sec.kurz.id] || {}, answers, log, lines, sub, stamp);
      lines.push('  [2단계] 작문 (Schreibaufgabe)');
      lines.push('');
    }
    sec.tasks.forEach(function(t){
      var txt = secAns[tkey(t)] || '', s = stamp ? stamp((log[sec.id] || {})[tkey(t)]) : '';
      var info = t.unit === 's' ? ENG.sents(txt).length + ' Sätze · ' + ENG.wc(txt) + ' Wörter' : ENG.wc(txt) + ' Wörter';
      lines.push('  ' + (t.head || 'Aufgabe ' + t.n + ': ' + t.title) + (txt.trim() ? '  (' + info + ')' : '') + (s ? '   (작성 ' + s + ')' : ''));
      lines.push('  ' + sub);
      (txt || '(keine Antwort)').split('\n').forEach(function(l){ lines.push('  ' + l); });
      lines.push('');
    });
    legacyList(sec, answers).forEach(function(x){
      lines.push('  (이전 과제) Aufgabe ' + x.n + ': ' + x.title);
      lines.push('  ' + sub);
      x.text.split('\n').forEach(function(l){ lines.push('  ' + l); });
      lines.push('');
    });
  }
  /* 처음 확인한 답 · 확인 횟수 */
  function firstRw(sv, v){
    if (!sv.c) return v && !sv.t && !sv.ok && !sv.s ? ' · 확인하기를 누르지 않음' : ''; /* 횟수를 남기기 전의 옛 기록이면 아무 말도 붙이지 않는다 */
    return (typeof sv.v1 === 'string' && sv.v1 !== v ? ' · 처음 답: ' + sv.v1 + (sv.o1 ? ' ✓' : ' ✗') : '') + ' · 확인 ' + sv.c + '회';
  }
  function firstGap(sv, n){
    if (!sv.c) return '';
    var o = Array.isArray(sv.o1) ? sv.o1.filter(Boolean).length : -1;
    return (o >= 0 ? ' · 처음 확인에서 맞은 곳 ' + o + '/' + n : '') + ' · 확인 ' + sv.c + '회';
  }
  function exportKurz(sec, secAns, answers, log, lines, sub, stamp){
    log = log || {};
    var st = (answers || {})[sec.id + '_st'] || {};
    sec.ex.forEach(function(ex){
      lines.push('  단편 ' + ex.tag + ' · ' + ex.t + ' (' + ex.de + ')');
      if (ex.kind === 'gap'){
        var gaps = ex.parts.filter(function(x){ return typeof x !== 'string'; }), sv = parseSt(st[gaps[0].s]);
        var cells = gaps.map(function(g){ var v = (secAns[g.s] || '').trim(); if (!v) return '—'; return v + (SC.gap(v, g) ? ' ✓' : ' ✗(' + g.a[0] + ')'); });
        var s = stamp ? stamp((log[sec.id] || {})[gaps[0].s]) : '';
        lines.push('  ' + ex.tag + '1–' + ex.tag + gaps.length + '. ' + cells.join(' · ') + firstGap(sv, gaps.length) + (sv.s ? ' · 정답 보기 사용' : '') + (s ? '   (' + s + ')' : ''));
      } else {
        ex.items.forEach(function(it, i){
          var v = (secAns[it.s] || '').trim(), sv = parseSt(st[it.s]), ok = v ? SC.rw(v, it).ok : false;
          var s = stamp ? stamp((log[sec.id] || {})[it.s]) : '';
          lines.push('  ' + ex.tag + (i + 1) + '. ' + (v || '(keine Antwort)') + (v ? (ok ? '  ✓' : '  ✗') : '') + firstRw(sv, v) + (sv.s ? ' · 정답 보기 사용' : '') + (s ? '   (' + s + ')' : ''));
          if (v && !ok) lines.push('     정답 예: ' + it.ans[0]);
        });
      }
      lines.push('');
    });
  }
  return { ENG: ENG, SC: SC, evalTask: evalTask, WritingSection: WritingSection, KurzSection: KurzSection, kurzTotal: kurzTotal,
    exportWriting: exportWriting, exportKurz: exportKurz, legacyList: legacyList, writingTotal: writingTotal, fixCounts: fixCounts,
    logSecs: logSecs, logVals: logVals };
})();
window.SODA_W = SODA_W;

})();
/* SODA Übungen · 직접 쓰기 문항 (빈칸 쓰기 · 문장 쓰기) (2026-12)
   객관식 섹션(type 'mc') 안에 섞어 쓰는 문항 유형입니다. 문항에 t 가 있으면 이 모듈이 그립니다.
   - t: 'gap'  빈칸 쓰기. q(빈칸 ___ 이 하나 있는 문장), a(정답 목록, 첫째가 대표 표기),
                cue(괄호 안 힌트: 기본형 · 뜻), ko · fl(어휘 문항의 뜻 · 첫 글자), w({틀린 답: 안내}), exp({t, r})
   - t: 'satz' 문장 쓰기. ko(한국어 문장), hint(쓸 말 목록), a(정답 목록), cue(시작 말, 선택),
                fb([[정규식, 안내], …]), pt(수업 문형 이름), exp({r})
   - head: 묶음 머리말 [표시, 한국어 제목, 독일어 지시문, 설명] — 묶음의 첫 문항에 둡니다.
   답은 answers[섹션][번호], 확인 기록은 answers[섹션 + '_st'][번호] 에 JSON 으로 저장합니다
   ({ c: 확인 횟수, t: 틀린 확인 횟수, s: 정답 보기 사용, v1: 처음 확인한 답, o1: 그 답의 정오 }).
   채점: ä · ö · ü · ß 는 ae · oe · ue · ss 로 써도 맞습니다. 끝의 마침표 · 쉼표는 보지 않습니다.
   대문자와 소문자는 구별합니다(문장 첫머리 빈칸의 첫 글자만 예외).
   문장 만들기(낱말 카드)는 Ord 가 그립니다: k 카드(정답 순서, 문장 가운데 표기), l 자리 표시(카드마다 한 글자), p 바른 순서 목록(첫째가 정답 예,
   쉼표 포함), a 정답 예 문장, ko 뜻. 자리 표시: v 주문장의 변화한 동사 · i 문장 첫머리의 동사 · q 의문사 · p 주어 대명사 · o 다른 대명사(sich 등) ·
   s 주어 · x y 앞자리에 올 수 있는 말(y 끼리는 자리를 바꿔도 됨) · m 가운데 말 · n 다음 카드에 붙는 말 · g 앞 카드에 붙는 말 · e 끝자리 ·
   k K 접속사 등(K 는 절 순서를 바꿔도 됨) · f 순서가 굳은 말. 절 사이는 , (쉼표) ; (쉼표 없음) : (쉼표를 써도 안 써도 됨), [ ] 는 앞 말을 꾸미는 관계절, { } 는 앞에만 쉼표가 있는 덧붙임. */
(function () {
  'use strict';
  var h = React.createElement;
  var C = { navy: '#2E3A55', text: '#3B4863', sub: '#4A5570', gray: '#626C80', muted: '#6C768A', line: '#D9D3C3', line2: '#E4DFD3',
    beige: '#F5F2E9', beige2: '#EEEAE0', paper: '#FBF8F1', ok: '#2F7D5B', okBg: '#E6F2EA', bad: '#A8482F', badBg: '#F7E4DE', brown: '#85571F', brownBg: '#F7EDD9' };
  var DE = { fontFamily: 'var(--serif)' };
  var CSS = '#v-ueb .tq-row{display:flex;gap:10px;align-items:flex-start}' +
    '#v-ueb .tq-sent{font-family:var(--serif);font-size:16px;line-height:2.15;color:#2E3A55;text-align:left}' +
    '#v-ueb .tq-in{display:inline-block;max-width:100%;margin:0 4px;padding:3px 8px;font-size:16px;line-height:1.4;font-family:var(--serif);color:#2E3A55;text-align:center;border-radius:7px;outline:none;vertical-align:baseline}' +
    '#v-ueb .tq-cue{white-space:nowrap;font-size:14.5px;color:#85571F;margin-left:6px}' +
    '#v-ueb .tq-meta{display:flex;flex-wrap:wrap;gap:6px 14px;margin-top:4px;font-size:13.5px;line-height:1.6;color:#4A5570}' +
    '#v-ueb .tq-meta b{font-weight:600;color:#626C80;margin-right:6px}' +
    '#v-ueb .tq-meta span span{font-family:var(--serif);font-size:15px;font-weight:600;color:#2E3A55}' +
    '#v-ueb .tq-chips{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin:10px 0 12px}' +
    '#v-ueb .tq-chips b{font-size:13px;font-weight:600;color:#626C80;margin-right:2px}' +
    '#v-ueb .tq-chip{display:inline-block;background:#F1EDE0;padding:4px 12px;border-radius:8px;font-family:var(--serif);font-size:15px;font-weight:600;color:#3B4863;border:1px solid #D9D3C3}' +
    '#v-ueb .tq-chip small{font-family:var(--sans);font-size:12.5px;font-weight:400;color:#626C80;margin-left:5px}' +
    '#v-ueb .tq-btns{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;margin-top:12px}' +
    '#v-ueb .tq-note{font-size:12.5px;color:#626C80;line-height:1.5}' +
    '#v-ueb .tq-head{display:flex;flex-wrap:wrap;align-items:baseline;gap:4px 10px;margin-top:10px;padding:12px 16px;background:#F5F2E9;border-radius:10px;border-left:3px solid #2E3A55}' +
        '#v-ueb .tq-tag{display:inline-flex;align-items:center;justify-content:center;min-width:24px;height:24px;border-radius:6px;background:#2E3A55;color:#fff;font-size:13px;font-weight:700}' +
    '#v-ueb .tq-head h3{font-size:16px;font-weight:600;color:#2E3A55}' +
    '#v-ueb .tq-head i{font-style:normal;font-family:var(--serif);font-size:14.5px;color:#4A5570}' +
    '#v-ueb .tq-head p{flex-basis:100%;font-size:13px;line-height:1.6;color:#626C80}' +
    '#v-ueb .tq-pt{display:inline-block;margin-bottom:8px;padding:2px 10px;border-radius:8px;background:#F7EDD9;color:#85571F;font-size:12.5px;font-weight:700;line-height:1.6}' +
    '#v-ueb .tq-pt span{font-family:var(--serif);font-size:13.5px;font-weight:600;margin-left:6px}' +
    '@media (max-width:640px){#v-ueb .tq-card{padding:16px 14px!important}#v-ueb .tq-sent{line-height:2.3}#v-ueb .tq-in{margin:0 2px}#v-ueb .tq-head{padding:10px 12px}}';
  var BTN = { padding: '6px 16px', borderRadius: 8, border: '1.5px solid ' + C.navy, background: C.navy, color: '#fff', fontSize: 13, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit' };
  var BTN2 = { padding: '6px 14px', borderRadius: 8, border: '1.5px solid ' + C.navy, background: '#fff', color: C.navy, fontSize: 13, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit' };
  function S(a, b) { var o = {}, k; for (k in a) o[k] = a[k]; for (k in b) o[k] = b[k]; return o; }
  function off(s) { return S(s, { opacity: 0.45, cursor: 'not-allowed' }); }
  function parseSt(v) { try { return v ? JSON.parse(v) || {} : {}; } catch (e) { return {}; } }

  /* ── 채점 ── */
  function clean(s) {
    return String(s === undefined || s === null ? '' : s).replace(/[„“”"»«]/g, '').replace(/[’‘`´]/g, "'").replace(/\s+/g, ' ').replace(/^\s+|\s+$/g, '');
  }
  function fold(s) {
    return s.replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/Ä/g, 'Ae').replace(/Ö/g, 'Oe').replace(/Ü/g, 'Ue').replace(/ß/g, 'ss');
  }
  function bare(s) { return clean(s).replace(/[.,;:!?]+$/, ''); }
  function gapNorm(s) { return fold(bare(s)); }
  function lf(s) { return s.charAt(0).toLowerCase() + s.slice(1); }
  function noComma(s) { return s.replace(/,/g, '').replace(/\s+/g, ' '); }
  function isInit(q) { return /^\s*_{3,}/.test(q.q || ''); }
  function isNoun(q) { var a = (q.a || [])[0] || ''; return !isInit(q) && a.charAt(0) !== a.charAt(0).toLowerCase(); }
  /* 두 낱말이 얼마나 다른지 (글자를 넣기 · 빼기 · 바꾸기 · 이웃한 두 글자 맞바꾸기 횟수). 셋 이상이면 3 */
  function dist(a, b) {
    var m = a.length, n = b.length, i, j, d = [];
    if (Math.abs(m - n) > 2) return 3;
    for (i = 0; i <= m; i++) d[i] = [i];
    for (j = 0; j <= n; j++) d[0][j] = j;
    for (i = 1; i <= m; i++) for (j = 1; j <= n; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1));
      if (i > 1 && j > 1 && a.charAt(i - 1) === b.charAt(j - 2) && a.charAt(i - 2) === b.charAt(j - 1)) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
    return d[m][n];
  }
  function checkGap(v, q) {
    var n = gapNorm(v), i;
    if (!n) return { ok: false, empty: true, msg: '빈칸에 답을 쓰십시오.' };
    var acc = (q.a || []).map(gapNorm), init = isInit(q), nl = n.toLowerCase();
    for (i = 0; i < acc.length; i++) {
      if (acc[i] === n || (init && lf(acc[i]) === lf(n))) return { ok: true, msg: bare(v) === q.a[i] ? '맞습니다.' : '맞습니다. 바른 표기: ' + q.a[i] };
    }
    for (i = 0; i < acc.length; i++) {
      if (acc[i].toLowerCase() === nl) return { ok: false, msg: '철자는 맞습니다. 대문자와 소문자를 확인하십시오.' + (isNoun(q) ? ' 명사는 대문자로 씁니다.' : '') };
    }
    var w = q.w || {}, keys = Object.keys(w);
    for (i = 0; i < keys.length; i++) if (gapNorm(keys[i]).toLowerCase() === nl) return { ok: false, msg: w[keys[i]] };
    /* 정답 앞뒤에 다른 말을 덧붙인 답 (빈칸 앞뒤에 이미 있는 말, 관사 등) */
    for (i = 0; i < acc.length; i++) {
      if ((' ' + nl + ' ').indexOf(' ' + acc[i].toLowerCase() + ' ') >= 0) return { ok: false, msg: '빈칸에는 들어갈 말만 씁니다. 빈칸 앞뒤에 이미 있는 말이나 덧붙인 말은 빼십시오.' };
    }
    if (q.fl) {
      var f = fold(q.fl.replace(/…/g, '')).toLowerCase();
      if (f && nl.slice(0, f.length) !== f) return { ok: false, msg: '첫 글자를 확인하십시오: ' + q.fl };
    }
    /* 철자나 어미가 조금 다른 답 (세 글자 이하의 짧은 말은 보지 않는다) */
    for (i = 0; i < acc.length; i++) {
      var al = acc[i].toLowerCase(), lim = al.length <= 3 ? 0 : al.length <= 5 ? 1 : 2;
      if (lim && dist(nl, al) <= lim) return { ok: false, msg: '거의 맞습니다. 철자나 어미를 확인하십시오.' };
    }
    return { ok: false, msg: '다시 확인하십시오.' };
  }
  function checkSatz(v, q) {
    var SC = window.SODA_W && window.SODA_W.SC;
    var canon = SC ? SC.canon : function (x) { return fold(bare(x).replace(/\s*,\s*/g, ', ')); };
    var c = canon(v), i;
    if (!c) return { ok: false, empty: true, msg: '문장을 쓰십시오.' };
    var ans = (q.a || []).concat(q.alt || []).map(canon);
    var same = SC ? SC.same : function (a, b) { return lf(a) === lf(b); };
    if (ans.some(function (a) { return same(a, c); })) return { ok: true, msg: '맞습니다.' };
    if (ans.some(function (a) { return same(noComma(a), noComma(c)); })) return { ok: false, msg: '쉼표 자리를 확인하십시오.' };
    if (ans.some(function (a) { return a.toLowerCase() === c.toLowerCase(); })) return { ok: false, msg: '대문자와 소문자를 확인하십시오. 명사는 대문자로 씁니다.' };
    var fb = q.fb || [], t = clean(v);
    /* 안내 규칙은 ä·ö·ü·ß 를 ae·oe·ue·ss 로 바꾼 글자끼리 견준다 (학생이 어느 쪽으로 써도 같은 안내가 나오도록) */
    for (i = 0; i < fb.length; i++) { try { if (new RegExp(fold(fb[i][0]), 'i').test(fold(t))) return { ok: false, msg: fb[i][1] }; } catch (e) {} }
    if (SC) { try { var r = SC.rw(v, { ans: q.a, cue: q.cue || '' }); if (r && !r.ok && r.msg) return { ok: false, msg: r.msg }; } catch (e) {} }
    return { ok: false, msg: '다시 확인하십시오.' };
  }
  function check(v, q) { return q.t === 'satz' ? checkSatz(v, q) : checkGap(v, q); }
  /* 맞았는지만 가볍게 본다 (화면을 그릴 때마다 부르므로 안내 문구는 만들지 않는다) */
  function right(v, q) {
    var i;
    if (q.t === 'satz') {
      var SC = window.SODA_W && window.SODA_W.SC, canon = SC ? SC.canon : function (x) { return fold(bare(x).replace(/\s*,\s*/g, ', ')); };
      var c = canon(v), all = (q.a || []).concat(q.alt || []); if (!c) return false;
      for (i = 0; i < all.length; i++) { var x = canon(all[i]); if (SC ? SC.same(x, c) : lf(x) === lf(c)) return true; }
      return false;
    }
    var n = gapNorm(v); if (!n) return false;
    var init = isInit(q);
    for (i = 0; i < (q.a || []).length; i++) { var a = gapNorm(q.a[i]); if (a === n || (init && lf(a) === lf(n))) return true; }
    return false;
  }
  function isTyped(sec, n) {
    return !!(sec && Array.isArray(sec.questions) && sec.questions.some(function (q) { return q && q.t && String(q.n) === String(n); }));
  }

  /* ── 해설 ── */
  function rich(s, key) {
    return String(s || '').split(/\*\*(.+?)\*\*/).map(function (p, i) { return i % 2 ? h('strong', { key: key + i, style: S(DE, { fontWeight: 700, color: C.navy }) }, p) : p; });
  }
  function filledSent(q) {
    var parts = String(q.q || '').split(/_{3,}/);
    if (parts.length !== 2) return null;
    return [parts[0], h('strong', { key: 'f', style: { color: C.ok, fontWeight: 700 } }, q.a[0]), parts[1]];
  }
  function TExplain(p) {
    var q = p.q, e = q.exp || {}, w = q.w || {}, wk = Object.keys(w).slice(0, 4);  /* 해설에는 네 개까지만 보인다 (안내는 모두 쓰인다) */
    var head = function (t) { return h('div', { style: { fontSize: 12, fontWeight: 700, color: C.brown, margin: '12px 0 3px', letterSpacing: '0.02em' } }, t); };
    var filled = q.t === 'satz' ? null : filledSent(q);
    return h('div', { className: 'mc-exp', style: { marginTop: 10, padding: '14px 16px 15px', background: C.paper, border: '1px solid ' + C.line2, borderLeft: '3px solid ' + C.navy, borderRadius: 10, color: C.navy, fontSize: 14, lineHeight: 1.75, textAlign: 'left', wordBreak: 'keep-all', overflowWrap: 'anywhere' } },
      h('div', { style: { fontSize: 13, fontWeight: 700, color: C.navy, letterSpacing: '0.02em' } }, q.t === 'satz' ? '정답 예' : '정답과 해설'),
      q.t === 'satz'
        ? (q.show || q.a.slice(0, 2)).map(function (a, i) { return h('div', { key: i, lang: 'de', style: S(DE, { fontSize: 15, lineHeight: 1.65, marginTop: i ? 2 : 8, color: i ? C.sub : C.navy }) }, a); })
        : h('div', { lang: 'de', style: S(DE, { fontSize: 15, lineHeight: 1.65, marginTop: 8 }) }, filled || q.a[0]),
      q.t !== 'satz' && q.a.length > 1 ? h('div', { style: { fontSize: 13.5, color: C.gray, marginTop: 2 } }, '다른 정답: ', h('span', { lang: 'de', style: S(DE, { fontSize: 14.5, color: C.sub }) }, q.a.slice(1).join(' · '))) : null,
      e.t ? h('div', { style: { fontSize: 13.5, color: C.gray, marginTop: 2 } }, e.t) : null,
      e.r ? head(q.t === 'satz' ? '확인할 점' : '정답의 근거') : null,
      e.r ? h('div', null, rich(e.r, 'r')) : null,
      wk.length ? head('자주 틀리는 답') : null,
      wk.map(function (k) { return h('div', { key: k, style: { marginTop: 4 } }, h('span', { lang: 'de', style: S(DE, { fontWeight: 600, color: C.bad, marginRight: 6 }) }, k), h('span', null, rich(w[k], 'w' + k))); }));
  }

  /* ── 묶음 머리말 ── */
  function GroupHead(p) {
    var g = p.g;
    return h('div', { className: 'tq-head' },
      p.first ? h('style', null, CSS) : null,
      h('span', { className: 'tq-tag' }, g[0]),
      h('h3', null, g[1]),
      g[2] ? h('i', { lang: 'de' }, g[2]) : null,
      g[3] ? h('p', null, g[3]) : null);
  }

  /* ── 문항 ── */
  function TQuestion(p) {
    var q = p.q, sid = p.sectionId, v = p.answer || '', satz = q.t === 'satz';
    var st = parseSt(((p.answers || {})[sid + '_st'] || {})[q.n]);
    var fs = React.useState(null), fb = fs[0], setFb = fs[1];
    var os = React.useState(false), open = os[0], setOpen = os[1];
    var solved = !!st.c && right(v, q);
    var canShow = (st.t || 0) >= 2 || !!st.s;
    var canExp = solved || !!st.s;
    function save(o) { p.onChange(sid + '_st', q.n, JSON.stringify(o)); }
    function doCheck() {
      var r = check(v, q);
      if (r.empty) { setFb({ ok: false, empty: true, msg: r.msg }); return; }
      save({ c: (st.c || 0) + 1, t: (st.t || 0) + (r.ok ? 0 : 1), s: st.s || 0, v1: st.c ? st.v1 : clean(v), o1: st.c ? st.o1 : (r.ok ? 1 : 0) });
      setFb({ ok: r.ok, msg: r.msg });
    }
    function reveal() {
      if (!canShow) return;
      if (!st.s) save({ c: st.c || 0, t: st.t || 0, s: 1, v1: st.v1, o1: st.o1 });
      setOpen(true);
    }
    var mark = fb && !fb.empty ? (fb.ok ? 'ok' : 'no') : (solved ? 'ok' : '');
    var bd = mark === 'ok' ? C.ok : mark === 'no' ? C.bad : C.line, bg = mark === 'ok' ? C.okBg : mark === 'no' ? C.badBg : C.paper;
    var common = { value: v, lang: 'de', spellCheck: false, autoComplete: 'off', autoCapitalize: 'none', autoCorrect: 'off',
      onKeyDown: function (e) { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); doCheck(); } } };
    var body;
    if (satz) {
      body = h('div', { style: { flex: 1, minWidth: 0 } },
        q.pt ? h('div', { className: 'tq-pt' }, '수업 문형' + (q.pn ? ' ' + [].concat(q.pn).join(' · ') : ''), h('span', { lang: 'de' }, q.pt)) : null,
        h('div', { style: { fontSize: 15.5, lineHeight: 1.65, color: C.navy, fontWeight: 500 } }, q.ko),
        h('div', { className: 'tq-chips' }, h('b', null, '쓸 말'),
          (q.hint || []).map(function (x, i) { var m = /^(.*?)\s*(\([^)]*\))$/.exec(x); return h('span', { key: i, className: 'tq-chip', lang: 'de' }, m ? m[1] : x, m ? h('small', { lang: 'ko' }, m[2]) : null); })),
        q.cue ? h('div', { style: { fontSize: 13.5, color: C.sub, margin: '0 0 6px' } }, '시작 말: ', h('span', { lang: 'de', style: S(DE, { fontWeight: 600, color: C.navy, fontSize: 15 }) }, q.cue)) : null,
        h('textarea', S(common, { rows: q.a[0].length > 64 ? 3 : 2, 'aria-label': q.n + '번 문장', placeholder: 'Schreiben Sie den Satz hier …',
          onChange: function (e) { setFb(null); p.onChange(sid, q.n, e.target.value.replace(/\s*\n\s*/g, ' ')); },
          style: { width: '100%', boxSizing: 'border-box', padding: '9px 14px', fontSize: 16, lineHeight: 1.5, borderRadius: 10, outline: 'none', color: C.navy, fontFamily: 'var(--serif)', background: mark ? bg : C.paper, resize: 'vertical', display: 'block', border: '1.5px solid ' + bd } })));
    } else {
      var parts = String(q.q || '').split(/_{3,}/), len = q.a.reduce(function (m, a) { return Math.max(m, a.length); }, 0);
      var wEm = len <= 6 ? 6.5 : len <= 12 ? 10 : len <= 18 ? 13.5 : 17;
      var input = h('input', S(common, { key: 'in', type: 'text', className: 'tq-in', 'aria-label': q.n + '번 빈칸',
        onChange: function (e) { setFb(null); p.onChange(sid, q.n, e.target.value); },
        style: { width: wEm + 'em', background: bg, border: '1.5px solid ' + bd, marginRight: parts.length === 2 && /^[.,;:!?]/.test(parts[1]) ? 1 : undefined } }));
      body = h('div', { style: { flex: 1, minWidth: 0 } },
        h('div', { className: 'tq-sent', lang: 'de' },
          parts.length === 2 ? [parts[0], input, parts[1]] : [q.q, ' ', input],
          q.cue ? h('span', { key: 'cue', className: 'tq-cue', lang: /[가-힣]/.test(q.cue) ? 'ko' : 'de', style: /[가-힣]/.test(q.cue) ? { fontFamily: 'var(--sans)', fontSize: 13.5 } : null }, '(' + q.cue + ')') : null),
        q.ko || q.fl ? h('div', { className: 'tq-meta' },
          q.ko ? h('span', null, h('b', null, '뜻'), q.ko) : null,
          q.fl ? h('span', null, h('b', null, '첫 글자'), h('span', { lang: 'de' }, q.fl)) : null) : null);
    }
    var info = st.c ? '처음 확인한 답이 기록되었습니다 · 확인 ' + st.c + '회' + (st.s ? ' · 정답 봄' : '') : (st.s ? '정답 봄' : '');
    return h('div', { className: 'q-card tq-card', style: { background: '#fff', borderRadius: 14, padding: '20px 24px', border: '1px solid var(--border)', transition: 'border-color 0.2s' } },
      q.src ? h(Src, { src: q.src }) : null,
      h('div', { className: 'tq-row' },
        h('strong', { style: S(DE, { fontSize: 16, lineHeight: satz ? 1.65 : 2.15, color: C.navy, flexShrink: 0 }) }, q.n + '.'),
        body),
      h('div', { className: 'tq-btns' },
        h('button', { type: 'button', onClick: doCheck, style: BTN }, '확인하기'),
        h('button', { type: 'button', disabled: !canShow, title: canShow ? '' : '두 번 틀린 뒤에 볼 수 있습니다', onClick: reveal, style: canShow ? BTN2 : off(BTN2) }, '정답 보기'),
        canExp ? h('button', { type: 'button', onClick: function () { setOpen(!open); }, 'aria-expanded': open, style: open ? S(BTN2, { background: C.beige }) : BTN2 }, open ? '해설 닫기' : '해설 보기') : null,
        info ? h('span', { className: 'tq-note' }, info) : null),
      fb ? h('div', { role: 'status', style: { marginTop: 8, fontSize: 13.5, lineHeight: 1.55, color: fb.ok ? C.ok : C.bad, fontWeight: 600 } }, (fb.empty ? '' : fb.ok ? '✓ ' : '✗ ') + fb.msg) : null,
      open && canExp ? h(TExplain, { q: q }) : null);
  }

  /* ── 문장 만들기 (낱말 카드) ── */
  var SY = '0123456789abcdefghijklmnop';
  function ordToks(t) {
    return clean(t).replace(/\s*,\s*/g, ' , ').split(/\s+/).map(function (w) { return w === ',' ? w : w.replace(/^[(„"]+|[.;:!?)"]+$/g, '').replace(/^[–-]+$/, ''); }).filter(Boolean);
  }
  function lw(w) { return fold(w).toLowerCase(); }
  /* 자리 표시를 절과 묶음으로 나눈다: [{ s: 앞 구분, u: [{ l: 자리, c: [카드 번호] }] }] */
  function ordClauses(l) {
    var out = [], cur = { s: '', u: [] }, n = 0, next = false;
    String(l).replace(/[?!]$/, '').split('').forEach(function (ch) {
      if (ch === ',' || ch === ';' || ch === ':') { out.push(cur); cur = { s: ch, u: [] }; return; }
      if ('[]{}'.indexOf(ch) >= 0) return;
      var last = cur.u[cur.u.length - 1];
      if (ch === 'g' && last) { last.c.push(n++); next = false; return; }
      if (ch === 'g') { cur = out.pop(); cur.u[cur.u.length - 1].c.push(n++); return; }
      if (next) { last.c.push(n); last.l = ch; next = false; } else cur.u.push({ l: ch, c: [n] });
      if (ch === 'n') next = true;
      n++;
    });
    out.push(cur);
    return out;
  }
  /* 순서가 목록에 없을 때 어디가 틀렸는지 본다. 뼈대(절 · 동사 · 끝자리 · 대명사)에 문제가 없으면 '' */
  function ordDiag(seq, q) {
    var CL = ordClauses(q.l), at = {}, i, j, k, uOf = {}, cOf = {};
    seq.forEach(function (c, p) { at[c] = p; });
    var nm = function (u) { return '「' + u.c.map(function (c) { return q.k[c]; }).join(' ') + '」'; };
    CL.forEach(function (cl, ci) { cl.u.forEach(function (u) { u.p = at[u.c[0]]; u.c.forEach(function (c) { uOf[c] = u; cOf[c] = ci; }); }); });
    for (i = 0; i < CL.length; i++) for (j = 0; j < CL[i].u.length; j++) {
      var U = CL[i].u[j];
      for (k = 1; k < U.c.length; k++) if (at[U.c[k]] !== at[U.c[k - 1]] + 1) return '「' + q.k[U.c[k - 1]] + '」 바로 뒤에 이어서 쓸 말: 「' + q.k[U.c[k]] + '」';
    }
    var runs = [];
    seq.forEach(function (c) { if (runs[runs.length - 1] !== cOf[c]) runs.push(cOf[c]); });
    if (runs.length > CL.length) {
      var kk = null; CL.forEach(function (cl) { if (!kk && cl.u[0] && /^[kK]$/.test(cl.u[0].l)) kk = cl.u[0]; });
      return kk ? '두 절의 말이 섞였습니다. ' + nm(kk) + ' 절의 말을 한곳에 모아 쓰십시오.' : '두 절의 말이 섞였습니다. 한 절의 말은 한곳에 모아 쓰십시오.';
    }
    for (i = 0; i < runs.length; i++) {
      var cl = CL[runs[i]], u = cl.u.slice().sort(function (a, b) { return a.p - b.p; }), L = u.map(function (x) { return x.l; }).join('');
      var main = /[vi]/.test(L), e = cl.u.filter(function (x) { return x.l === 'e'; });
      if (/f/.test(L)) { for (j = 0; j < u.length; j++) if (u[j] !== cl.u[j]) return nm(u[j]) + '의 자리를 확인하십시오.'; continue; }
      var ks = cl.u.filter(function (x) { return /[kK]/.test(x.l); });
      for (j = 0; j < ks.length; j++) if (u[j] !== ks[j]) return nm(ks[j]) + '의 자리를 확인하십시오. 절의 맨 앞에 옵니다.';
      if (main) {
        var prev = i > 0 && !/[vif]/.test(CL[runs[i - 1]].u.map(function (x) { return x.l; }).join('')), noV = prev || (ks.length && /^k+v/.test(cl.u.map(function (x) { return x.l; }).join('')));
        var vi = -1, want = ks.length + (noV ? 0 : 1);
        for (j = 0; j < u.length; j++) if (/[vi]/.test(u[j].l)) vi = j;
        if (u[vi].l === 'i') want = ks.length;
        if (vi !== want) return '동사 ' + nm(u[vi]) + '의 자리를 확인하십시오. ' + (u[vi].l === 'i' ? '이 문장에서는 동사가 맨 앞에 옵니다.' : prev ? '앞에 부문장이 있으면 동사가 바로 이어서 옵니다.' : '주문장에서 변화한 동사는 두 번째 자리에 옵니다.');
        if (/q/.test(L) && u[ks.length].l !== 'q') return '의문사를 문장 맨 앞에 쓰십시오.';
      }
      for (j = 0; j < e.length; j++) if (u[u.length - e.length + j] !== e[j]) return nm(e[j]) + '의 자리를 확인하십시오. ' + (main ? '과거분사 · 동사원형 · 분리되는 앞부분은 절의 끝에 옵니다.' : '부문장과 zu 부정사 구문에서는 동사가 절의 끝에 옵니다.');
      for (j = 0; j < u.length; j++) {
        if (u[j].l === 'p' && !(main ? j === vi - 1 || j === vi + 1 : j === ks.length)) return '주어 ' + nm(u[j]) + '의 자리를 확인하십시오. ' + (main ? '동사 바로 앞이나 바로 뒤에 씁니다.' : '접속사 바로 뒤에 씁니다.');
        if (u[j].l === 'o' && main && (j < vi || !/^[pso]*$/.test(L.slice(vi + 1, j)))) return '대명사 ' + nm(u[j]) + '의 자리를 확인하십시오. 동사와 주어 바로 뒤에 씁니다.';
      }
    }
    return '';
  }
  function checkOrd(v, q) {
    var tk = ordToks(v), words = [], com = {}, i, j;
    tk.forEach(function (w) { if (w === ',') com[words.length] = 1; else words.push(w); });
    if (!words.length) return { ok: false, empty: true, msg: '문장을 쓰십시오.' };
    var cards = q.k.map(function (c) { return ordToks(c).filter(function (w) { return w !== ','; }); });
    var need = {}, W = words.map(lw), left = [], miss = [];
    cards.forEach(function (c) { c.forEach(function (w) { w = lw(w); need[w] = (need[w] || 0) + 1; }); });
    W.forEach(function (w, n) { if (need[w]) need[w]--; else left.push(n); });
    Object.keys(need).forEach(function (w) { for (var n = 0; n < need[w]; n++) miss.push(w); });
    for (i = 0; i < left.length; i++) for (j = 0; j < miss.length; j++) {
      var m = miss[j], lim = m.length <= 3 ? 0 : m.length <= 5 ? 1 : 2;
      if (lim && dist(W[left[i]], m) <= lim) return { ok: false, msg: '철자나 어미를 확인하십시오: 「' + words[left[i]] + '」' };
    }
    if (left.length) { var x = words[left[0]]; return { ok: false, msg: W.indexOf(W[left[0]]) < left[0] ? '두 번 쓴 말이 있습니다: 「' + x + '」. 주어진 말은 한 번씩만 씁니다.' : '주어진 말에 없는 낱말이 있습니다: 「' + x + '」' }; }
    if (miss.length) { var cc = q.k.filter(function (c) { return ordToks(c).map(lw).indexOf(miss[0]) >= 0; }); return { ok: false, msg: '아직 쓰지 않은 말이 있습니다: 「' + cc[cc.length - 1] + '」' }; }
    /* 쓴 문장을 카드로 나눈다. 같은 카드가 둘이면 바꾸어 넣은 경우까지 살펴본다 */
    var segs = [], used = [], path = [];
    (function go(p) {
      if (segs.length > 60) return;
      if (p === W.length) { segs.push(path.slice()); return; }
      for (var c = 0; c < cards.length; c++) {
        if (used[c]) continue;
        var ok = true;
        for (var n = 0; n < cards[c].length; n++) if (W[p + n] !== lw(cards[c][n])) { ok = false; break; }
        if (!ok) continue;
        used[c] = 1; path.push(c); go(p + cards[c].length); path.pop(); used[c] = 0;
      }
    })(0);
    if (!segs.length) {
      for (i = 0; i < cards.length; i++) if (cards[i].length > 1 && (' ' + W.join(' ') + ' ').indexOf(' ' + cards[i].map(lw).join(' ') + ' ') < 0) return { ok: false, msg: '한 묶음으로 준 말은 나누지 말고 그대로 쓰십시오: 「' + q.k[i] + '」' };
      return { ok: false, msg: '다시 확인하십시오.' };
    }
    var norm = q.k.map(function (c) { var f = q.k.map(lw).indexOf(lw(c)); return SY.charAt(f); });
    var hit = -1, seg = null, comMsg = '쉼표 자리를 확인하십시오. 절과 절 사이에 쉼표를 씁니다.', comBad = false;
    segs.forEach(function (sg) {
      if (hit >= 0 && !comBad) return;
      var t = sg.map(function (c) { return norm[c]; }).join('');
      q.p.forEach(function (p, pi) {
        if ((hit >= 0 && !comBad) || p.replace(/[,;:]/g, '') !== t) return;
        var must = {}, may = {}, n = 0, a = 0;
        p.split('').forEach(function (ch) { if (ch === ',') must[n] = 1; else if (ch === ':' || ch === ';') may[n] = 1; else n += cards[sg[a++]].length; });
        var bad = Object.keys(must).some(function (z) { return !com[z]; }) || Object.keys(com).some(function (z) { return !must[z] && !may[z] && +z < W.length; });
        hit = pi; seg = sg; comBad = bad;
      });
    });
    var sg0 = seg || segs[0], at = 0, cs = '';
    sg0.forEach(function (c) { cards[c].forEach(function (w) { if (at && !cs && fold(words[at]) !== fold(w)) cs = words[at]; at++; }); });
    var csMsg = cs ? '대문자와 소문자를 확인하십시오: 「' + cs + '」' + (cs.charAt(0) === cs.charAt(0).toLowerCase() ? ' 명사는 대문자로 씁니다.' : '') : '';
    if (hit >= 0) {
      if (cs) return { ok: false, msg: csMsg };
      if (comBad) return { ok: false, msg: comMsg };
      return { ok: true, msg: hit ? '맞습니다. 정답 예와 어순은 다르지만 바른 문장입니다.' : '맞습니다.' };
    }
    var d = segs.map(function (sg) { return ordDiag(sg, q); });
    if (d.indexOf('') < 0) return { ok: false, msg: d[0] };
    if (cs) return { ok: false, msg: csMsg };
    if (Object.keys(com).length < (q.p[0].match(/,/g) || []).length) return { ok: false, msg: comMsg };
    return { ok: false, loose: true, msg: '동사 자리와 쓸 말은 맞습니다. 어순이 정답 예와 조금 다르니 「정답 보기」로 비교하십시오.' };
  }
  function ordSent(p, q) {
    var out = '';
    p.split('').forEach(function (ch) { if (ch === ',' || ch === ':') out += ','; else if (ch !== ';') out += (out ? ' ' : '') + q.k[SY.indexOf(ch)]; });
    var m = /[?!]$/.exec(q.l);
    return out.charAt(0).toUpperCase() + out.slice(1) + (m ? m[0] : '.');
  }
  /* 자리 표시로 만드는 짧은 설명: 동사 자리와 끝자리 */
  function ordTips(q) {
    var out = [], nm = function (u) { return '**' + u.c.map(function (c) { return q.k[c]; }).join(' ') + '**'; }, seen = {};
    ordClauses(q.l).forEach(function (cl, ci) {
      var u = cl.u, L = u.map(function (x) { return x.l; }).join(''), E = u.filter(function (x) { return x.l === 'e'; }), v = u.filter(function (x) { return /[vi]/.test(x.l); })[0], k = u.filter(function (x) { return /[kK]/.test(x.l); })[0];
      if (/f/.test(L)) return;
      if (v && v.l === 'v' && !seen.v) { seen.v = 1; out.push(nm(v) + ' — 주문장의 동사, ' + (L.charAt(0) === 'v' && ci ? '앞에 부문장이 있어서 바로 이어집니다.' : '두 번째 자리')); }
      if (v && E.length) out.push(E.map(nm).join(' ') + ' — 절의 끝자리');
      if (!v && E.length) out.push((k ? nm(k) + ' … ' + E.map(nm).join(' ') + ' — ' + (/^zu$|^zu |zu/.test(E.map(function (x) { return q.k[x.c[0]]; }).join(' ')) && !/^(dass|ob|weil|wenn)$/i.test(q.k[k.c[0]]) ? 'zu 부정사는 절의 끝에 옵니다.' : '부문장의 동사는 절의 끝에 옵니다.') : E.map(nm).join(' ') + ' — zu 부정사는 절의 끝에 옵니다.'));
    });
    return out;
  }
  function Src(p) { return h('div', { style: { display: 'inline-block', margin: '0 0 8px', padding: '2px 10px', borderRadius: 8, background: '#F1EDE0', color: C.sub, fontSize: 12.5, fontWeight: 600, lineHeight: 1.6 } }, p.src); }
  function Ord(p) {
    var q = p.q, sid = p.sectionId, v = p.answer || '';
    var st = parseSt(((p.answers || {})[sid + '_st'] || {})[q.n]);
    var fs = React.useState(null), fb = fs[0], setFb = fs[1];
    var os = React.useState(false), open = os[0], setOpen = os[1];
    var now = st.c && v ? checkOrd(v, q) : null, solved = !!now && now.ok;
    var canShow = (st.t || 0) >= 2 || !!st.s || (!!now && !!now.loose);
    function save(o) { p.onChange(sid + '_st', q.n, JSON.stringify(o)); }
    function doCheck() {
      var r = checkOrd(v, q);
      if (r.empty) { setFb(r); return; }
      var o = r.ok ? 1 : r.loose ? 2 : 0;
      save({ c: (st.c || 0) + 1, t: (st.t || 0) + (o ? 0 : 1), s: st.s || 0, v1: st.c ? st.v1 : clean(v), o1: st.c ? st.o1 : o });
      setFb(r);
    }
    function reveal() { if (!canShow) return; if (!st.s) save({ c: st.c || 0, t: st.t || 0, s: 1, v1: st.v1, o1: st.o1 }); setOpen(true); }
    var mk = fb && !fb.empty ? (fb.ok ? 'ok' : fb.loose ? 'mid' : 'no') : (solved ? 'ok' : '');
    var bd = mk === 'ok' ? C.ok : mk === 'no' ? C.bad : mk === 'mid' ? C.brown : C.line, bg = mk === 'ok' ? C.okBg : mk === 'no' ? C.badBg : mk === 'mid' ? C.brownBg : C.paper;
    var canExp = solved || !!st.s, tips = open && canExp ? ordTips(q) : [], more = q.p.slice(1, 3);
    var head = function (t) { return h('div', { style: { fontSize: 12, fontWeight: 700, color: C.brown, margin: '12px 0 3px', letterSpacing: '0.02em' } }, t); };
    var info = st.c ? '처음 확인한 답이 기록되었습니다 · 확인 ' + st.c + '회' + (st.s ? ' · 정답 봄' : '') : (st.s ? '정답 봄' : '');
    return h('div', { className: 'q-card tq-card', style: { background: '#fff', borderRadius: 14, padding: '20px 24px', border: '1px solid var(--border)' } },
      q.src ? h(Src, { src: q.src }) : null,
      h('div', { className: 'tq-row' },
        h('strong', { style: S(DE, { fontSize: 16, lineHeight: 2.1, color: C.navy, flexShrink: 0 }) }, q.n + '.'),
        h('div', { style: { flex: 1, minWidth: 0 } },
          h('div', { className: 'tq-chips', style: { margin: '2px 0 12px' } }, q.words.split(' / ').map(function (w, i) { return h('span', { key: i, className: 'tq-chip', lang: 'de' }, w); })),
          h('textarea', { value: v, lang: 'de', spellCheck: false, autoComplete: 'off', autoCapitalize: 'none', autoCorrect: 'off', rows: q.a[0].length > 60 ? 3 : 2,
            'aria-label': q.n + '번 문장', placeholder: 'Schreiben Sie den Satz hier …',
            onChange: function (e) { setFb(null); p.onChange(sid, q.n, e.target.value.replace(/\s*\n\s*/g, ' ')); },
            onKeyDown: function (e) { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); doCheck(); } },
            style: { width: '100%', boxSizing: 'border-box', padding: '9px 14px', fontSize: 16, lineHeight: 1.5, borderRadius: 10, outline: 'none', color: C.navy, fontFamily: 'var(--serif)', background: bg, resize: 'vertical', display: 'block', border: '1.5px solid ' + bd } }))),
      h('div', { className: 'tq-btns' },
        h('button', { type: 'button', onClick: doCheck, style: BTN }, '확인하기'),
        h('button', { type: 'button', disabled: !canShow, title: canShow ? '' : '두 번 틀린 뒤에 볼 수 있습니다', onClick: reveal, style: canShow ? BTN2 : off(BTN2) }, '정답 보기'),
        canExp ? h('button', { type: 'button', onClick: function () { setOpen(!open); }, 'aria-expanded': open, style: open ? S(BTN2, { background: C.beige }) : BTN2 }, open ? '해설 닫기' : '해설 보기') : null,
        info ? h('span', { className: 'tq-note' }, info) : null),
      fb ? h('div', { role: 'status', style: { marginTop: 8, fontSize: 13.5, lineHeight: 1.55, color: fb.ok ? C.ok : fb.loose ? C.brown : C.bad, fontWeight: 600 } }, (fb.empty ? '' : fb.ok ? '✓ ' : fb.loose ? '△ ' : '✗ ') + fb.msg) : null,
      open && canExp ? h('div', { className: 'mc-exp', style: { marginTop: 10, padding: '14px 16px 15px', background: C.paper, border: '1px solid ' + C.line2, borderLeft: '3px solid ' + C.navy, borderRadius: 10, color: C.navy, fontSize: 14, lineHeight: 1.75, textAlign: 'left', wordBreak: 'keep-all', overflowWrap: 'anywhere' } },
        h('div', { style: { fontSize: 13, fontWeight: 700, color: C.navy, letterSpacing: '0.02em' } }, '정답 예'),
        h('div', { lang: 'de', style: S(DE, { fontSize: 15, lineHeight: 1.65, marginTop: 6 }) }, q.a[0]),
        q.ko ? h('div', { style: { fontSize: 13.5, color: C.gray, marginTop: 2 } }, q.ko) : null,
        more.length ? head('이렇게 써도 됩니다') : null,
        more.map(function (x, i) { return h('div', { key: 'm' + i, lang: 'de', style: S(DE, { fontSize: 15, lineHeight: 1.65, color: C.sub }) }, ordSent(x, q)); }),
        tips.length ? head('동사 자리') : null,
        tips.map(function (x, i) { return h('div', { key: 't' + i }, rich(x, 't' + i)); })) : null);
  }
  /* 제출 글: 문장 아래에 확인 결과를 덧붙인다 */
  function exportOrd(lines, sec, q, answers) {
    var v = clean(((answers || {})[sec.id] || {})[q.n]), st = parseSt(((answers || {})[sec.id + '_st'] || {})[q.n]);
    var mk = function (o) { return o === 1 ? '✓' : o === 2 ? '△' : '✗'; }, tail = (st.c ? ' · 확인 ' + st.c + '회' : ' (확인하기를 누르지 않음)') + (st.s ? ' · 정답 보기 사용' : '');
    if (!v) { if (st.c && st.v1) lines.push('       ↳ 처음 확인한 답: ' + st.v1 + ' ' + mk(st.o1) + tail); return; }
    var r = checkOrd(v, q), o = r.ok ? 1 : r.loose ? 2 : 0;
    lines.push('       ↳ ' + (st.c && st.v1 !== undefined && st.v1 !== v ? '처음 답: ' + st.v1 + ' ' + mk(st.o1) + ' → 마지막 답 ' + mk(o) : mk(o)) + tail);
    if (o !== 1) lines.push('       정답 예: ' + q.a[0]);
  }

  /* 섹션 안 문항 목록: 묶음 머리말 + 객관식(MC) 또는 쓰기 문항 */
  function renderList(section, secAns, answers, onChange, MC) {
    var out = [], first = true;
    /* 섹션 이름을 열쇠에 넣는다: 문법 9번과 어휘 9번이 같은 화면 부품을 이어 쓰지 않게 (확인 결과 · 해설이 다른 섹션에 남지 않도록) */
    (section.questions || []).forEach(function (q) {
      if (q.head) { out.push(h(GroupHead, { key: section.id + ':g' + q.n, g: q.head, first: first })); first = false; }
      out.push(q.t ? h(TQuestion, { key: section.id + ':t' + q.n, q: q, sectionId: section.id, answer: secAns[q.n], answers: answers, onChange: onChange })
        : h(MC, { key: section.id + ':' + q.n, q: q, sectionId: section.id, answer: secAns[q.n], onChange: onChange }));
    });
    if (first && (section.questions || []).some(function (q) { return q.t; })) out.unshift(h('style', { key: 'tq-css' }, CSS));
    return out;
  }

  /* ── 답안 파일 ── */
  function exportItem(lines, sec, q, answers, log, tail) {
    var v = clean(((answers || {})[sec.id] || {})[q.n]), st = parseSt(((answers || {})[sec.id + '_st'] || {})[q.n]);
    var tag = q.t === 'satz' ? '[문장]' : '[쓰기]', mk = function (b) { return b ? '✓' : '✗'; };
    tail = tail || '';
    if (!v) { lines.push('  ' + q.n + '. ' + tag + ' (keine Antwort)' + (st.c && st.v1 ? ' · 처음 확인한 답: ' + st.v1 + ' ' + mk(st.o1) + ' · 확인 ' + st.c + '회' : '') + (st.s ? ' · 정답 보기 사용' : '')); return; }
    var ok = right(v, q), s;
    if (st.c) {
      s = (st.v1 !== undefined && st.v1 !== v) ? '처음 답: ' + st.v1 + ' ' + mk(st.o1) + ' → 마지막 답: ' + v + ' ' + mk(ok) : '처음 답: ' + v + ' ' + mk(st.o1 !== undefined ? st.o1 : ok);
      s += ' · 확인 ' + st.c + '회';
    } else s = '답: ' + v + ' ' + mk(ok) + ' (확인하기를 누르지 않음)';
    if (st.s) s += ' · 정답 보기 사용';
    lines.push('  ' + q.n + '. ' + tag + ' ' + s + tail);
    if (!ok) lines.push('       ' + (q.t === 'satz' ? '정답 예: ' : '정답: ') + q.a[0]);
  }
  /* 섹션에 쓰기 문항이 있는지 (답안 파일 머리말용) */
  function hasTyped(data) {
    return !!(data && (data.sections || []).some(function (s) { return (s.questions || []).some(function (q) { return q && q.t; }); }));
  }
  var NOTE = '※ 쓰기 문항([쓰기] 빈칸 · [문장] 문장)은 처음 「확인하기」를 누른 답과 마지막 답, 확인 횟수, 「정답 보기」 사용 여부가 함께 제출됩니다.';

  window.SODA_T = { check: check, right: right, checkGap: checkGap, checkSatz: checkSatz, isTyped: isTyped, renderList: renderList, exportItem: exportItem, hasTyped: hasTyped, NOTE: NOTE, Question: TQuestion, GroupHead: GroupHead,
    Ord: Ord, Src: Src, checkOrd: checkOrd, exportOrd: exportOrd, CSS: CSS };
})();
