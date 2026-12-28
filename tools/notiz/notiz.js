'use strict';
var MM = 96 / 25.4, D = window.DATEN, HOEHE = 257 * MM, SEITEN = [], ORT = {}, OUT = [], PROB = [];
var $ = function (s, r) { return (r || document).querySelector(s); };
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
/* 한국어 글 속의 독일어 낱말은 세리프로. 뒤의 조사와 줄이 나뉘지 않게 */
function mix(t) { return esc(t).replace(/[A-Za-zÄÖÜäöüßéúíóáè][A-Za-zÄÖÜäöüßéúíóáè-]*(?:[ ][A-Za-zÄÖÜäöüßéúíóáè][A-Za-zÄÖÜäöüßéúíóáè-]*)*/g, '<span lang="de">$&</span>\u2060').replace(/’(?=[가-힣])/g, '’\u2060').replace(/ \/ /g, '\u00a0/ '); }
/* 좁은 칸에서 넘치는 긴 낱말을 나눌 자리 */
var SILBE = 'selbst|verständlich bedauerlicher|weise Auseinander|setzung besorgnis|erregend verantwortungs|voll aneinander|geraten auseinander|setzen auseinander|halten abwechslungs|reich Arbeits|bedingungen'.split(' ').map(function (w) { return [w.replace('|', ''), w.replace('|', '\u00ad')]; });
function schmal(h) { SILBE.forEach(function (w) { h = h.split(w[0]).join(w[1]); }); return h; }
function de(t, c) { return '<b lang="de"' + (c ? ' class="' + c + '"' : '') + '>' + esc(t) + '</b>'; }
function satz(n) { return n === 0 ? '제목' : n; }
function saetze(L) { return '문장 ' + L.map(function (n) { return '<a>' + satz(n) + '</a>'; }).join(' · '); }
function bsp(L) { return (L || []).map(function (y) { return '<p class="bs"><span lang="de">' + esc(y[0]) + '</span><s>' + mixk(y[1]) + '</s></p>'; }).join(''); }
function mixk(t) { return esc(t).replace(/’(?=[가-힣])/g, '’\u2060'); }
/* 표현에서 전치사, 동사에서 전철의 색을 달리한다 */
function mitP(t, p) { var L = t.split(' '), i = L.length - 1; while (i >= 0 && L[i] !== p) i--; return L.map(function (w, j) { return p && j === i ? '<u>' + esc(w) + '</u>' : esc(w); }).join(' '); }
function mitV(t, v) { var L = t.split(' '), i = L.length - 1; while (i > 0 && L[i].toLowerCase().indexOf(v) !== 0) i--; return L.map(function (y, j) { return j === i && y.toLowerCase().indexOf(v) === 0 ? '<u>' + esc(y.slice(0, v.length)) + '</u>' + esc(y.slice(v.length)) : esc(y); }).join(' '); }

var AB = {
  text: { t: '본문', f: 'var(--akz)' },
  kern: { t: '핵심 낱말', f: 'var(--k)', u: '동의어 · 반의어 · 뉘앙스 차이' },
  vor: { t: '분리동사와 전철', f: 'var(--v)', u: '전철의 뜻 · 다른 전철이 붙었을 때' },
  komb: { t: '전치사 결합', f: 'var(--p)', u: '전치사의 뜻 · 다른 전치사와 비교' },
  nvv: { t: '명사 + 동사 (NVV)', f: 'var(--n)', u: '한 낱말 동사와의 차이 · 다른 전치사 · 동사와 비교' },
  gram: { t: '문법 · 표현', f: 'var(--g)', u: '본문에 나온 순서' },
  luecken: { t: '빈칸 정답과 해설', f: 'var(--l)', u: 'Text의 빈칸' }
};
var KURZ = { kern: '핵심 낱말', vor: '분리동사', komb: '전치사 결합', nvv: 'NVV', gram: '문법 · 표현', luecken: '빈칸' };
var REIHE = ['luecken', 'kern', 'vor', 'komb', 'nvv', 'gram'];

