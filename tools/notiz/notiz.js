'use strict';
/* 「수업 노트」의 쪽 모양: 문장(칸마다 직역) → 빈칸 · 문법 · 말뜻 → 견주는 낱말 → NVV · 전치사 · 분리동사. window.DATEN = {kap: [챕터, …], einzeln, titel, gross, kurz, unter} */
var MM = 96 / 25.4, D = window.DATEN, HOEHE = 256 * MM, SEITEN = [], ORT = {}, OUT = [], PROB = [], K, mess;
/* 줄이 나뉘면 안 되는 자리도 여기서 붙인다: an + 3격, 3|격, ~|하려고, (-|em), 앞말 · 뒷말, 앞말 – 뒷말 */
function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; })
    .replace(/ (?=[·–] )/g, '\u00a0').replace(/\+ (?=\d격)/g, '+\u00a0').replace(/(^|[^A-Za-zÄÖÜäöüß])([A-Za-zäöüß]{2,5}) (?=\+\u00a0\d)/g, '$1$2\u00a0').replace(/(\d|~)(?=[가-힣])/g, '$1\u2060').replace(/([( ]-)(?=[a-zäöüß])/g, '$1\u2060').replace(/(„[^„“]*)“/g, '$1\u2060“');
}
/* 양쪽 정렬에서 낱말 사이가 벌어지지 않게 열 글자 이상인 독일어 낱말에 나눌 자리를 넣는다. 자리는 Chrome의 독일어 하이픈 사전에서 얻는다:
   1px 너비의 상자에 넣으면 나눌 수 있는 자리마다 줄이 바뀐다. 사전이 없는 Chrome에서는 나누지 않는다. 앞뒤로 세 글자 이상 남기고, vorn = 2이면 um|setzen처럼 앞에 두 글자만 남겨도 된다 */
var TRENN = {}, TK;
function trenn(w, vorn) {
  vorn = vorn === 2 ? 2 : 3;
  if (TRENN[vorn + w]) return TRENN[vorn + w];
  if (!TK) { TK = document.createElement('p'); TK.lang = 'de'; TK.style.cssText = 'position:absolute;left:-400mm;top:0;width:1px;hyphens:auto;hyphenate-limit-chars:5 2 2;overflow-wrap:normal;text-align:left'; document.body.appendChild(TK); }
  TK.textContent = w;
  var n = TK.firstChild, r = document.createRange(), y = 0, o = '';
  for (var i = 0; i < w.length; i++) {
    r.setStart(n, i); r.setEnd(n, i + 1);
    var L = r.getClientRects(), t = L[L.length - 1].top;
    if (i && t > y + 3 && i >= vorn && w.length - i > 2) o += '\u00ad';
    y = t; o += w[i];
  }
  return TRENN[vorn + w] = o;
}
function silben(h, kurz) { return h.replace(kurz ? /[A-Za-zÄÖÜäöüß]{8,}/g : /[A-Za-zÄÖÜäöüß]{10,}/g, trenn); } /* 독일어뿐인 줄(kurz)은 낱말 사이만 벌어지므로 여덟 글자부터 나눈다 */
/* 줄이 ‘을’ ‘다’ 한 글자로 시작하지 않게 어절의 마지막 두 글자를 붙이고, 문단이 ‘니다.’만 남기고 끝나지 않게 마지막 세 글자를 붙인다 */
function ende(h) { return h.replace(/([가-힣])([가-힣])([가-힣][.!?]?)$/, '$1\u2060$2\u2060$3').replace(/([가-힣])(?=[가-힣](?![가-힣\u2060]))/g, '$1\u2060'); }
/* 한국어 글 속의 독일어 낱말은 세리프로. 뒤에 붙는 한 글자 조사(은 · 를 · 와)와는 줄이 나뉘지 않게 */
function mix(t, kurz) { return ende(esc(t).replace(/[A-Za-zÄÖÜäöüßéúíóáè][A-Za-zÄÖÜäöüßéúíóáè-]*(?:[ ][A-Za-zÄÖÜäöüßéúíóáè][A-Za-zÄÖÜäöüßéúíóáè-]*)*/g, function (w) { return '<span lang="de">' + silben(w, kurz) + '</span>'; }).replace(/(<\/span>|’)(?=[가-힣](?![가-힣]))/g, '$1\u2060').replace(/ \/ /g, '\u00a0/ ')); }
function glattes(w) { return w.toLowerCase().replace(/[^a-zäöüß]/g, '').replace(/ä/g, 'a').replace(/ö/g, 'o').replace(/ü/g, 'u').replace(/ß/g, 'ss'); }
var TRENNB = /^(auseinander|gegenüber|zusammen|entgegen|hinunter|herunter|zurück|heraus|herein|herauf|hervor|hinauf|hinaus|hinein|hinzu|herum|preis|wahr|voran|voraus|vorbei|weiter|wieder|bereit|fest|fort|nach|statt|teil|über|klar|leid|lieb|gern|nahe|weg|her|hin|los|mit|vor|auf|aus|bei|dar|ein|ab|an|um|zu|durch)(?=[a-zäöüß]{3})/;
var STARK = {};
('geb:gib,gab nehm:nimm,nahm,nomm seh:sieh,sah geh:ging,gang steh:stand,stund komm:kam zieh:zog brech:brich,brach,broch sprech:sprich,sprach,sproch treff:triff,traf,troff helf:hilf,half,holf werf:wirf,warf,worf werb:wirb,warb,worb sterb:stirb,starb,storb ess:iss,ass,gess les:lies,las halt:hielt,halt lass:liess fall:fiel fang:fing schlaf:schlief lauf:lief ruf:rief ' +
  'trag:trug fahr:fuhr schlag:schlug wachs:wuchs lad:lud schaff:schuf bleib:blieb schreib:schrieb treib:trieb scheid:schied schein:schien steig:stieg weis:wies greif:griff streit:stritt leid:litt schneid:schnitt reiss:riss beiss:biss schrei:schrie schweig:schwieg bring:bracht denk:dacht find:fand,fund bind:band,bund sing:sang,sung sink:sank,sunk kling:klang,klung ' +
  'spring:sprang,sprung trink:trank,trunk zwing:zwang,zwung beginn:begann,begonn gewinn:gewann,gewonn flieg:flog flieh:floh fliess:floss schliess:schloss geniess:genoss giess:goss verlier:verlor bieg:bog biet:bot lug:log heb:hob schieb:schob sitz:sass,sess wiss:weiss,wusst hab:hat,hast,hatt tu:tat,ta mog:mag,mocht schreck:schrick,schrak,schrock vergess:vergiss,vergass ' +
  'mess:miss,mass tret:tritt,trat empfehl:empfiehl,empfahl,empfohl befehl:befiehl,befahl,befohl stehl:stiehl,stahl,stohl gelt:gilt,galt,golt gescheh:geschieh,geschah rat:riet brenn:brannt kenn:kannt nenn:nannt renn:rannt wend:wandt wind:wand,wund streich:strich gleich:glich weich:wich schmelz:schmilz,schmolz bitt:bat,bet heiss:hiess lieg:lag stoss:stiess geling:gelang,gelung missling:misslang,misslung schwind:schwand,schwund trug:trog fress:friss,frass berg:birg,barg,borg werd:wird,wurd,word woll:will schiess:schoss riech:roch leih:lieh kriech:kroch pfeif:pfiff verderb:verdirb,verdarb,verdorb fecht:ficht,focht drill:droll quell:quill,quoll regel:regl zweifel:zweifl').split(' ').forEach(function (z) { z = z.split(':'); STARK[z[0]] = z[1].split(','); });