/* ---------- 내용 → 묶음(쪽 사이에서 나뉘지 않는 덩어리) ---------- */
function text(k) {
  var B = [];
  B.push({ h: '<div class="leg"><span class="mk">핵심 낱말</span><span class="mg">문법</span><span class="mn">낱말</span><span class="fv">분리전철</span><span class="fb">전치사 결합 · NVV</span>' + (k.luecken ? '<span class="lu"><sup>1</sup>빈칸 정답</span>' : '') + '</div>', s: 'text', mit: 1 });
  k.abs.forEach(function (P, j) {
    P.forEach(function (n, i) {
      /* 이어진 조각은 한 상자에 넣는다. 따로 두면 zurück|kehren 사이가 벌어져 두 낱말로 보인다 */
      var h = '', lauf = '', S = k.saetze[n] || [];
      S.forEach(function (x, j) {
        var t = x[0], z = '', w = S[j + 1];
        if (x[1] && (!w || w[1] !== x[1])) { var m = /[,.;:!?]+$/.exec(t); if (m) { z = m[0]; t = t.slice(0, -z.length); } }
        t = esc(t);
        if (x[2] && t) t = '<span class="f' + x[2] + '">' + t + '</span>';
        if (x[3]) t = '<span class="lu">' + (j && S[j - 1][3] === x[3] ? '' : '<sup>' + x[3] + '</sup>') + t + '</span>';
        if (!x[1]) { h += t; return; }
        lauf += t;
        if (!w || w[1] !== x[1]) { h += (lauf ? '<span class="m' + x[1] + '">' + lauf + '</span>' : '') + z; lauf = ''; }
      });
      B.push({ h: '<div class="st' + (i || !j ? '' : ' ab') + '"><i>' + n + '</i><p lang="de">' + h + '</p></div>', s: 'text' });
    });
  });
  return B;
}
function ueb(q, k, n) { var a = AB[q]; return { h: '<div class="ueb" style="--f:' + a.f + '"><h2>' + a.t + '</h2><b>' + n + '</b><span>' + a.u + '</span></div>', s: q, mit: 1, id: k.id + '-' + q, kopf: 1 }; }
var CAP = { kern: '<div class="cap"><span>낱말</span><span>동의어</span><span>뉘앙스 차이</span></div>' }; /* 쪽마다 맨 위에 되풀이하는 칸 이름 */
function kern(k) {
  var B = [{ h: CAP.kern, s: 'kern', mit: 1, cap: 1 }], a = '';
  k.kern.forEach(function (e, i) {
    if (e.a !== a) { a = e.a; B.push({ h: '<div class="grp" style="--f:var(--k)">' + esc(a) + '<span>' + k.kern.filter(function (y) { return y.a === a; }).length + '</span></div>', s: 'kern', mit: 1, dehn: i ? 1 : 0 }); var erst = 1; }
    B.push({ s: 'kern', id: k.id + '-kern-' + i, dehn: 1, h: '<div class="ek' + (erst ? '' : ' lini') + '" style="--f:var(--k)"><div><p class="wo" lang="de">' + esc(e.w) + '</p><p class="an">' + saetze([e.n]) + (e.t && e.t !== e.w ? ' · <span lang="de">' + esc(e.t) + '</span>' : '') + '</p><p class="si">' + mix(e.s) + '</p>' + bsp(e.e) +
      (e.g.length ? '<p class="ge"><i>반의어</i>' + e.g.map(function (y) { return de(y[0]) + ' ' + esc(y[1]); }).join(', ') + '</p>' : '') + '</div><div>' +
      e.y.map(function (y) { return '<div class="sy"><p>' + de(y[0]) + mix(y[1]) + '</p>' + bsp(y[2]) + '</div>'; }).join('') + '</div>' +
      (e.u ? '<div class="nu">' + schmal(mix(e.u)) + e.x.map(function (y) { return '<p class="fa"><span class="x" lang="de">' + esc(y[0]) + '</span><span class="o" lang="de">' + esc(y[1]) + '</span></p>'; }).join('') + '</div>' : '') + '</div>' });
    erst = 0;
  });
  return B;
}
function vor(k) {
  var B = [], L = k.vor.map(function (e, i) {
    var ein = e.r.length && e.r.every(function (z) { return z[0] === e.v; });
    return '<div class="vo" id="' + k.id + '-vor-' + i + '" style="--f:var(--v)"><p class="wo" lang="de">' + mitV(e.verb, e.v) + '</p><p class="an">' + (e.ins ? '비분리동사' : '분리동사') + ' · ' + saetze(e.n) + '</p><p class="si s">' + esc(e.ko) + '</p>' +
      (e.ba === '-' ? '' : '<p class="fo"><b lang="de"><u>' + esc(e.v) + '-</u></b>' + (e.gef ? ' <em>' + esc(e.gef) + '</em>' : '') + ' <b lang="de">+ ' + esc(e.ba) + '</b>' + (e.bs ? ' ' + esc(e.bs) : '') + '</p>') +
      '<p class="sm"><b lang="de"><u>' + esc(e.v) + '-</u></b> ' + mix(e.sinn) + (e.mehr ? ' ' + mix(e.mehr) : '') + '</p>' + e.z.map(function (z) { return '<p class="tx">' + mix(z) + '</p>'; }).join('') +
      (e.r.length ? '<p class="an" style="margin:1.4mm 0 0;font-weight:700;color:var(--f)">' + (ein ? '같은 전철이 붙은 동사' : '다른 전철이 붙으면') + '</p><div class="ta v3" style="margin-top:.2mm">' + e.r.map(function (z) { return '<b lang="de">' + mitV(z[2], z[0]) + '</b><i>' + esc(z[1]) + (z[4] ? (z[1] ? ' · ' : '') + '비분리' : '') + '</i><span>' + esc(z[3]) + '</span>'; }).join('') + '</div>' : '') + '</div>';
  });
  for (var i = 0; i < L.length; i += 2) B.push({ s: 'vor', dehn: 1, ids: [k.id + '-vor-' + i, k.id + '-vor-' + (i + 1)], h: '<div class="zw' + (i ? '' : ' ob') + '">' + L[i] + (L[i + 1] || '') + '</div>' });
  return B;
}
function hinweis(L, n) { return L.map(function (y) { return '<p class="hi">' + (n.length > 1 ? '문장 ' + satz(y[0]) + ': ' : '') + mix(y[1]) + '</p>'; }).join(''); }
function komb(k) {
  return k.komb.map(function (e, i) {
    var y = e.y, vorn = y[1].split(' ')[0] === y[3];
    return { s: 'komb', dehn: 1, id: k.id + '-komb-' + i, h: '<div class="ei' + (i ? ' lini' : '') + '" style="--f:var(--p)"><div><p class="wo" lang="de">' + mitP(y[1], y[3]) + (y[4] ? '<em>' + esc(y[4]) + '</em>' : '') + '</p><p class="an">' + esc(y[2]) + ' · ' + saetze(e.n) + '</p><p class="be">' + esc(y[7]) + '</p>' +
      (y[8] ? '<p class="bs"><span lang="de">' + esc(y[8]) + '</span></p>' : '') + '<p class="tx">' + (y[5] ? '<b class="gf">' + esc(y[5]) + '</b>' : '') + mix(y[6]) + '</p>' + hinweis(e.h, e.n) + '</div><div>' +
      y[9].map(function (z) { return '<div class="vg"><div><b lang="de">' + mitP(z[0], z[1]) + '</b>' + (z[2] ? '<em>' + esc(z[2]) + '</em>' : '') + '<small>' + esc(z[3]) + '</small></div><div>' + esc(z[4]) + (z[5] ? '<small><span lang="de">' + esc(z[5]) + '</span></small>' : '') + '</div></div>'; }).join('') +
      (y[10] ? '<p class="rg"><i>고르는 법</i>' + mix(y[10]) + '</p>' : '') + '</div></div>' };
  });
}
function nvv(k) {
  return k.nvv.map(function (e, i) {
    var y = e.y;
    return { s: 'nvv', dehn: 1, id: k.id + '-nvv-' + i, h: '<div class="ei' + (i ? ' lini' : '') + '" style="--f:var(--n)"><div><p class="wo" lang="de">' + esc(y[1]) + '</p><p class="an">' + saetze(e.n) + '</p><p class="be">' + esc(y[2]) + '</p>' + (y[3] ? '<p class="ei1">한 낱말로 ' + de(y[3]) + '</p>' : '') + '<p class="tx">' + mix(y[4]) + '</p>' + hinweis(e.h, e.n) + '</div><div>' +
      y[5].map(function (z) { return '<div class="vg nv"><b lang="de">' + esc(z[0]) + '</b><div>' + esc(z[1]) + '</div></div>'; }).join('') + (y[6] ? '<p class="rg"><i>고르는 법</i>' + mix(y[6]) + '</p>' : '') + '</div></div>' };
  });
}
function gram(k) {
  var n0 = null;
  return k.gram.map(function (e, i) {
    var neu = e.n !== n0; n0 = e.n;
    return { s: 'gram', n: satz(e.n), h: '<div class="gr' + (neu ? i ? ' neu' : ' neu vor' : '') + '"><i>' + (neu ? satz(e.n) : '') + '</i><b lang="de">' + esc(e.w) + (e.b ? '<small>' + esc(e.b) + '</small>' : '') + '</b><div>' + mix(e.s) + bsp(e.e) + '</div></div>' };
  });
}
function luecken(k) {
  return k.luecken.map(function (e) {
    return { s: 'luecken', dehn: 1, h: '<div class="lk" style="--f:var(--l)"><i>' + e.g + '</i><b lang="de">' + esc(e.w) + '</b><div>' + mix(e.s) + '<span class="an2">문장 ' + satz(e.n) + '</span><small>' + e.o.map(function (o) { return '<span lang="de">' + o[0] + ') ' + esc(o[1]) + '</span>'; }).join('') + '</small></div></div>' };
  });
}
var BAU = { kern: kern, vor: vor, komb: komb, nvv: nvv, gram: gram, luecken: luecken };