/* 묶음의 낱말 → [전철, 줄기, 명사인가] */
function staemme(W) {
  var S = [];
  W.forEach(function (w) { w.split(/[ ,()]+/).forEach(function (t) {
    if (/^(der|die|das|ein|eine|einen|sich|etwas|jemandem|jemanden|zu|auf|an|in|mit|von|für|über|um|aus|bei|nach|vor|haben|sein|machen|werden|\+|\d.*)?$/.test(t) && w !== t) return;
    var v = '', gross = /^[A-ZÄÖÜ]/.test(t), m = /n$/.test(t) ? TRENNB.exec(t) : null; if (m) { v = glattes(m[1]); t = t.slice(m[1].length); }
    t = glattes(t); t = t.length > 2 ? t.replace(/(en|n|e)$/, '') : t; if (t.length > 1) S.push([v, t, gross]);
  }); });
  return S;
}
function form(x, t) { /* x = 문장의 낱말, t = 줄기 */
  var ENDE = /^(e|en|est|st|t|et|te|ten|n|test|ene[nrsm]?|te[rsm])?$/, y = x.replace(/^(ge|zu)(?=[a-z]{2})/, ''); if (t.length < 3 && !STARK[t]) return x.indexOf(t) === 0 && ENDE.test(x.slice(t.length));
  var k = t.length > 4 ? t.slice(0, -1) : t, b = /^((?:be|er|ver|zer|ent|ge|unter|uber|wider|miss|hinter)?)(.+)$/.exec(t), st = STARK[t] ? ['', t] : STARK[b[2]] ? [b[1], b[2]] : null;
  if (x.indexOf(k) === 0 || y.indexOf(k) === 0 || t.length > 5 && x.indexOf(k) > 0) return true;
  var e = /^(.{2,})e([lr])$/.exec(t); if (e && x.indexOf(e[1] + e[2] + 'e') === 0) return true; /* edel → edlen, teuer → teure */
  return !!st && STARK[st[1]].some(function (f) { return [x, y].some(function (z) { return z.indexOf(st[0] + f) === 0 && ENDE.test(z.slice((st[0] + f).length)); }); });
}
function treffer(M, S) { /* 문장의 낱말 M 가운데 묶음의 낱말 S 인 것의 번호 */
  var R = {};
  S.forEach(function (s) {
    var X = M.map(function (w, i) { /* sprechen은 Sprachen을 찾지 않는다. etwas Peinliches, Intensivkurs, Glück과 glücklich은 찾는다 */
      var g = /^[A-ZÄÖÜ]/.test(w), fremd = g ? !s[2] && glattes(w).length < s[1].length + 4 && !/^(etwas|nichts|viel|wenig|alles)$/i.test(M[i - 1]) : s[2] && s[1].length < 5;
      return i && !/[.!?:–„]$/.test(M[i - 1]) && fremd ? '' : glattes(w);
    });
    var E = new RegExp(s[1] + '(e|en|n|s|es|er)?$'); /* Lohn → Mindestlohn */
    if (!s[0]) { X.forEach(function (x, i) { if (x && (form(x, s[1]) || s[2] && s[1].length > 3 && E.test(x))) R[i] = 1; }); return; }
    var weg = X.map(function (x, i) { return x === s[0] && (/[.,;:!?]$/.test(M[i]) || i === M.length - 1 || /^(und|oder|–)$/.test(M[i + 1])) ? i : -1; }).filter(function (i) { return i >= 0; });
    X.forEach(function (x, i) {
      if (x.indexOf(s[0]) === 0 && x.length > s[0].length + 1 && form(x.slice(s[0].length), s[1])) { R[i] = 1; return; }
      var j = weg.filter(function (j) { return j > i; })[0]; if (j != null && x && form(x, s[1])) R[i] = R[j] = 1;
    });
  });
  return Object.keys(R).map(Number);
}
/* 양쪽 정렬에서 유난히 벌어지는 줄을 줄인다. 어절 사이에서만 줄을 바꾸어도 거의 벌어지지 않으면 그렇게 하고, 아니면 글자 사이에서도 바꾼다.
   문단마다 가장 벌어진 줄을 재고, 눈에 띄게 벌어졌으면 자간을 0.3px 안에서 바꾸어 보고,
   그래도 벌어지면 여섯 글자부터 독일어 낱말을 나누어 본다. 독일어뿐인 짧은 줄이 끝까지 벌어지면 그 문단만 왼쪽에 맞춘다.
   벌어진 정도: 한국어가 있는 줄은 글자마다, 독일어뿐인 줄은 낱말 사이마다 더해지는 너비의 5분의 1(mm) */
var FLUSS = '.gl p,.tip,.gz .s,.tx p,.ah p,.t1 .ei';
function glatt(d) {
  [].slice.call(d.querySelectorAll(FLUSS)).forEach(function (p) {
    var K = p.parentElement.matches('.bs.um') ? p.parentElement : p, A = p.tagName === 'SPAN' ? K : p, cs = getComputedStyle(K), em = parseFloat(getComputedStyle(p).fontSize), N = [], n;
    if (p.getBoundingClientRect().height < em * 2.2 || getComputedStyle(p).textAlign !== 'justify') return;
    var W = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
    while (n = W.nextNode()) if (n.parentElement.closest(FLUSS) === p) N.push({ n: n, t: n.data, de: !!n.parentElement.closest('[lang=de]') });
    var haupt = p.matches('.st p'), rand = K.getBoundingClientRect().right - parseFloat(cs.paddingRight);
    var luecken = N.reduce(function (z, x) { return z + (x.de ? (x.t.match(/ /g) || []).length : 0); }, 0);
    function mass() { /* [가장 벌어진 줄, 한국어가 있는가, 줄 수] */
      var Z = [], r = document.createRange();
      N.forEach(function (x) { r.selectNodeContents(x.n); [].forEach.call(r.getClientRects(), function (c) {
        if (c.width < .5) return; var z = Z[Z.length - 1], m = (c.top + c.bottom) / 2;
        if (!z || m > z.b - 1 && c.left < z.r - 1) Z.push(z = { b: c.bottom, r: c.right, ko: 0, de: 0 });
        z.r = Math.max(z.r, c.right); z.b = Math.max(z.b, c.bottom); z[x.de ? 'de' : 'ko'] += c.width;
      }); });
      var a = 0, ko = Z.some(function (z) { return z.ko > em; }), dicht = luecken / Math.max(1, Z.reduce(function (s, z) { return s + z.de; }, 0));
      Z.slice(0, -1).forEach(function (z) { var f = Math.max(0, rand - z.r) / MM, k = z.ko > em, w = f / Math.max(1, z.de * dicht + (k ? z.ko / (.78 * em) : 0)) * (k ? 1 : .2); a = Math.max(a, w); });
      return [a, ko, Z.length];
    }
    A.style.textAlign = 'left';
    var bq = mass();
    if (bq[1]) { p.style.wordBreak = 'keep-all'; var g = mass(); if (g[0] <= .17 && g[2] <= bq[2]) { A.style.textAlign = ''; return; } p.style.wordBreak = ''; }
    var b = bq[0], best = 0, silbe = 0, L = haupt ? [-.1, .1, -.2, .2] : [-.1, .1, -.2, .2, -.3, .3];
    function versuche(si) { (si ? [0].concat(L) : L).forEach(function (v) { p.style.letterSpacing = v + 'px'; var m = mass(); if (m[0] < b * .9) { b = m[0]; best = v; silbe = si; } }); }
    if (b > .3) versuche(0);
    if (b > (haupt ? .5 : .42)) { /* 본문은 아주 긴 낱말만 */
      N.forEach(function (x) { if (x.de) x.n.data = x.t.replace(/\u00ad/g, '').replace(haupt ? /[A-Za-zÄÖÜäöüß]{14,}/g : /[A-Za-zÄÖÜäöüß]{6,}/g, function (w) { return trenn(w, haupt ? 3 : 2); }); });
      versuche(1);
      if (!silbe) N.forEach(function (x) { x.n.data = x.t; });
    }
    p.style.letterSpacing = best ? best + 'px' : '';
    A.style.textAlign = !bq[1] && !haupt && b > .55 ? 'left' : '';
  });
}
/* 줄이 정해지면 보이지 않는 붙임 표시(U+2060) · 나눔 표시(U+00AD) · 줄이 바뀌지 않는 빈칸(U+00A0)을 걷어 낸다. 남겨 두면 PDF에서 낱말을 찾거나 복사할 때 걸린다.
   줄 맨 앞의 덩어리만은 앞줄로 올라가지 않게 nowrap으로 묶고, 줄이 바뀐 자리의 나눔 표시(-)는 그대로 둔다 */
function rein(d) {
  var W = document.createTreeWalker(d, NodeFilter.SHOW_TEXT), L = [], n, r = document.createRange(), h0 = d.getBoundingClientRect().height;
  while (n = W.nextNode()) if (/[\u2060\u00ad\u00a0]/.test(n.data)) L.push(n);
  /* 옆 조각(zusammen|halten처럼 색이 다른 앞뒤)의 가장 가까운 글자 */
  function rand(n, s) {
    var w = document.createTreeWalker(d, NodeFilter.SHOW_TEXT); w.currentNode = n; var q = s < 0 ? w.previousNode() : w.nextNode(); if (!q || !q.data.length) return null;
    r.setStart(q, s < 0 ? q.data.length - 1 : 0); r.setEnd(q, s < 0 ? q.data.length : 1); var C = r.getClientRects(); return C.length ? C[C.length - 1] : null;
  }
  L.forEach(function (n) {
    var t = n.data, B = n.parentElement; while (getComputedStyle(B).display.indexOf('inline') === 0) B = B.parentElement;
    var c = getComputedStyle(B), x0 = B.getBoundingClientRect().left + parseFloat(c.paddingLeft), y0 = B.getBoundingClientRect().top + parseFloat(c.paddingTop) + parseFloat(c.fontSize) * .8, R = [], i, j, k;
    for (i = 0; i < t.length; i++) { if (/[\u2060\u00ad\s]/.test(t[i])) { R.push(null); continue; } r.setStart(n, i); r.setEnd(n, i + 1); var C = r.getClientRects(); R.push(C.length ? C[C.length - 1] : null); }
    function nach(i, s) { for (i += s; i >= 0 && i < t.length; i += s) if (R[i]) return i; return -1; }
    var F = document.createDocumentFragment(), o = '', fest = 0;
    function raus() { if (o) F.appendChild(document.createTextNode(o)); o = ''; }
    function zeichen(k) { /* 하나씩 옮긴다. 쓰인 나눔 표시만 남는다 */
      if (t[k] === '\u2060') return ''; if (t[k] === '\u00a0') return ' ';
      if (t[k] === '\u00ad') { var a = nach(k, -1), b = nach(k, 1), ra = a >= 0 ? R[a] : rand(n, -1), rb = b >= 0 ? R[b] : rand(n, 1); return ra && rb && rb.top > ra.top + 3 ? '\u00ad' : ''; }
      return t[k];
    }
    for (i = 0; i < t.length; i++) {
      if (!i && (t[0] === '\u2060' || t[0] === '\u00a0')) { /* 앞 조각(독일어 낱말)에 붙은 조사나 ‘+ 3격’: 그 낱말이 줄 맨 앞이면 붙임 표시를 남긴다 */
        var v = n.previousSibling, w = v && v.nodeType === 1 && v.lastChild && v.lastChild.nodeType === 3 ? v.lastChild : null, q = w ? w.data.replace(/[^ \u00a0-]*$/, '').length : 0;
        if (w && q < w.data.length) { r.setStart(w, q); r.setEnd(w, w.data.length); var e = r.getClientRects(), z = e[e.length - 1]; if (z && (e.length > 1 || z.left - x0 < 7 && z.top > y0)) { o += t[0]; fest = 1; continue; } }
        o += zeichen(0); continue;
      }
      if (R[i] && (fest || R[i].left - x0 < 1.5 && R[i].top > y0)) { /* 줄 맨 앞 */
        fest = 0;
        if (/^[^\s가-힣\u00a0]*\u2060$/.test(t.slice(i))) { o += t.slice(i).replace(/\u00ad/g, ''); break; } /* -|em처럼 다음 조각에 붙은 것 */
        for (j = i, k = i; j + 1 < t.length; j++) {
          var a = t[j], b = t[j + 1];
          if (b === ' ' || R[b === '\u2060' || b === '\u00a0' ? nach(j + 1, 1) : j + 1] === undefined) break;
          if (/[가-힣]/.test(a) && /[가-힣A-Za-z(‘“„]/.test(b)) break;
          var y = nach(j, 1); if (y < 0 || R[y].top > R[i].top + 3) break;
          if (b === '\u2060' || b === '\u00a0') k = j + 2;
        }
        if (k > i) { raus(); var s = document.createElement('span'); s.style.whiteSpace = 'nowrap'; for (j = i; j <= k && j < t.length; j++) o += zeichen(j); s.textContent = o; o = ''; F.appendChild(s); i = k; continue; }
      }
      o += zeichen(i);
    }
    raus(); n.parentNode.replaceChild(F, n);
  });
  if (Math.abs(d.getBoundingClientRect().height - h0) > 1) PROB.push(['줄이 바뀜', d.textContent.slice(0, 60)]);
}

/* ---------- 덩어리 ---------- */
function el(h, c) { var d = document.createElement('div'); d.className = 'bl' + (c ? ' ' + c : ''); d.innerHTML = h; return d; }
function mal(L, f) { return L.map(f).join(''); }
function nr(n) { return +n === 0 ? '제목' : String(n); }
function wo(n) { return +n === 0 ? '제목' : '문장 ' + n; }
/* 예문에서 그 말만 굵게. 표현은 전치사와 sich, haben · machen도 함께 */
var ZU = { zum: 'zu', zur: 'zu', im: 'in', ins: 'in', am: 'an', ans: 'an', beim: 'bei', vom: 'von', ums: 'um', furs: 'fur', aufs: 'auf', ubers: 'uber', durchs: 'durch', vors: 'vor', vorm: 'vor', unterm: 'unter', unters: 'unter', hinterm: 'hinter', hinters: 'hinter' }, GRUND = { 'fällt': 'fallen', geht: 'gehen', kommt: 'kommen', liegt: 'liegen', steht: 'stehen', hat: 'haben' }, ART = /^(der|die|das|den|dem|des|ein|eine|einen|einem|einer|eines|keine|kein)$/i;
function staemmeAlle(t) { var v = '', gross = /^[A-ZÄÖÜ]/.test(t), m = /n$/.test(t) ? TRENNB.exec(t) : null; if (m) { v = glattes(m[1]); t = t.slice(m[1].length); } t = glattes(t); t = t.length > 2 ? t.replace(/(en|n|e)$/, '') : t; return [[v, t, gross]]; }
var SEIN = /^(bin|bist|ist|sind|seid|sei|seien|war|warst|waren|wart|ware|warest|gewesen|sein)$/;
function getrennt(G, t) { /* 전철 목록에 없는 분리동사: hört … auf zu, steckt … dahinter, kaputtgemacht, sicherzugehen */
  t = glattes(t); if (!/n$/.test(t)) return null;
  for (var p = t.length - 3; p > 1; p--) {
    var v = t.slice(0, p), s = t.slice(p).replace(/(en|n)$/, ''), R = null; if (s.length < 2) continue;
    G.forEach(function (x, i) { if (R) return; if (x.indexOf(v) === 0 && x.length > p + 1 && form(x.slice(p), s)) R = [i]; else if (x === v) for (var j = 0; j < i; j++) if (G[j] && form(G[j], s)) { R = [j, i]; break; } });
    if (R) return R;
  }
  return null;
}
function genau(G, t, L) { /* 여러 자리 가운데 맞는 것만: schlagen은 schlafen이 아니고, 떨어진 전철은 바로 앞의 동사와 짝이다 */
  if (L.length < 2) return L; var s = staemmeAlle(t)[0], v = s[0], j = v ? L.filter(function (i) { return G[i] === v; })[0] : null;
  if (j != null) { var i = L.filter(function (i) { return i < j; }).pop(); return i == null ? [j] : [i, j]; }
  var X = L.filter(function (i) { return G[i].indexOf(s[1]) >= 0; }); return X.length ? X : L;
}
function fettStellen(M, w) {
  var T = w.replace(/ \+ \d격$/, '').replace(/^(der|die|das) /, '').split(' '), R = {}, G = M.map(glattes), U = T.map(glattes);
  /* 말이 그대로 이어져 나오면 그 자리만: eines Tages, zum einen, keine Sorge */
  if (T.length > 1) for (var a = 0; a + U.length <= G.length; a++) if (U.every(function (u, j) { return G[a + j] === u; })) { U.forEach(function (u, j) { R[a + j] = 1; }); return R; }
  var VOR = [];
  T.forEach(function (t, ti) {
    if (ART.test(t) && T.length > 1) return;
    if (t === 'sein') { G.forEach(function (g, i) { if (SEIN.test(g)) R[i] = 1; }); return; }
    if (/^(der|die|das)selbe$/.test(t)) { G.forEach(function (g, i) { if (/selbe[nrs]?$/.test(g)) R[i] = 1; }); return; }
    if (/^(sich|mich|zu|auf|an|in|mit|von|für|über|um|aus|bei|nach|vor|gegen|unter|durch|wegen|noch|wie|immer|zum|zur|einen|anderen)$/.test(t)) {
      var q = glattes(ZU[t] || t), da = new RegExp('^(da|dar|wo|wor)' + q + '$');
      var F = []; G.forEach(function (g, i) { g = ZU[g] || g; if (g === q || t !== 'sich' && da.test(g) || t === 'sich' && /^(mich|mir|dich|dir|uns|euch|sich)$/.test(g)) F.push(i); });
      if (t === 'sich') F = F.slice(0, 1); else if (F.length > 1) { VOR.push([ti, F]); return; } /* 둘 이상이면 아래에서 고른다 */
      F.forEach(function (i) { R[i] = 1; }); return;
    }
    t = GRUND[t] || t; var L = treffer(M, staemmeAlle(t)); if (!L.length) L = getrennt(G, t) || []; if (!L.length && TRENNB.test(t)) L = treffer(M, [['', glattes(t).replace(/(en|n|e)$/, ''), false]]); /* einigen은 ein|igen이 아니다 */ L = genau(G, t, L); L.forEach(function (i) { R[i] = 1; });
  });
  /* zu Fuß, in Stücke: 바로 뒤에 그 명사가 오는 전치사만. Ich gehe zu Fuß zum Supermarkt에서 zum은 아니다 */
  VOR.forEach(function (v) { var n = T.slice(v[0] + 1).filter(function (t) { return !ART.test(t); })[0], N = n ? treffer(M, staemmeAlle(n)) : [], F = v[1].filter(function (i) { return N.some(function (j) { return j > i && j - i < 4; }); }); (F.length ? F.slice(-1) : v[1]).forEach(function (i) { R[i] = 1; }); });
  if (T.length > 1) M.forEach(function (x, i) { if (!R[i] && ART.test(x.replace(/[^A-Za-zÄÖÜäöüß]/g, '')) && R[i - 1] && R[i + 1] && /^[A-ZÄÖÜ]/.test(M[i + 1])) R[i] = 1; });
  return R;
}
function fett(d, w) {
  var M = d.split(' '), R = fettStellen(M, w);
  return M.map(function (x, i) { if (!R[i]) return esc(x); var m = /^([^A-Za-zÄÖÜäöüß]*)(.*?)([^A-Za-zÄÖÜäöüß]*)$/.exec(x); return esc(m[1]) + '<b>' + esc(m[2]) + '</b>' + esc(m[3]); }).join(' ').replace(/<\/b> <b>/g, ' ');
}
/* 문장의 글자마다 표시: k 견주는 낱말 > x 결합과 분리동사 > g 설명이 있는 말. 여러 낱말로 적힌 자리(mache ich mir … Gedanken)에서는 견주는 낱말(der Gedanke)만 k */
function zeichne(s) {
  var c = [], l = [], G = { k: 3, x: 2, g: 1 };
  function setz(a, b, z) { while (a < b && /[^A-Za-zÄÖÜäöüßéèà0-9]/.test(s.d[a])) a++; while (b > a && /[^A-Za-zÄÖÜäöüßéèà0-9]/.test(s.d[b - 1])) b--; for (var i = a; i < b; i++) if (!c[i] || G[c[i]] < G[z]) c[i] = z; }
  s.m.forEach(function (m) { /* m = [자리들, 표시, 낱말] */
    if (m[1] !== 'k') { m[0].forEach(function (r) { setz(r[0], r[1], m[1]); }); return; }
    var T = []; m[0].forEach(function (r) { var re = /\S+/g, q, t = s.d.slice(r[0], r[1]); while (q = re.exec(t)) T.push([r[0] + q.index, r[0] + q.index + q[0].length, q[0]]); });
    var R = T.length > 1 ? Object.keys(fettStellen(T.map(function (y) { return y[2]; }), m[2])).map(Number) : []; /* 낱말 하나이거나 찾지 못하면 그 자리 모두 */
    if (!R.length) { m[0].forEach(function (r) { setz(r[0], r[1], 'k'); }); return; }
    R.forEach(function (i) { setz(T[i][0], T[i][1], 'k'); if (R.indexOf(i + 1) >= 0 && T[i + 1][0] === T[i][1] + 1) setz(T[i][0], T[i + 1][1], 'k'); });
  });
  (s.g || []).forEach(function (g) { for (var i = g[1]; i < g[2]; i++) l[i] = g[0]; });
  return [c, l];
}
function stuecke(s, C, a, b, f) { /* a부터 b까지를 표시가 같은 조각으로 */
  var h = '', c = C[0], l = C[1], i = a;
  while (i < b) { var j = i; while (j < b && c[j] === c[i] && l[j] === l[i]) j++; var x = f(esc(s.d.slice(i, j))); if (c[i]) x = '<i class="m' + c[i] + '">' + x + '</i>'; if (l[i]) x = (l[i - 1] === l[i] && i > a ? '' : '<u class="lu">' + l[i] + '</u>') + '<u class="lx">' + x + '</u>'; h += x; i = j; }
  return h;
}
function glosse(t) { return esc(t).replace(/\[(.+?)\]/g, '<s>$1</s>'); }
function satz(n) {
  var s = K.saetze[n], C = zeichne(s), p = 0;
  return '<div class="sz"><b class="nr' + (+n === 0 ? ' ti0' : '') + '">' + nr(n) + '</b><div><div class="il">' + s.c.map(function (t, i) { var h = stuecke(s, C, p, p + t.length, function (x) { return x; }); p += t.length + 1; return '<span class="ch"><b lang="de">' + h + '</b><small>' + glosse(s.l[i]) + '</small></span>'; }).join(' ') + '</div><p class="ue">' + ende(esc(s.k)) + '</p></div></div>';
}
function fliess(n) { var s = K.saetze[n]; return stuecke(s, zeichne(s), 0, s.d.length, silben); }
var ARTEN = { K: '낱말', N: 'NVV', P: '전치사', V: '분리동사' };
function wort(z, a) { /* 전철과 전치사는 색을 달리한다 */
  var w = z.w.replace(/ \+ \d격$/, ''), L = w.split(' ');
  if (a === 'V') { var i = L.length - 1; while (i > 0 && L[i].toLowerCase().indexOf(z.x[0]) !== 0) i--; return L.map(function (y, j) { return j === i && y.toLowerCase().indexOf(z.x[0]) === 0 ? '<u>' + esc(y.slice(0, z.x[0].length)) + '</u>' + esc(y.slice(z.x[0].length)) : esc(y); }).join(' '); }
  if (a === 'P' && z.x[0]) { var j = L.lastIndexOf(z.x[0]); return L.map(function (y, i) { return i === j ? '<u>' + esc(y) + '</u>' : esc(y); }).join(' '); }
  return esc(w);
}
function karte(g, z, kurz) {
  if (kurz) return g.a === 'K' ? '<div class="kt"><p class="wz"><b class="w">' + wort(z, g.a) + '</b></p><p class="t">' + mix(z.t) + '</p></div>' : '<div class="kt"><p class="wz"><b class="w">' + wort(z, g.a) + '</b><span class="m">' + esc(z.m) + '</span></p></div>';
  var tag = g.a === 'V' ? z.x[1] : g.a === 'P' ? (z.x[1] + ' ' + z.x[2]).trim() : '', N = [g.a === 'V' && z.x[2] ? '떼지 않음' : '', tag.indexOf('전치사 없이') === 0 && z.n === '전치사 없이' ? '' : z.n].filter(Boolean).join(', '), n = N ? mix(N) : '', ant = z.ant ? '반의어 <b>' + esc(z.ant[0]) + '</b> ' + esc(z.ant[1]) : '', breit = g.z.length !== 3 || g.a !== 'K';
  return '<div class="kt' + (z.ist ? ' ist' : '') + '"><p class="wz"><b class="w">' + wort(z, g.a) + '</b>' + (tag ? '<span class="tag">' + esc(tag) + '</span>' : '') + '</p><p class="m">' + ende(esc(z.m)) + '</p><p class="t">' + mix(z.t) + (breit && n ? ' <span class="n">' + n + '</span>' : '') + '</p><p class="n">' + (breit ? ant : [n, ant].filter(Boolean).join('<br>')) + '</p><div><p class="d" lang="de">' + fett(z.d, z.w) + '</p><p class="k">' + ende(esc(z.k)) + '</p></div></div>';
}
function titel(g) { return '<h3' + (g.a === 'K' ? '' : ' class="la"') + '>' + g.t.split(', ').map(function (t) { return '<span>' + silben(esc(t)) + '</span>'; }).join('') + '</h3>' + (g.m ? '<p>' + esc(g.m) + '</p>' : ''); }
function breite(g) { return g.a === 'K' && g.z.length === 3 ? 3 : 2; }
function tafel(g) { return '<div class="tl w' + breite(g) + '"><p class="ar">' + ARTEN[g.a] + '</p><p class="un">' + mix(g.d) + '</p><div class="ti">' + titel(g) + '</div><div class="ka">' + mal(g.z, function (z) { return karte(g, z); }) + '</div>' + mal((g.h ? [[g.z[0].w, g.h]] : []).concat(g.h2 || []), function (h) { return '<p class="tip"><i' + (g.a === 'V' ? ' class="la">' + esc(h[0]) : '>참고') + '</i>' + mix(h[1]) + '</p>'; }) + '</div>'; }
/* 문법 · 말뜻: 줄이 많으면 몇 줄씩 나누어 쪽이 바뀔 수 있게 한다. 이어지는 조각의 머리말은 쪽 맨 위에서만 보인다 */
function gram(L) {
  var R = []; [['g', '문법'], ['n', '말뜻']].forEach(function (a) { L.filter(function (g) { return g[2] === a[0]; }).forEach(function (g, i) { R.push({ kopf: a[1], erst: !i, h: '<div><b lang="de">' + silben(esc(g[0])) + '</b><p>' + mix(g[1]) + '</p></div>' }); }); });
  var T = [], n = R.length <= 4 ? R.length : 3; for (var i = 0; i < R.length; i += n, n = R.length - i <= 3 ? R.length - i : 2) T.push(R.slice(i, i + n));
  return T.map(function (S, j) { var h = '', auf = 0; S.forEach(function (r, i) { if (!i || r.erst) { if (auf) h += '</div>'; h += '<p class="ar' + (r.erst ? '' : ' still') + '">' + r.kopf + '</p><div class="gl">'; auf = 1; } h += r.h; }); return '<div class="tl gm' + (j ? ' fs' : '') + (j < T.length - 1 ? ' nf' : '') + '">' + h + '</div></div>'; });
}
function luecke(L) { return '<div class="tl gm lk">' + mal(L, function (q) { return '<p class="ar">빈칸 ' + q.g + '</p><div class="gl"><div><b lang="de">' + esc(q.w) + '</b><p>' + mix(q.s) + '</p></div><p class="vo">다른 보기 ' + q.o.map(function (o) { return '<b lang="de">' + esc(o) + '</b>'; }).join('<i>/</i>') + '</p></div>'; }) + '</div>'; }

/* ---------- 쪽 ---------- */
function seite(re, art) {
  var s = document.createElement('section'); s.className = 'seite' + (art ? ' ' + art : ''); document.body.appendChild(s); SEITEN.push(s); var n = SEITEN.length;
  if (re !== null) s.insertAdjacentHTML('beforeend', '<div class="kopf"><img src="logo.png" alt=""><b>SODA 수업 노트</b><span class="chip">' + esc(D.kurz) + '</span><span class="kn">' + (K ? esc(K.no) + ' ' + esc(K.titel) : '') + '</span><span class="re">' + re + '</span></div>');
  s.insertAdjacentHTML('beforeend', '<div class="fuss"><span>' + (K && re !== null ? '<a href="#' + K.id + '">↑ 이 과의 차례</a>' : '') + (!D.einzeln && art !== 'deck' && art !== 'inh' ? '<a href="#inhalt">전체 차례</a>' : '') + '</span><span>Sophia Deutsch Akademie<b>' + n + '</b></span></div>');
  var f = document.createElement('div'); f.className = 'feld'; s.appendChild(f); return f;
}
function schmal(p, g, max) { /* 두 줄이 되면 조금 줄이고, 그래도 두 줄이면 가지런히 */
  var cs = getComputedStyle(p), a = parseFloat(cs.fontSize), h = a, z = max || parseFloat(cs.lineHeight) * 1.5;
  while (p.getBoundingClientRect().height > z && h > a * g) { h -= .2; p.style.fontSize = h + 'px'; } if (p.getBoundingClientRect().height > z) { p.style.fontSize = ''; p.style.textWrap = 'balance'; }
}
function fertig(d) {
  d.querySelectorAll('.w3 .kt').forEach(function (k) {
    var m = k.querySelector('.m'), n = k.querySelector(':scope>.n'); if (!n || !n.firstChild) return; var h0 = m.getBoundingClientRect().height, T = n.innerHTML.split('<br>');
    while (T.length) { var s = document.createElement('span'); s.className = 'n'; s.innerHTML = T[0]; m.appendChild(s); if (m.getBoundingClientRect().height > h0 + 2 || s.getBoundingClientRect().right > m.getBoundingClientRect().right + 1) { s.remove(); break; } T.shift(); }
    n.innerHTML = T.join('<br>');
  });
  d.querySelectorAll('.wz').forEach(function (p) { /* 긴 표현: 표시(+ 4격 …)를 아랫줄로 내리고, 그래도 넘치면 줄을 바꾼다 */
    var w = p.parentElement.getBoundingClientRect().right + 1, t = p.querySelector('.tag'), b = p.querySelector('.w');
    if (t && t.getBoundingClientRect().right > w) t.classList.add('unten');
    if (b.getBoundingClientRect().right > w) { schmalw(b, w); if (b.getBoundingClientRect().right > w) p.classList.add('um'); }
  });
  d.querySelectorAll('.il').forEach(function (z) { var r = z.getBoundingClientRect().right; z.querySelectorAll('.ch>b,.ch>small').forEach(function (b) { if (b.scrollWidth + b.getBoundingClientRect().left > r + 1 || b.getBoundingClientRect().right > r + 1) { var h = parseFloat(getComputedStyle(b).fontSize), a = h; while (b.getBoundingClientRect().right > r && h > a * .85) { h -= .2; b.style.fontSize = h + 'px'; } } }); });
  d.querySelectorAll('.w2 .d').forEach(function (p) { schmal(p, .9); });
  d.querySelectorAll('.gl>div>b').forEach(function (p) { schmal(p, .92, 30); });
  d.querySelectorAll('.ti h3 span').forEach(function (p) { if (p.scrollWidth > p.clientWidth + 1) p.textContent = p.textContent.replace(/[A-Za-zÄÖÜäöüß]{10,}/g, trenn); }); /* 칸보다 긴 낱말만 나눈다 */
  d.querySelectorAll('.mz .m').forEach(function (m) { if (m.getBoundingClientRect().top > m.previousElementSibling.getBoundingClientRect().bottom - 3) { m.style.display = 'block'; m.style.marginLeft = 0; } });
  glatt(d); rein(d);
}
function schmalw(b, w) { var a = parseFloat(getComputedStyle(b).fontSize), h = a; while (b.getBoundingClientRect().right > w && h > a * .88) { h -= .2; b.style.fontSize = h + 'px'; } if (b.getBoundingClientRect().right > w) b.style.fontSize = ''; }
/* 차례와 쪽이 바뀌는 자리를 함께 정한다. 한 문장 = 머리(문단 제목, 문장) + 차례대로 놓을 것 f(빈칸, 문법) + 자리를 바꾸어도 되는 표 g. 쪽 끝에 남는 자리가 적을수록, 표가 본디 차례일수록, 문장만 쪽 끝에 남지 않을수록 좋다.
   b = {h, n 문장, ab 문단 제목, satz 문장, tab 표, dehn 사이를 벌려도 됨, abs 문단} */
function reihen(L) { /* 다섯까지는 모든 차례, 그보다 많으면 하나를 옮긴 차례만 */
  if (L.length < 2) return [L];
  if (L.length < 6) return [].concat.apply([], L.map(function (x, i) { return reihen(L.slice(0, i).concat(L.slice(i + 1))).map(function (p) { return [x].concat(p); }); }));
  var R = [L]; L.forEach(function (x, i) { L.forEach(function (y, j) { if (i === j || j === i - 1) return; var p = L.slice(); p.splice(j, 0, p.splice(i, 1)[0]); R.push(p); }); }); return R;
}
function ordnen(B, H, E, W) {
  var S = [], h = HOEHE / MM; H = H.map(function (x) { return x / MM; }); E = E.map(function (x) { return x / MM; }); W /= MM;
  B.forEach(function (b, i) { if (b.ab || b.satz && !(i && B[i - 1].ab)) S.push({ k: [i], f: [], g: [] }); else S[S.length - 1][b.satz ? 'k' : b.tab ? 'g' : 'f'].push(i); });
  S.forEach(function (s) { s.h = s.k.reduce(function (z, i) { return z + H[i]; }, 0); s.e = s.h - H[s.k[0]] + E[s.k[0]]; s.p = reihen(s.g).map(function (p) { return { p: s.f.concat(p), q: p.reduce(function (z, x, i) { return z + Math.abs(i - s.g.indexOf(x)); }, 0) * 40 }; }); });
  function leer(y) { var w = Math.max(0, h - y - 10); return 3000 + w * w; }
  /* 뒤에서부터: C[n][q] = n번째 문장을 높이 q / 2 mm에서 시작할 때의 벌점 */
  var Q = Math.floor(2 * h) + 1, N = S.length, C = [], P = [], R = []; C[N] = new Float64Array(Q);
  function gang(s, v, q, U) { /* 한 문장을 놓아 본다: [벌점, 끝난 높이]. U에는 쪽이 바뀌는 덩어리를 적는다 */
    var p = s.p[v].p, c = s.p[v].q, z = q / 2; if (z && z + s.h > h) { c += leer(z); z = s.e; if (U) U[s.k[0]] = 1; } else z += z ? s.h : s.e;
    for (var i = 0; i < p.length; i++) { if (z + H[p[i]] > h) { c += leer(z) + (i ? 0 : 2500); z = W + H[p[i]]; if (U) U[p[i]] = 1; } else z += H[p[i]]; }
    return [c, z];
  }
  for (var n = N - 1; n >= 0; n--) {
    C[n] = new Float64Array(Q); P[n] = new Int32Array(Q); R[n] = new Int32Array(Q);
    for (var q = 0; q < Q; q++) { var b = Infinity; for (var v = 0; v < S[n].p.length; v++) { var g = gang(S[n], v, q), r = Math.min(Math.round(g[1] * 2), Q - 1), c = g[0] + C[n + 1][r]; if (c < b) { b = c; P[n][q] = v; R[n][q] = r; } } C[n][q] = b; }
  }
  var o = [], U = {}, at = 0; S.forEach(function (s, n) { var v = P[n][at]; gang(s, v, at, U); o = o.concat(s.k, s.p[v].p); at = R[n][at]; });
  return { folge: o, neu: U };
}
function setze(B) {
  var L = B.map(function (b, i) { var d = el(b.h, 'nichterst' + (i && B[i - 1].ab ? ' nachkopf' : '')); mess.appendChild(d); fertig(d); return d; }), H = L.map(function (d) { return d.getBoundingClientRect().height; });
  var E = L.map(function (d) { var k = d.className; d.className = k.replace('nichterst', 'erst'); var h = d.getBoundingClientRect().height; d.className = k; return h; }), w0 = el('<div class="wt"><b>1</b><span lang="de">A</span></div>'); mess.appendChild(w0);
  var F = ordnen(B, H, E, w0.getBoundingClientRect().height), f = null, y = 0, da = [], S = null;
  function zu() { if (!f) return; var rest = HOEHE - y, z = da.filter(function (i, j) { return j && B[i].dehn; }); if (rest > 0 && z.length) { var je = Math.min(rest / z.length, 3.2 * MM); z.forEach(function (i) { var h = L[i].getBoundingClientRect().height; L[i].style.paddingTop = je + 'px'; rest -= L[i].getBoundingClientRect().height - h; }); } S.leer = rest / MM; }
  F.folge.forEach(function (i) {
    var b = B[i];
    if (!f || F.neu[i] || y + H[i] > HOEHE + 2) {
      zu(); f = seite(''); S = SEITEN[SEITEN.length - 1]; S.von = b.n; S.abs = b.abs; y = 0; da = [];
      L[i].classList.remove('nichterst'); L[i].classList.add('erst');
      if (!b.satz && !b.ab) { var w = el('<div class="wt"><b>' + nr(b.n) + '</b><span lang="de">' + esc(K.saetze[b.n].d) + '</span><i>이어서</i></div>', 'erst'); f.appendChild(w); y += w.getBoundingClientRect().height; L[i].querySelectorAll('.still').forEach(function (e) { e.classList.remove('still'); }); L[i].firstChild.classList.add('oben'); }
    }
    f.appendChild(L[i]); y += L[i].getBoundingClientRect().height; da.push(i); S.bis = b.n;
    if (b.id) { ORT[b.id] = SEITEN.length; L[i].id = b.id; }
    if (f.scrollHeight > HOEHE + 2) PROB.push(['zu hoch', K.id, SEITEN.length, Math.round(f.scrollHeight - HOEHE)]);
  });
  zu();
}
function absname(a, j) { return K.stueck ? String(j + 1) : (j + 1) + '문단'; }
function saetze() {
  var B = [], von = SEITEN.length;
  function dazu(n, j) {
    B.push({ h: satz(n), n: n, abs: j, satz: 1, dehn: 1, id: K.id + '-s' + n });
    if ((K.luecken[n] || []).length) B.push({ h: luecke(K.luecken[n]), n: n, abs: j });
    gram(K.gram[n] || []).forEach(function (h) { B.push({ h: h, n: n, abs: j }); });
    (K.tafeln[n] || []).forEach(function (g, i) { g.id = K.id + '-s' + n + '-' + i; g.n = n; B.push({ h: tafel(g), n: n, abs: j, tab: 1, dehn: 1, id: g.id }); });
  }
  if (K.saetze[0]) dazu(0, -1);
  K.abs.forEach(function (a, j) {
    B.push({ h: '<div class="ah"><i>' + absname(a, j) + '</i><div><h2>' + esc(a.t) + '</h2><p>' + mix(a.s) + '</p></div></div>', n: a.n[0], abs: j, ab: 1, dehn: 1, id: K.id + '-a' + (j + 1) });
    a.n.forEach(function (n) { dazu(n, j); });
  });
  setze(B);
  SEITEN.slice(von).forEach(function (s) { s.querySelector('.kopf .re').innerHTML = '<b>' + (s.abs < 0 ? '제목' : esc(K.abs[s.abs].t)) + '</b><span>' + (s.von === s.bis ? wo(s.von) : (s.von ? '문장 ' + s.von : '제목') + '–' + s.bis) + '</span>'; });
}
/* 모아 보기 셋을 이어서 담는다. T = [{id, t 제목, s 설명, B 줄들}, …]. 새 제목은 남은 자리가 넉넉할 때만 같은 쪽에. 마지막 쪽에 한두 줄만 남으면 줄 사이를 조금 좁혀 앞쪽에 담아 본다 */
function lang(T) {
  var von = SEITEN.length, s = SEITEN[von - 1], f0 = s.leer > 118 ? s.querySelector('.feld') : null, y0 = f0 ? HOEHE - s.leer * MM : 0, leer0 = s.leer; /* 본문의 마지막 쪽이 거의 비었으면 그 쪽에서 이어 간다 */
  function lege(eng) {
    var f = f0, y = y0;
    function neu() { if (f) SEITEN[SEITEN.length - 1].leer = (HOEHE - y) / MM; f = seite('<b>모아 보기</b>'); y = 0; }
    T.forEach(function (t) {
      var L = t.B.map(function (b) { var d = el(b, 'ml' + (eng ? ' eng' : '')); mess.appendChild(d); fertig(d); return d; }), H = L.map(function (d) { return d.getBoundingClientRect().height; }), k = el('<div class="gt"><h2>' + t.t + '</h2><p>' + t.s + '</p></div><div class="gr0"></div>', 'ml');
      if (!f || HOEHE - y < 78 * MM) neu(); else { k.style.paddingTop = '10mm'; }
      k.id = t.id; f.appendChild(k); y += k.getBoundingClientRect().height; ORT[t.id] = SEITEN.length;
      L.forEach(function (d, i) { if (y + H[i] > HOEHE + 1) { neu(); f.appendChild(el('<div class="gr0"></div>', 'ml')); y += 2; } f.appendChild(d); y += H[i]; });
    });
    if (f) SEITEN[SEITEN.length - 1].leer = (HOEHE - y) / MM;
    return y / MM;
  }
  function weg() { while (SEITEN.length > von) SEITEN.pop().remove(); if (f0) { f0.querySelectorAll('.ml').forEach(function (e) { e.remove(); }); s.leer = leer0; } }
  var rest = lege(0), n = SEITEN.length;
  if (rest < 62 && n > von + 1) { weg(); lege(1); if (SEITEN.length === n) { weg(); lege(0); } }
}
function moa() {
  function zeile(g) { return '<div class="mz w' + breite(g) + '"><div class="ti">' + titel({ a: g.a, t: g.t }) + '<a href="#' + g.id + '">' + wo(g.n) + '</a></div><div class="ka">' + mal(g.z, function (z) { return karte(g, z, 1); }) + '</div></div>'; }
  var W = [], X = []; Object.keys(K.tafeln).sort(function (a, b) { return a - b; }).forEach(function (n) { K.tafeln[n].forEach(function (g) { (g.a === 'K' ? W : X).push(g); }); });
  X.sort(function (a, b) { return 'NVP'.indexOf(a.a) - 'NVP'.indexOf(b.a); });
  lang([{ id: K.id + '-mk', t: '낱말 모아 보기', s: '언제 어느 말을 쓰는지만 모았습니다.', B: W.map(zeile) }, { id: K.id + '-mx', t: '표현 모아 보기', s: 'NVV, 분리동사, 전치사 결합입니다.', B: X.map(zeile) },
    { id: K.id + '-mg', t: '문법 모아 보기', s: '본문에 나온 문법을 같은 것끼리 모았습니다.', B: K.H.map(function (h) { return '<div class="gz"><div><h3>' + esc(h.t) + '</h3><p class="f">' + mix(h.f) + '</p></div><div>' + (h.s ? '<p class="s">' + mix(h.s) + '</p>' : '') + mal(h.z, function (z) { return '<div class="gb' + (z[2] ? ' z' : '') + '"><i>' + esc(z[0]) + '</i><p lang="de">' + esc(z[1]).replace(/\[(.+?)\]/g, '<b>$1</b>') + '</p>' + (z[2] ? /[가-힣]/.test(z[2]) ? '<span>' + mix(z[2]) + '</span>' : '<span lang="de">' + esc(z[2]).replace(/\[(.+?)\]/g, '<b>$1</b>') + '</span>' : '') + '</div>'; }) + '</div></div>'; }) }].filter(function (t) { return t.B.length; }));
}
function text() {
  var L = K.abs.map(function (a, j) { return el('<div class="tx"><div><i>' + absname(a, j) + '</i><b>' + esc(a.t) + '</b></div><div>' + mal(a.p, function (p) { return '<p lang="de">' + p.map(function (n) { return '<sup>' + n + '</sup>' + fliess(n); }).join(' ') + '</p>'; }) + '</div></div>'); }), f = null, y = 0;
  L.forEach(function (d) {
    mess.appendChild(d); fertig(d); var h = d.getBoundingClientRect().height;
    if (!f || y + h > HOEHE + 1) { f = seite('<b>본문</b>'); y = 0; var k = el(ORT[K.id + '-text'] ? '<div class="gr0"></div>' : '<div class="gt"><h2>본문</h2><p>번호는 문장 번호입니다.' + (K.lz ? ' 테두리 안의 말은 빈칸의 답입니다.' : '') + '</p></div><div class="gr0"></div>'); f.appendChild(k); y += k.getBoundingClientRect().height; if (!ORT[K.id + '-text']) { ORT[K.id + '-text'] = SEITEN.length; f.id = K.id + '-text'; } }
    f.appendChild(d); y += h; if (f.scrollHeight > HOEHE + 2) PROB.push(['본문이 넘침', K.id, Math.round((f.scrollHeight - HOEHE) / MM)]);
  });
}
function anfang(s0) {
  var f = s0.querySelector('.feld'), id = K.id, z = function (n) { return '<a href="#' + id + '-' + n + '">' + ORT[id + '-' + n] + '</a>'; }, unter = K.unter && !/[가-힣]/.test(K.unter);
  var ZEI = [['<i class="mk" lang="de">klug</i>', '비슷한 말과 견주는 낱말'], ['<i class="mx" lang="de">gelöst</i>', 'NVV, 분리동사, 전치사 결합'], ['<i class="mg" lang="de">könnten</i>', '문법이나 말뜻 설명'], K.lz ? ['<u class="lu">3</u><u class="lx" lang="de">wenn</u>', '빈칸의 번호와 답'] : ['<s>미래</s>', '직역에서 시제, 수동 자리'], ['<b class="gr">늦지만 않으면 될 때</b>', '그 말을 쓰는 경우'], ['<b class="gr">+ 4격</b>', '함께 쓰는 격']];
  f.classList.add('t1'); f.id = id;
  f.innerHTML = '<div class="lo"><img src="logo.png" alt=""><b>SODA 수업 노트</b><span class="chip">' + esc(D.kurz) + '</span></div><p class="no">' + esc(K.no) + '</p><h1>' + esc(K.titel) + '</h1><p class="hk">' + esc(K.ko) + '</p>' + (unter ? '<p class="ud" lang="de">' + esc(K.unter) + '</p>' : '') +
    (K.unter && !unter ? '<div class="b"><h4>글 소개</h4><p class="ei">' + mix(K.unter) + '</p></div>' : '') +
    '<div class="b"><h4>글의 흐름</h4><div>' + mal(K.abs, function (a, j) { return '<div class="fl"><i>' + (j + 1) + '</i><b>' + esc(a.t) + '</b><span>' + (a.n.length > 1 ? '문장 ' + a.n[0] + '–' + a.n[a.n.length - 1] : '문장 ' + a.n[0]) + '</span>' + z('a' + (j + 1)) + '<p>' + mix(a.s) + '</p></div>'; }) + '</div></div>' +
    (K.H.length ? '<div class="b"><h4>문법</h4><div class="fg">' + mal(K.H, function (h) { return '<div><b>' + esc(h.t) + '</b><span>' + mix(h.f) + '</span></div>'; }) + '</div></div>' : '') +
    '<div class="b"><h4>바로 가기</h4><div class="fz">' + mal([['본문', 'text'], ['낱말 모아 보기', 'mk'], ['표현 모아 보기', 'mx'], ['문법 모아 보기', 'mg']].filter(function (x) { return ORT[id + '-' + x[1]]; }), function (x) { return '<a href="#' + id + '-' + x[1] + '"><b>' + x[0] + '</b> ' + ORT[id + '-' + x[1]] + '쪽</a>'; }) + '</div></div>' +
    '<div class="b zei"><h4>표시</h4><div class="fg fz2">' + ZEI.map(function (x) { return '<div><em>' + x[0] + '</em><span>' + x[1] + '</span></div>'; }).join('') + '</div></div>';
  fertig(f);
  /* 자리가 모자라면 차례로 좁힌다. 그래도 넘치면 표시 설명은 뺀다(책에는 차례 뒤에 있다) */
  ['e1', 'e2', 'e3', 'e4'].forEach(function (c) { if (f.scrollHeight > HOEHE + 1) f.classList.add(c); });
  if (f.scrollHeight > HOEHE + 2) PROB.push(['첫 쪽이 넘침', id, Math.round((f.scrollHeight - HOEHE) / MM)]);
}
function kapitel(k) {
  K = k; var a = seite(null), s0 = SEITEN[SEITEN.length - 1]; ORT[k.id] = SEITEN.length;
  text(); saetze(); moa(); anfang(s0); mess.textContent = '';
  OUT.push({ t: k.no + ' ' + k.titel, s: ORT[k.id], k: [{ t: '본문', s: ORT[k.id + '-text'], k: [] }].concat(k.abs.map(function (a, j) { return { t: (j + 1) + ' ' + a.t, s: ORT[k.id + '-a' + (j + 1)], k: a.n.map(function (n) { return { t: '문장 ' + n, s: ORT[k.id + '-s' + n] }; }) }; }), [['낱말 모아 보기', 'mk'], ['표현 모아 보기', 'mx'], ['문법 모아 보기', 'mg']].filter(function (x) { return ORT[k.id + '-' + x[1]]; }).map(function (x) { return { t: x[0], s: ORT[k.id + '-' + x[1]], k: [] }; })) });
  K = null;
}

/* ---------- 한 권: 표지, 차례, 찾아보기 ---------- */
function decke() {
  var f = seite(null, 'deck'), F = [['본문', '칸마다 직역과 번역'], ['낱말', '비슷한 말과의 차이'], ['표현', 'NVV, 전치사, 분리동사'], ['문법', '문장마다, 그리고 모아서']];
  f.innerHTML = '<img src="logo.png" alt=""><p class="gross">' + esc(D.gross) + '</p><h1>수업 노트</h1><p class="u">' + esc(D.titel) + '</p><div class="in">' + F.map(function (x) { return '<div><b>' + x[0] + '</b><span>' + x[1] + '</span></div>'; }).join('') + '</div>';
}
function inhalt(f) {
  var z = function (id) { return ORT[id] ? '<a href="#' + id + '">' + ORT[id] + '</a>' : '<i></i>'; };
  f.id = 'inhalt';
  f.innerHTML = '<div class="gt"><h2>차례</h2><p>쪽 번호를 누르면 그 자리로 갑니다.</p></div><div class="iz ik"><i></i><i></i><i>시작</i><i>낱말</i><i>표현</i><i>문법</i></div>' +
    mal(D.kap, function (k) { return '<div class="iz"><b class="no">' + esc(k.no) + '</b><a class="nm" href="#' + k.id + '"><b>' + esc(k.titel) + '</b><span>' + esc(k.ko) + '</span></a>' + z(k.id) + z(k.id + '-mk') + z(k.id + '-mx') + z(k.id + '-mg') + '</div>'; }) +
    '<div class="iz"><i></i><a class="nm" href="#reg"><b>찾아보기</b><span>낱말, 전치사, NVV, 분리동사</span></a>' + z('reg') + '</div>';
  f.querySelectorAll('.nm').forEach(function (a) { if (a.scrollWidth > a.clientWidth + 1) a.classList.add('zwei'); }); /* 긴 제목은 한국어를 아랫줄에 */
  if (f.scrollHeight > HOEHE + 2) f.classList.add('eng'); if (f.scrollHeight > HOEHE + 2) PROB.push(['차례가 넘침', Math.round((f.scrollHeight - HOEHE) / MM)]);
}
function reihe(L) { /* [[보일 말, id, 정렬], …] → 같은 말끼리 모은다 */
  var M = {}; L.forEach(function (x) { (M[x[0]] = M[x[0]] || { w: x[0], s: x[2], i: [] }).i.push(x[1]); });
  return Object.keys(M).map(function (k) { return M[k]; }).sort(function (a, b) { return a.s.localeCompare(b.s, 'de') || a.w.localeCompare(b.w, 'de'); });
}
function rz(m) { var da = {}; return '<div class="rz"><span>' + esc(m.w) + '</span><span class="pg">' + m.i.filter(function (i) { var p = ORT[i]; if (da[p]) return false; return da[p] = 1; }).map(function (i) { return '<a href="#' + i + '">' + ORT[i] + '</a>'; }).join(', ') + '</span></div>'; }
function register() {
  var W = [], P = {}, N = [], V = {};
  D.kap.forEach(function (k) { Object.keys(k.tafeln).forEach(function (n) { k.tafeln[n].forEach(function (g) {
    if (g.a === 'K') { g.z.forEach(function (z) { W.push([z.w, g.id, z.w.replace(/^(der|die|das|ein|eine|einen|sich|etwas) /, '').replace(/^(sich|etwas) /, '')]); }); return; }
    g.z.forEach(function (z, i) { /* 본문에 나온 표현만 */
      if (!z.ist) return; var w = z.w, q, m;
      if (g.a === 'P') { q = z.x[0] + '|' + z.x[1]; (P[q] = P[q] || []).push([w, g.id, w.replace(/^sich /, '')]); }
      else if (g.a === 'N') { m = /[A-ZÄÖÜ][a-zäöüß]+/.exec(w); N.push([w, g.id, m ? m[0] : w]); }
      else (V[z.x[0]] = V[z.x[0]] || []).push([w, g.id, w.replace(/^(sich|etwas) /, '')]);
    });
  }); }); });
  function buch(L) { var g = [], a = ''; reihe(L).forEach(function (m) { var c = m.s.charAt(0).toUpperCase().replace('Ä', 'A').replace('Ö', 'O').replace('Ü', 'U'); if (c !== a) { a = c; g.push({ h: c, z: [] }); } g[g.length - 1].z.push(m); }); return g; }
  function sort(O, f) { return Object.keys(O).sort(function (a, b) { return a.localeCompare(b, 'de'); }).map(function (q) { return { h: f(q), z: reihe(O[q]) }; }); }
  var T = [{ id: 'reg', t: '낱말', e: '알파벳 순서이고, 명사는 관사를 빼고 찾습니다.', g: buch(W) }, { id: 'reg-p', t: '전치사', e: '같은 전치사를 쓰는 말끼리 모았습니다.', g: sort(P, function (q) { var x = q.split('|'); return (esc(x[0]) || '전치사 없이') + '<small>' + esc(x[1]) + '</small>'; }) }, { id: 'reg-n', t: 'NVV', e: '명사의 알파벳 순서입니다.', g: buch(N) }, { id: 'reg-v', t: '분리동사', e: '같은 전철이 붙은 동사끼리 모았습니다.', g: sort(V, function (q) { return esc(q) + '-'; }) }];
  var o = { t: '찾아보기', s: 0, k: [] }, SP = 3, B = 60.5, f = null, y = 0;
  function neu() { f = seite('<b>찾아보기</b>', 'reg'); y = 0; }
  function block(h) { var d = document.createElement('div'); d.innerHTML = h; d = d.firstChild; d.style.cssText += ';position:absolute;left:0;right:0;top:' + y + 'px'; f.appendChild(d); y += d.getBoundingClientRect().height; return d; }
  function legen(E, von, H) { /* E를 von부터 높이 H인 세 단에 */
    var i = von, out = [];
    for (var c = 0; c < SP; c++) { var h = 0, L = []; while (i < E.length) { var e = E[i], hh = e.h - (L.length || !e.k ? 0 : e.p); if (h + hh + (e.k && E[i + 1] ? E[i + 1].h : 0) > H) break; h += hh; L.push(i); i++; } out.push(L); }
    return { bis: i, sp: out };
  }
  T.forEach(function (t, nr) {
    if (!t.g.length) return;
    var E = []; t.g.forEach(function (g) { ['<div class="rk">' + g.h + '</div>'].concat(g.z.map(rz)).forEach(function (h, i) { var d = document.createElement('div'); d.innerHTML = h; d = d.firstChild; d.style.width = '55mm'; mess.appendChild(d); E.push({ d: d, k: !i }); }); });
    E.forEach(function (e) { var c = getComputedStyle(e.d); e.h = e.d.getBoundingClientRect().height + parseFloat(c.marginBottom); e.p = e.k ? parseFloat(c.paddingTop) : 0; });
    if (!f || HOEHE - y < 48 * MM) neu(); else y += 8 * MM;
    block('<div class="gt" id="' + t.id + '"><h2>' + (nr ? '' : '찾아보기: ') + t.t + '</h2><p>' + t.e + '</p></div>'); ORT[t.id] = SEITEN.length; if (!o.s) o.s = SEITEN.length; o.k.push({ t: t.t, s: SEITEN.length }); y += 3 * MM;
    var i = 0;
    while (i < E.length) {
      var H = HOEHE - y, r = legen(E, i, H);
      if (r.bis === E.length) { var lo = 0, hi = H; while (hi - lo > 2) { var m = (lo + hi) / 2; if (legen(E, i, m).bis === E.length) hi = m; else lo = m; } H = hi; r = legen(E, i, H); } /* 나머지가 다 들어가면 세 단의 높이를 맞춘다 */
      r.sp.forEach(function (L, c) { if (!L.length) return; var col = document.createElement('div'); col.className = 'sp'; col.style.cssText = 'left:' + c * B + 'mm;top:' + y + 'px'; f.appendChild(col); L.forEach(function (q, j) { var d = E[q].d; d.style.width = ''; if (!j && E[q].k) d.style.paddingTop = 0; col.appendChild(d); }); });
      if (r.bis === i) { PROB.push(['찾아보기 막힘', t.id]); break; }
      i = r.bis; if (i < E.length) neu(); else y += H;
    }
  });
  OUT.push(o);
}
/* 넘치는 글 찾기 */
function pruefe(L, von) {
  L.forEach(function (s, i) {
    var F = s.querySelector('.feld').getBoundingClientRect();
    s.querySelectorAll('.wz,.d,.t,.m,.k,.n,.tip,.gl b,.gl p,h1,h2,h3 span,.gb p,.gb span,.ch,.kn,.re,.fl b,.fg b,.fg span,.nm b,.nm span,.iz>a,.rz span').forEach(function (e) {
      var r = e.getBoundingClientRect(); if (!r.width) return; var P = e.closest('.kt') ? e.closest('.kt').getBoundingClientRect() : e.closest('.ti') ? e.closest('.ti').getBoundingClientRect() : F;
      if (r.right > P.right + 1 && !e.closest('.mz') || r.right > F.right + 1 || e.scrollWidth > e.clientWidth + 1 && !/inline|grid/.test(getComputedStyle(e).display) && !e.matches('.kn')) PROB.push(['넓음', von + i, e.className || e.tagName, e.textContent.slice(0, 50), Math.round(r.right - P.right)]);
      if (r.bottom > F.bottom + 2 && !e.closest('.kopf')) PROB.push(['아래로 넘침', von + i, e.textContent.slice(0, 40)]);
    });
  });
}
window.LOS = async function () {
  await document.fonts.ready; await Promise.all(['400 10pt EPre', '500 10pt EPre', '600 10pt EPre', '700 10pt EPre', '400 10pt EInter', '500 10pt EInter', '600 10pt EInter', '700 10pt EInter', '800 10pt EInter', '400 10pt ELora', '500 10pt ELora', '600 10pt ELora', '700 10pt ELora'].map(function (f) { return document.fonts.load(f, 'Aä가'); }));
  mess = document.createElement('div'); mess.className = 'mess'; document.body.appendChild(mess);
  var A = document.createDocumentFragment(), n = 0, inh; /* 끝난 쪽은 떼어 두었다가 마지막에 넣는다: 수백 쪽이 있어도 재는 일이 느려지지 않는다 */
  function weg() { pruefe(SEITEN.slice(n), n + 1); SEITEN.slice(n).forEach(function (s) { A.appendChild(s); }); n = SEITEN.length; }
  if (!D.einzeln) { decke(); weg(); inh = seite(null, 'inh'); n = SEITEN.length; }
  D.kap.forEach(function (k) { kapitel(k); weg(); });
  if (!D.einzeln) { register(); weg(); inhalt(inh); pruefe([SEITEN[1]], 2); A.insertBefore(SEITEN[1], A.childNodes[1]); OUT.unshift({ t: '차례', s: 2, k: [] }); }
  mess.remove(); document.body.appendChild(A);
  return { n: SEITEN.length, leer: SEITEN.map(function (s) { return s.leer == null ? null : Math.round(s.leer); }), prob: PROB, out: D.einzeln ? OUT[0].k : OUT };
};