/* ---------- 쪽 ---------- */
var mess;
function seite(cls) { var s = document.createElement('section'); s.className = 'seite' + (cls ? ' ' + cls : ''); document.body.appendChild(s); SEITEN.push(s); return s; }
function kopf(s, k, q) {
  var a = AB[q];
  s.insertAdjacentHTML('beforeend', '<div class="kopf"><b>' + esc(D.kurz) + ' · ' + esc(k.no) + '</b><span lang="de">' + esc(k.titel) + '</span>' + (a ? '<span class="r" style="--f:' + a.f + '"><i></i>' + a.t + '</span>' : '') + '</div>');
}
function fuss(s) {
  var eins = D.einzeln && SEITEN.length === 1;
  s.insertAdjacentHTML('beforeend', '<div class="fuss"><span>' + (eins ? '<img src="logo.png" alt=""><b lang="de">Sophia Deutsch Akademie</b>' : '수업 노트 · ' + esc(D.titel)) + '</span><b>' + SEITEN.length + (D.einzeln ? '<small> / <i class="alle"></i></small>' : '') + '</b></div>');
}
/* 덩어리를 차례로 쪽에 담는다. mit = 다음 덩어리와 붙어 있어야 하는 제목, dehn = 남은 자리를 나누어 가질 수 있는 덩어리 */
function setze(B, neu) {
  var L = B.map(function (b) { var d = document.createElement('div'); d.className = 'bl' + (b.c ? ' ' + b.c : ''); d.innerHTML = b.h; if (b.id) d.id = b.id; mess.appendChild(d); return d; });
  var H = L.map(function (d) { return d.getBoundingClientRect().height; });
  var s = null, box, y = 0, da = [];
  function fertig(letzte) {
    if (!s) return;
    var rest = HOEHE - y, z = da.filter(function (i, j) { return j && B[i].dehn && !B[i].kopf && !(B[i - 1] && B[i - 1].mit); });
    if (!letzte && z.length && rest > 0) { var je = Math.min(rest / z.length, 5 * MM); z.forEach(function (i) { L[i].style.paddingTop = je + 'px'; }); }
    if (box.scrollHeight > Math.ceil(HOEHE) + 1) PROB.push(['zu hoch', SEITEN.length, box.scrollHeight - HOEHE]);
  }
  for (var i = 0; i < B.length; i++) {
    var need = H[i], j = i; while (B[j].mit && j + 1 < B.length) { j++; need += H[j]; }
    if (!s || y + need > HOEHE) { fertig(0); s = neu(B[i]); box = document.createElement('div'); box.className = 'satz'; s.appendChild(box); y = 0; da = []; }
    if (!da.length && CAP[B[i].s] && !B[i].kopf && !B[i].cap) { var c = document.createElement('div'); c.className = 'bl erst'; c.innerHTML = CAP[B[i].s]; box.appendChild(c); y += c.getBoundingClientRect().height; }
    else if (!da.length) L[i].classList.add('erst');
    if (!da.length && B[i].s === 'gram') { var g = L[i].querySelector('.gr>i'); if (g && !g.textContent) g.textContent = B[i].n; }
    box.appendChild(L[i]);
    y += da.length ? H[i] : L[i].getBoundingClientRect().height;
    da.push(i);
    if (B[i].id) ORT[B[i].id] = SEITEN.length;
    (B[i].ids || []).forEach(function (q) { ORT[q] = SEITEN.length; });
  }
  fertig(1);
}
function kapitel(k) {
  var Q = REIHE.filter(function (q) { return k[q] && k[q].length; }), B = [];
  B.push({ s: 'text', id: k.id, mit: 1, h: '<div class="anf"><div class="z' + (k.unter ? ' o' : '') + '"><span class="no">' + esc(k.no) + '</span><div class="t"><h1 lang="de">' + esc(k.titel) + '</h1>' + (k.unter ? /[가-힣]/.test(k.unter) ? '<p class="u k">' + mix(k.unter) + '</p>' : '<p class="u" lang="de">' + esc(k.unter) + '</p>' : '') + '</div></div><div class="zahl">' +
    Q.map(function (q) { return '<a href="#' + k.id + '-' + q + '" style="--f:' + AB[q].f + '"><b>' + k[q].length + '<small data-z="' + k.id + '-' + q + '"></small></b>' + KURZ[q] + '</a>'; }).join('') + '</div></div>' });
  B = B.concat(text(k));
  /* 본문의 마지막 한두 문장만 다음 쪽으로 넘어가면 문장 사이를 조금 좁혀 같은 쪽에 담는다 */
  var h = B.reduce(function (z, b) { var d = document.createElement('div'); d.className = 'bl'; d.innerHTML = b.h; mess.appendChild(d); z += d.getBoundingClientRect().height; d.remove(); return z; }, 0), rest = h % HOEHE;
  if (h > HOEHE && rest < 16 * MM) B.forEach(function (b) { b.c = 'knapp'; });
  Q.forEach(function (q) { B.push(ueb(q, k, k[q].length)); B = B.concat(BAU[q](k)); });
  setze(B, function (b) { var s = seite(); if (b.id !== k.id) kopf(s, k, b.s); fuss(s); return s; });
  OUT.push({ t: k.no + '  ' + k.titel, s: ORT[k.id], k: Q.map(function (q) { return { t: AB[q].t, s: ORT[k.id + '-' + q] }; }) });
}
/* 챕터 하나짜리 PDF: 표지와 차례 없이 첫 쪽 위를 과정 색으로 칠한다. 색 칸의 높이는 제목이 끝나는 자리까지 */
function einzeln() {
  var s = SEITEN[0], r = $('.anf .z', s).getBoundingClientRect(), o = s.getBoundingClientRect();
  s.insertAdjacentHTML('afterbegin', '<div class="band" style="height:' + (r.bottom - o.top + 7.5 * MM) + 'px"></div><div class="bk"><b>수업 노트</b><span lang="de">' + esc(D.titel) + '</span><i>선생님용</i></div>');
  document.querySelectorAll('.alle').forEach(function (e) { e.textContent = SEITEN.length; });
}
function decke() {
  var s = seite('deck'), F = [['핵심 낱말', '동의어와 뉘앙스 차이', 'var(--k)'], ['분리동사', '전철의 뜻과 비교', 'var(--v)'], ['전치사 결합', '전치사의 뜻과 비교', 'var(--p)'], ['NVV', '한 낱말 동사와의 차이', '#5AA294'], ['문법 · 표현', '본문에 나온 순서대로', 'var(--g)']];
  if (D.zdz) F = [['빈칸 해설', '정답과 다른 보기', 'var(--l)'], ['핵심 낱말', '동의어, 뉘앙스', 'var(--k)'], ['분리동사', '전철의 뜻과 비교', 'var(--v)'], ['전치사 결합', '전치사의 뜻과 비교', 'var(--p)'], ['NVV', '한 낱말과의 차이', '#5AA294'], ['문법 · 표현', '본문에 나온 순서', 'var(--g)']];
  s.innerHTML = '<div class="fl"></div><div class="gr1">' + esc(D.zdz ? 'ZdZ' : D.gross) + '</div><div class="ob">선생님용</div><div class="ti"><b>수업 노트</b><span lang="de">' + esc(D.titel) + '</span><small>' + esc(D.unter) + '</small></div><div class="weiss"></div>' +
    '<div class="in" style="grid-template-columns:repeat(' + F.length + ',1fr)">' + F.map(function (f) { return '<div style="--f:' + f[2] + '"><b>' + f[0] + '</b>' + f[1] + '</div>'; }).join('') + '</div><div class="lo"><img src="logo.png" alt="">Sophia Deutsch Akademie<span>2026</span></div>';
}
function inhalt() {
  document.documentElement.style.setProperty('--tz', D.kap.length > 22 ? (D.zdz ? '1.2mm' : '1.42mm') : '1.8mm');
  var Q = REIHE.filter(function (q) { return D.kap.some(function (k) { return k[q] && k[q].length; }); }), sp = 'style="grid-template-columns:' + (D.zdz ? '10mm 1fr 10mm repeat(' + Q.length + ',12.4mm)' : '11mm 1fr 12mm repeat(' + Q.length + ',16mm)') + '"';
  var B = [{ h: '<h1>차례</h1>', mit: 1 }, { mit: 1, h: '<div class="it k" ' + sp + '><span></span><span></span><span class="s">쪽</span>' + Q.map(function (q) { return '<span class="s">' + KURZ[q].replace(' · 표현', '').replace('전치사 결합', '전치사').replace('핵심 낱말', '낱말') + '</span>'; }).join('') + '</div>' }];
  D.kap.forEach(function (k) {
    B.push({ h: '<div class="it" ' + sp + '><a class="no" href="#' + k.id + '">' + esc(k.no) + '</a><a class="nm" lang="de" href="#' + k.id + '">' + esc(k.titel) + '</a><a class="s h" href="#' + k.id + '" data-z="' + k.id + '"></a>' + Q.map(function (q) { return k[q] && k[q].length ? '<a class="s" href="#' + k.id + '-' + q + '" data-z="' + k.id + '-' + q + '"></a>' : '<span></span>'; }).join('') + '</div>' });
  });
  B.push({ id: 'z-reg', h: '<div class="it" ' + sp + '><span></span><a class="nm" style="font-family:Noto;font-size:10pt;font-weight:700" href="#reg-kern">찾아보기</a><a class="s h" href="#reg-kern" data-z="reg-kern"></a></div>' });
  B.push({ h: '<p class="hw">문장 번호는 선생님용 Explikation의 문장 번호와 같습니다. 본문에는 설명이 있는 말을 선생님용 화면과 같은 색으로 표시했습니다. 쪽 번호를 누르면 그 자리로 갑니다.</p>' });
  setze(B, function () { var s = seite('inh'); fuss(s); return s; });
}
/* ---------- 찾아보기 ---------- */
function reihe(L, sort) { /* [[보일 말, 덧말, id, 정렬], …] → 같은 말끼리 모은다 */
  var M = {};
  L.forEach(function (x) { var k = x[0] + '|' + x[1]; (M[k] = M[k] || { w: x[0], z: x[1], s: x[3], i: [] }).i.push(x[2]); });
  return Object.keys(M).map(function (k) { return M[k]; }).sort(function (a, b) { return a.s.localeCompare(b.s, 'de') || a.w.localeCompare(b.w, 'de'); });
}
function rz(m) { var da = {}; return '<div class="rz"><span lang="de">' + esc(m.w) + (m.z ? '<em>' + esc(m.z) + '</em>' : '') + '</span>' + '<span class="pg">' + m.i.filter(function (i) { var p = ORT[i]; if (da[p]) return false; return da[p] = 1; }).map(function (i) { return '<a href="#' + i + '">' + ORT[i] + '</a>'; }).join(', ') + '</span></div>'; }
function register() {
  var T = [
    { id: 'reg-kern', t: '찾아보기: 핵심 낱말', e: '가나다가 아니라 독일어 알파벳 순서입니다. 명사는 관사를 빼고 찾습니다.', f: 'var(--k)', g: [] },
    { id: 'reg-komb', t: '찾아보기: 전치사별 결합', e: '같은 전치사를 쓰는 말끼리 모았습니다.', f: 'var(--p)', g: [] },
    { id: 'reg-nvv', t: '찾아보기: NVV', e: '명사의 알파벳 순서입니다.', f: 'var(--n)', g: [] },
    { id: 'reg-vor', t: '찾아보기: 전철별 동사', e: '같은 전철이 붙은 동사끼리 모았습니다.', f: 'var(--v)', g: [] }
  ];
  T[0].e = '독일어 알파벳 순서이고, 명사는 관사를 빼고 찾습니다.';
  var K = [], P = {}, N = [], V = {};
  D.kap.forEach(function (k) {
    k.kern.forEach(function (e, i) { K.push([e.w, '', k.id + '-kern-' + i, e.w.replace(/^(der|die|das|ein|eine|einen|sich|etwas) /, '').replace(/^(sich|etwas) /, '')]); });
    k.komb.forEach(function (e, i) { var y = e.y, q = y[3] + '|' + y[4]; (P[q] = P[q] || []).push([y[1], '', k.id + '-komb-' + i, y[1].replace(/^sich /, '')]); });
    k.nvv.forEach(function (e, i) { var w = e.y[1], m = /[A-ZÄÖÜ][a-zäöüß]+/.exec(w); N.push([w, '', k.id + '-nvv-' + i, m ? m[0] : w]); });
    k.vor.forEach(function (e, i) { (V[e.v] = V[e.v] || []).push([e.verb, '', k.id + '-vor-' + i, e.verb.replace(/^(sich|etwas) /, '')]); });
  });
  function buch(L) { var g = [], a = ''; reihe(L).forEach(function (m) { var c = m.s.charAt(0).toUpperCase().replace('Ä', 'A').replace('Ö', 'O').replace('Ü', 'U'); if (c !== a) { a = c; g.push({ h: '<span lang="de">' + c + '</span>', z: [] }); } g[g.length - 1].z.push(m); }); return g; }
  T[0].g = buch(K); T[2].g = buch(N);
  T[1].g = Object.keys(P).sort(function (a, b) { return a.localeCompare(b, 'de'); }).map(function (q) { var x = q.split('|'); return { h: '<span lang="de">' + esc(x[0]) + '</span><small>' + esc(x[1]) + '</small>', z: reihe(P[q]) }; });
  T[3].g = Object.keys(V).sort(function (a, b) { return a.localeCompare(b, 'de'); }).map(function (q) { return { h: '<span lang="de">' + esc(q) + '-</span>', z: reihe(V[q]) }; });
  /* 세 단. 한 묶음의 마지막 쪽은 세 단의 높이를 맞추고, 남은 자리에 다음 묶음을 잇는다 */
  var o = { t: '찾아보기', s: 0, k: [] }, SP = 3, W = 60.5, s = null, box, y = 0;
  function neu() { s = seite('reg'); box = document.createElement('div'); box.className = 'satz'; s.appendChild(box); s.insertAdjacentHTML('beforeend', '<div class="kopf"><b>' + esc(D.kurz) + '</b><span>찾아보기</span></div>'); fuss(s); y = 0; }
  function block(h) { var d = document.createElement('div'); d.innerHTML = h; d = d.firstChild; d.style.cssText += ';position:absolute;left:0;right:0;top:' + y + 'px'; box.appendChild(d); y += d.getBoundingClientRect().height; return d; }
  function legen(E, von, H) { /* E ab von in drei Spalten der Höhe H. Gibt zurück, wie weit es reicht */
    var i = von, out = [];
    for (var c = 0; c < SP; c++) {
      var h = 0, L = [];
      while (i < E.length) {
        var e = E[i], hh = e.h - (L.length || !e.k ? 0 : e.p);
        if (h + hh + (e.k && E[i + 1] ? E[i + 1].h : 0) > H) break;
        h += hh; L.push(i); i++;
      }
      out.push(L);
    }
    return { bis: i, sp: out };
  }
  T.forEach(function (t, nr) {
    if (!t.g.length) return;
    var E = [];
    t.g.forEach(function (g) { ['<div class="rk" style="--f:' + t.f + '">' + g.h + '</div>'].concat(g.z.map(rz)).forEach(function (h, i) { var d = document.createElement('div'); d.innerHTML = h; d = d.firstChild; d.style.width = '55mm'; mess.appendChild(d); E.push({ d: d, k: !i }); }); });
    E.forEach(function (e) { e.h = e.d.getBoundingClientRect().height; e.p = e.k ? parseFloat(getComputedStyle(e.d).paddingTop) : 0; });
    if (!s || HOEHE - y < 48 * MM) neu();
    if (!nr) block('<h1 class="gt">찾아보기</h1>');
    var k = block('<div class="rh' + (y ? '' : ' oben') + (nr ? '' : ' oben') + '" id="' + t.id + '" style="--f:' + t.f + '"><h2>' + t.t.replace('찾아보기: ', '') + '</h2><span>' + t.e + '</span></div>');
    ORT[t.id] = SEITEN.length; if (!o.s) o.s = SEITEN.length; o.k.push({ t: t.t.replace('찾아보기: ', ''), s: SEITEN.length });
    var i = 0; y += 2.5 * MM;
    while (i < E.length) {
      var H = HOEHE - y, r = legen(E, i, H);
      if (r.bis === E.length) { /* der Rest passt: Spalten ausgleichen */
        var lo = 0, hi = H; while (hi - lo > 2) { var m = (lo + hi) / 2; if (legen(E, i, m).bis === E.length) hi = m; else lo = m; }
        H = hi; r = legen(E, i, H);
      }
      r.sp.forEach(function (L, c) {
        if (!L.length) return;
        var col = document.createElement('div'); col.className = 'sp'; col.style.cssText = 'left:' + c * W + 'mm;top:' + y + 'px'; box.appendChild(col);
        L.forEach(function (q, j) { var d = E[q].d; d.style.width = ''; if (!j && E[q].k) d.style.paddingTop = 0; col.appendChild(d); });
      });
      if (r.bis === i) { PROB.push(['찾아보기 막힘', t.id]); break; }
      i = r.bis; if (i < E.length) neu(); else y += H;
    }
  });
  OUT.push(o);
}
window.LOS = async function () {
  await document.fonts.ready; await Promise.all(['400 10pt Noto', '500 10pt Noto', '700 10pt Noto', '400 10pt Buch', '600 10pt Buch', '700 10pt Buch'].map(function (f) { return document.fonts.load(f, 'Aä가'); }));
  mess = document.createElement('div'); mess.className = 'mess'; document.body.appendChild(mess);
  if (D.eng) document.documentElement.classList.add('eng');
  if (D.einzeln) { document.documentElement.classList.add('einzeln'); kapitel(D.kap[0]); einzeln(); }
  else { decke(); inhalt(); D.kap.forEach(kapitel); register(); }
  document.querySelectorAll('[data-z]').forEach(function (e) { var p = ORT[e.dataset.z]; if (!p) { PROB.push(['쪽 없음', e.dataset.z]); return; } e.textContent = e.tagName === 'SMALL' ? p + '쪽' : p; });
  mess.remove();
  document.querySelectorAll('.satz').forEach(function (b, i) {
    var B = b.getBoundingClientRect();
    b.querySelectorAll('.bl > *, .bl .ei > *, .bl .vo, .bl .gr > *, .bl .vg > *, .sp').forEach(function (e) { var r = e.getBoundingClientRect(); if (r.right > B.right + 1 || r.bottom > B.bottom + 2 || e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).display !== 'inline') PROB.push(['넘침', i, e.className, e.textContent.slice(0, 40), Math.round(r.right - B.right), Math.round(r.bottom - B.bottom), e.scrollWidth - e.clientWidth]); });
  });
  return { n: SEITEN.length, out: OUT, prob: PROB, leer: [].map.call(document.querySelectorAll('.satz'), function (b, i) { var L = b.lastElementChild; return L ? Math.round((b.getBoundingClientRect().bottom - L.getBoundingClientRect().bottom) / MM) : 999; }) };
};
