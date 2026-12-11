/* SODA-LERNPORTAL(학습 포탈) 리포트 PDF 내려받기
   학생이 「나의 학습 기록 보기」에서 자신의 리포트를 PDF로 내려받습니다.
   - 전체 한 파일, 분류(과제 첨삭 · VOKA · GRAMMATIK · 시험 준비 · TRAINING)별 한 파일, 리포트 하나씩.
   - 전체와 분류 파일은 맨 앞에 표지와 목차(쪽 번호, 누르면 그 쪽으로 이동)가 있고, PDF 책갈피도 붙습니다.
   - 리포트마다 새 쪽에서 시작합니다. 쪽을 나눌 때 글줄, 카드, 표의 줄, 그림을 자르지 않고,
     제목이 쪽 맨 아래에 혼자 남지 않게 다음 쪽으로 넘깁니다.
   - 어떤 리포트를 어느 분류에 넣을지는 index.html의 화면 함수(itemsFor, vokaOf, trOf 등)를 그대로 따릅니다.
   - 파일은 학생 브라우저 안에서 만들어집니다. 서버로 보내는 값은 없고, 외부 라이브러리도 쓰지 않습니다.

   만드는 방법
   1. 리포트를 보이지 않는 틀(iframe)에 760px 폭으로 엽니다. 인쇄용 스타일(@media print)을 적용하고,
      접힌 내용(<details>)을 펼치고, 웹 글꼴 대신 기기 글꼴을 씁니다.
   2. 글줄 · 카드 · 표의 줄 · 그림의 위치를 재서 쪽을 나눌 자리를 정합니다(paginate).
   3. 리포트를 SVG(foreignObject)로 옮겨 쪽마다 2배 해상도로 그리고 JPEG로 바꿉니다. 1에서 잰 배치와 똑같이 그려집니다.
   4. 직접 만든 작은 PDF 작성기(Pdf)로 A4 쪽에 붙이고, 쪽 번호 · 목차 링크 · 책갈피를 넣습니다. */
(function(){
'use strict';

/* ── 쪽 설정 (mm) ── */
var PW=210, PH=297, ML=12, MR=12, MT=12, MB=16;
var CW=PW-ML-MR, CH=PH-MT-MB;            /* 본문 칸 186 × 269mm */
var VW=760;                              /* 리포트를 그리는 폭(CSS px). 리포트의 컴퓨터 화면 배치로 나옵니다 */
var MM=CW/VW;                            /* CSS 1px = 0.245mm */
var PAGE=Math.floor(CH/MM);              /* 한 쪽에 들어가는 높이(CSS px) */
var SCALE=2, JQ=0.8, REF_H=1100, PAD=6;
var PT=72/25.4;
var FONT='"Apple SD Gothic Neo","Malgun Gothic","Noto Sans KR","Noto Sans CJK KR","Nanum Gothic",system-ui,-apple-system,sans-serif';
var UA=navigator.userAgent||'';
var IOS=/iPhone|iPad|iPod/.test(UA)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
var SAFARI=IOS||(/Safari\//.test(UA)&&!/Chrome|Chromium|Edg|OPR|Android/.test(UA));
var INAPP=/KAKAOTALK|NAVER\(inapp|Instagram|FBAN|FBAV|FB_IAB|Line\/|DaumApps|Teams/i.test(UA);
var BLANK='data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
var LOGO='<svg viewBox="0 0 1157 1332" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><polygon points="0,320 686,0 686,707 0,1027" fill="#57585A"/><polygon points="235,501 921,153 921,860 235,1180" fill="#ED1B24"/><polygon points="470,655 1157,305 1157,985 470,1332" fill="#F2C811"/></svg>';

function esc(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}
function g(n){var H=window.HAData; if(!H||typeof H[n]!=='function') throw new Error('HAData.'+n); return H[n];}
function today(){var t=new Date(),p=function(n){return (n<10?'0':'')+n;};return t.getFullYear()+'-'+p(t.getMonth()+1)+'-'+p(t.getDate());}
function wait(ms){return new Promise(function(r){setTimeout(r,ms);});}
function arr(x){return Array.prototype.slice.call(x||[]);}

/* ── 리포트 목록 ──
   분류별: [{key, name, count, groups:[{name, items:[{label,title,date,html,cat,group}]}]}] */
function collect(d){
 var cats=[];
 function item(r,label){return {label:label,title:String(r.title||''),date:String(r.date||''),html:String(r.html||'')};}
 function add(key,name,groups){
  groups=groups.filter(function(x){return x.items.length;});
  if(!groups.length) return;
  groups.forEach(function(gr){gr.items.forEach(function(it){it.cat=name;it.ckey=key;it.group=gr.name;});});
  cats.push({key:key,name:name,groups:groups});
 }
 /* 과제 첨삭: 레벨별 */
 add('ha','과제 첨삭',g('levelsOf')(d,false).map(function(L){
  return {name:L,items:g('itemsFor')(d,L).reps.map(function(r){return item(r,(r.seq||r.n)+'회');})};
 }));
 /* VOKA: 단어장(A1-A2 · B1 · B2 · C1)별 주차 */
 add('voka','VOKA',g('vokaLevels')(d).map(function(L){
  return {name:L,items:g('vokaOf')(d,L).map(function(r){return item(r,r.n+'주차');})};
 }));
 /* GRAMMATIK */
 add('gr','GRAMMATIK',[{name:'',items:(d.grammatik||[]).slice().sort(function(p,q){return p.n-q.n;}).map(function(r){return item(r,r.n+'회');})}]);
 /* 시험 준비: ZERTIFIKAT 레벨(말하기 결과 포함) + 시험 종류별 결과 */
 var prep=g('levelsOf')(d,true).map(function(L){
  return {name:L,items:g('itemsFor')(d,L).reps.map(function(r){return item(r,(r.seq||r.n)+'회');})};
 });
 g('resKinds')(d).forEach(function(k){
  prep.push({name:k,items:g('resOf')(d,k).map(function(r,i){return item(r,(i+1)+'회');})});
 });
 add('res','시험 준비',prep);
 /* TRAINING: 훈련 종류별 */
 add('tr','TRAINING',g('trKinds')(d).map(function(k){
  return {name:k,items:g('trOf')(d,k).map(function(r,i){return item(r,(i+1)+'회');})};
 }));
 cats.forEach(function(c){c.count=c.groups.reduce(function(n,x){return n+x.items.length;},0);});
 return cats;
}
function flat(cats){var o=[];cats.forEach(function(c){c.groups.forEach(function(gr){gr.items.forEach(function(it){o.push(it);});});});return o;}
function total(cats){return cats.reduce(function(n,c){return n+c.count;},0);}

/* 파일 이름: 글자 · 숫자 · 공백 · 마침표 · 붙임표만 씁니다(밑줄 없음) */
function fileBase(parts){
 var s=parts.filter(Boolean).join(' ').replace(/[^\p{L}\p{N} .\-]/gu,' ').replace(/\s+/g,' ').trim();
 if(s.length>90) s=s.slice(0,90).replace(/[ .\-]+$/,'');
 return s||'리포트';
}
function fileName(parts){return fileBase(parts)+'.pdf';}
function footText(name,it){return [name,it.cat,it.group,it.label].filter(Boolean).join(' · ');}
/* 리포트 하나의 파일 이름: 이름 · 분류 · 레벨(제목에 이미 있으면 생략) · 회차 · 제목(앞말과 같으면 생략) */
function oneBase(name,it){
 var parts=[name,it.cat], title=String(it.title||'').trim(), grp=String(it.group||'');
 if(grp&&title.indexOf(grp)<0) parts.push(grp);
 if(it.label) parts.push(it.label);
 var pre=parts.join(' ').toLowerCase().split(/\s+/), tt=title.split(/\s+/).filter(Boolean);
 if(tt.length&&!tt.every(function(w){return pre.indexOf(w.toLowerCase())>=0;})) parts.push(title);
 return fileBase(parts);
}

/* ── 1. 리포트 열기와 PDF용 준비 ── */
function frame(html){
 return new Promise(function(res){
  var f=document.createElement('iframe'), done=false;
  f.setAttribute('sandbox','allow-same-origin allow-scripts');
  f.setAttribute('aria-hidden','true'); f.setAttribute('tabindex','-1'); f.setAttribute('scrolling','no'); f.title='PDF';
  f.style.cssText='position:fixed;left:-'+(VW+600)+'px;top:0;width:'+VW+'px;height:'+REF_H+'px;border:0;margin:0;padding:0;opacity:0;pointer-events:none;z-index:-1';
  function ok(){if(done)return;done=true;res(f);}
  f.onload=ok; setTimeout(ok,15000);
  f.srcdoc=html;
  document.body.appendChild(f);
 });
}
function fontsReady(doc,ms){var p=null;try{p=doc.fonts&&doc.fonts.ready;}catch(e){} return p?Promise.race([p,wait(ms)]):wait(30);}

/* 화면 높이 단위(vh · vw)는 틀과 SVG의 화면 크기가 달라 배치가 어긋나므로 px로 바꿉니다 */
var VUNIT=/(-?(?:\d+\.?\d*|\.\d+))(dvh|svh|lvh|vh|dvw|svw|lvw|vw|vmin|vmax)\b/gi, VUNIT1=/\d(?:dvh|svh|lvh|vh|dvw|svw|lvw|vw|vmin|vmax)\b/i;
function fixUnits(s){
 return s.replace(VUNIT,function(m,n,u){
  u=u.toLowerCase(); var b=/h$/.test(u)?REF_H:/w$/.test(u)?VW:u==='vmin'?Math.min(VW,REF_H):Math.max(VW,REF_H);
  return (Math.round(+n*b)/100)+'px';
 });
}
/* @media: 인쇄용은 적용, 어두운 화면용은 빼고, 밝은 화면용은 적용합니다 */
function mediaAct(t){
 t=String(t||'').toLowerCase();
 if(/prefers-color-scheme\s*:\s*dark/.test(t)) return 'drop';
 if(/prefers-color-scheme\s*:\s*light/.test(t)) return 'open';
 var q=t.split(','), i; for(i=0;i<q.length;i++){if(/^\s*(only\s+)?print\b/.test(q[i])) return 'open';}
 return 'keep';
}
/* 웹 글꼴(인터넷 주소)은 SVG 안에서 불러올 수 없어 기기 글꼴을 씁니다. 파일 안에 든 글꼴(data:)은 그대로 씁니다 */
function fontOk(r){
 var src=''; try{src=r.style.getPropertyValue('src')||'';}catch(e){}
 var u=src.match(/url\([^)]*\)/gi)||[];
 return u.every(function(x){return /^url\(\s*['"]?data:/i.test(x);});
}
function styleRule(r){
 var t=r.cssText;
 if(!VUNIT1.test(t)) return t;
 if(r.cssRules&&r.cssRules.length) return fixUnits(t);
 return r.selectorText+'{'+fixUnits(r.style.cssText)+'}';
}
function cssOf(rules){
 var o=[], i, r, a;
 for(i=0;i<rules.length;i++){
  r=rules[i];
  try{
   if(r.type===4){a=mediaAct(r.media&&r.media.mediaText); if(a==='drop') continue; o.push(a==='open'?cssOf(r.cssRules):'@media '+r.media.mediaText+'{'+cssOf(r.cssRules)+'}');}
   else if(r.type===12) o.push('@supports '+r.conditionText+'{'+cssOf(r.cssRules)+'}');
   else if(r.type===3){if(r.styleSheet) o.push(cssOf(r.styleSheet.cssRules));}
   else if(r.type===5){if(fontOk(r)) o.push(r.cssText);}
   else if(r.type===1) o.push(styleRule(r));
   else o.push(r.cssText);
  }catch(e){}
 }
 return o.join('\n');
}
var PDF_CSS='\nhtml,body{background:#fff!important;min-height:0!important;height:auto!important}'
 +'\nhtml{overflow:hidden!important;color-scheme:light!important}'
 +'\n*,*::before,*::after{animation-duration:0s!important;animation-delay:0s!important;animation-iteration-count:1!important;transition-duration:0s!important;transition-delay:0s!important;caret-color:transparent!important}';
function consolidate(doc){
 var o=[], S=doc.styleSheets, i, s, rules, mt, a;
 for(i=0;i<S.length;i++){
  s=S[i]; if(s.disabled) continue;
  try{rules=s.cssRules;}catch(e){continue;}
  if(!rules) continue;
  mt=(s.media&&s.media.mediaText)||''; a=mt?mediaAct(mt):'keep';
  if(a==='drop') continue;
  var c=cssOf(rules);
  o.push(a==='keep'&&mt&&mt!=='all'?'@media '+mt+'{'+c+'}':c);
 }
 arr(doc.querySelectorAll('style,link[rel~="stylesheet"],link[rel~="preload"],link[rel~="prefetch"]')).forEach(function(n){n.parentNode&&n.parentNode.removeChild(n);});
 var st=doc.createElement('style'); st.setAttribute('data-pdf','1');
 st.textContent=o.join('\n')+PDF_CSS;
 (doc.head||doc.documentElement).appendChild(st);
 arr(doc.querySelectorAll('[style]')).forEach(function(el){var v=el.getAttribute('style'); if(v&&VUNIT1.test(v)) el.setAttribute('style',fixUnits(v));});
}
/* 접힌 내용과 가려 둔 답을 펼칩니다 */
function reveal(doc){
 arr(doc.querySelectorAll('details')).forEach(function(x){x.open=true;});
 /* VOKA 학습분석 리포트: 복습 단어의 「독일어 가리기 · 한국어 가리기」를 「모두 보기」로 바꿉니다(학생이 고른 설정은 저장하지 않습니다) */
 var all=doc.querySelector('input[name="mode"][value="all"]');
 if(all&&doc.body){
  var b=doc.body.classList;
  if(b.contains('m-de')||b.contains('m-ko')){b.remove('m-de');b.remove('m-ko');b.add('m-all');}
  arr(doc.querySelectorAll('input[name="mode"]')).forEach(function(r){r.checked=(r===all); if(r.parentNode&&r.parentNode.classList) r.parentNode.classList.toggle('on',r===all);});
 }
}
/* 화면에 떠 있는 버튼(고정 위치)은 빼고, 붙어 있는 머리글(sticky)은 제자리에 둡니다 */
function freeze(doc){
 var win=doc.defaultView, all=doc.body?doc.body.getElementsByTagName('*'):[], i, el, p;
 for(i=0;i<all.length;i++){
  el=all[i]; if(el.ownerSVGElement) continue;
  p=win.getComputedStyle(el).position;
  if(p==='fixed') el.style.setProperty('display','none','important');
  else if(p==='sticky') el.style.setProperty('position','static','important');
 }
}
function toDataUrl(src){
 return Promise.race([fetch(src,{mode:'cors',credentials:'omit'}).then(function(r){if(!r.ok) throw new Error('img');return r.blob();}).then(function(b){
  return new Promise(function(res,rej){var fr=new FileReader();fr.onload=function(){res(fr.result);};fr.onerror=rej;fr.readAsDataURL(b);});
 }),wait(8000).then(function(){throw new Error('timeout');})]);
}
function imgDone(im){
 if(im.complete&&im.naturalWidth) return Promise.resolve();
 return Promise.race([new Promise(function(r){im.addEventListener('load',r);im.addEventListener('error',r);}),wait(4000)]);
}
/* 그림은 파일 안에 넣습니다(SVG 안에서는 인터넷 주소의 그림을 불러올 수 없습니다). 불러오지 못한 그림은 같은 크기의 빈칸으로 둡니다 */
async function inlineImages(doc){
 var ims=arr(doc.images), i, im, src, r, u;
 for(i=0;i<ims.length;i++){
  im=ims[i]; im.removeAttribute('loading');
  src=im.currentSrc||im.src||'';
  if(!src){continue;}
  if(/^data:/i.test(src)){if(im.hasAttribute('srcset')){im.removeAttribute('srcset');im.removeAttribute('sizes');im.src=src;} await imgDone(im); continue;}
  r=im.getBoundingClientRect(); u=null;
  try{u=await toDataUrl(src);}catch(e){}
  im.removeAttribute('srcset'); im.removeAttribute('sizes');
  if(u){im.src=u; await imgDone(im);}
  else{im.style.setProperty('width',r.width+'px','important');im.style.setProperty('height',r.height+'px','important');im.src=BLANK;}
 }
 arr(doc.querySelectorAll('picture source')).forEach(function(s){s.parentNode.removeChild(s);});
}
/* SVG로 옮길 수 없는 요소를 같은 크기의 그림이나 빈칸으로 바꿉니다. 바꾼 뒤에 배치를 재므로 SVG와 배치가 같습니다 */
function boxStyle(cs,r){
 var dp=cs.display==='inline'?'inline-block':cs.display;
 return 'display:'+dp+'!important;box-sizing:border-box!important;width:'+r.width+'px!important;height:'+r.height+'px!important;max-width:none!important;min-width:0!important;'
  +'vertical-align:'+cs.verticalAlign+';float:'+cs.cssFloat+';margin:'+cs.marginTop+' '+cs.marginRight+' '+cs.marginBottom+' '+cs.marginLeft+';border:0;padding:0;';
}
function staticize(doc){
 var win=doc.defaultView;
 arr(doc.querySelectorAll('canvas')).forEach(function(cv){
  var cs=win.getComputedStyle(cv), r=cv.getBoundingClientRect(), u=null, im=doc.createElement('img');
  try{u=cv.toDataURL('image/png');}catch(e){}
  im.src=u||BLANK; im.alt=''; if(cv.className) im.className=cv.className;
  im.setAttribute('style',boxStyle(cs,r)+'border-radius:'+cs.borderRadius);
  cv.parentNode.replaceChild(im,cv);
 });
 /* 소리 재생 막대는 PDF에서 쓸 수 없어 뺍니다. 동영상과 삽입 화면은 같은 크기의 칸에 이름만 남깁니다 */
 arr(doc.querySelectorAll('audio')).forEach(function(x){if(x.parentNode) x.parentNode.removeChild(x);});
 arr(doc.querySelectorAll('video,iframe,object,embed')).forEach(function(x){
  if(!x.parentNode) return;
  var cs=win.getComputedStyle(x), r=x.getBoundingClientRect(), sp=doc.createElement('span');
  if(cs.display==='none'||r.height<2){sp.setAttribute('style','display:none');}
  else{
   sp.setAttribute('style',boxStyle(cs,r).replace(/display:(inline-block|block)!important/,function(m,v){return 'display:'+(v==='block'?'flex':'inline-flex')+'!important';})
    +'align-items:center;justify-content:center;background:#f1efe9;border-radius:8px;color:#8a857c;font-size:13px;overflow:hidden');
   if(r.height>=36) sp.textContent=x.tagName==='VIDEO'?'동영상 (PDF에는 담기지 않습니다)':'삽입된 화면 (PDF에는 담기지 않습니다)';
  }
  x.parentNode.replaceChild(sp,x);
 });
 /* 입력 칸, 체크 상자, 선택 상자의 지금 값을 속성으로 남깁니다(SVG에는 속성만 옮겨 갑니다) */
 arr(doc.querySelectorAll('input,textarea,select')).forEach(function(a){
  if(a.tagName==='INPUT'){if(a.type==='checkbox'||a.type==='radio'){if(a.checked)a.setAttribute('checked','');else a.removeAttribute('checked');}else if(a.type!=='file') a.setAttribute('value',a.value);}
  else if(a.tagName==='TEXTAREA') a.textContent=a.value;
  else arr(a.options).forEach(function(o){if(o.selected)o.setAttribute('selected','');else o.removeAttribute('selected');});
 });
}
async function prep(doc,o){
 var win=doc.defaultView;
 await fontsReady(doc,2500); await wait(o.front?30:300);       /* 리포트 안의 스크립트가 내용을 다 그리기를 기다립니다 */
 if(o.reveal) reveal(doc);
 consolidate(doc);
 freeze(doc);
 staticize(doc);
 await inlineImages(doc);
 await fontsReady(doc,2500); await wait(40);
 void (doc.documentElement&&doc.documentElement.offsetHeight);
 await wait(40);
 if(!win) throw new Error('frame');
}

/* ── 2. 쪽 나눌 자리 정하기 ──
   길이 구간마다 '자르면 생기는 벌점'을 매기고, 쪽 아래 남는 빈칸 벌점과 더해 가장 작은 자리를 고릅니다.
   - 글줄 · 그림 · 버튼 · 입력 칸: 자르지 않음
   - 테두리나 배경이 있는 칸(카드 등): 한 쪽에 들어가면 자르지 않고 다음 쪽으로 넘김. 한 쪽보다 길면 안쪽 칸 사이에서 나눔
   - 문단: 짧으면 통째로 넘기고, 길면 줄 사이에서 나누되 한 줄만 따로 남지 않게 함
   - 제목: 바로 뒤 내용과 같은 쪽에 둠
   - 리포트의 break-inside: avoid, break-before: page도 따릅니다
   - 여러 쪽에 걸친 표는 이어지는 쪽 맨 위에 머리줄을 다시 넣습니다 */
var INF=1e7, FORCE=/^(page|left|right|recto|verso|always)$/;
var ATOM={IMG:1,SVG:1,CANVAS:1,VIDEO:1,AUDIO:1,IFRAME:1,OBJECT:1,EMBED:1,INPUT:1,SELECT:1,TEXTAREA:1,BUTTON:1,PROGRESS:1,METER:1,PICTURE:1};
function rgba(s){
 var m=/rgba?\(([^)]+)\)/.exec(s||''); if(!m) return null;
 var p=m[1].split(/[\s,\/]+/).filter(Boolean).map(parseFloat);
 return [p[0],p[1],p[2],p.length>3?p[3]:1];
}
function side(w,s,c){if(parseFloat(w)<0.5||s==='none'||s==='hidden') return false; var a=rgba(c); return !a||a[3]>0.08;}
function deco(cs){
 if(cs.backgroundImage&&cs.backgroundImage!=='none') return true;
 if(cs.boxShadow&&cs.boxShadow!=='none') return true;
 var bc=cs.backgroundColor||'', a=rgba(bc);
 if(a?(a[3]>0.04&&!(a[0]>=250&&a[1]>=250&&a[2]>=250)):(bc&&bc!=='transparent')) return true;
 return side(cs.borderTopWidth,cs.borderTopStyle,cs.borderTopColor)||side(cs.borderBottomWidth,cs.borderBottomStyle,cs.borderBottomColor)
  ||side(cs.borderLeftWidth,cs.borderLeftStyle,cs.borderLeftColor)||side(cs.borderRightWidth,cs.borderRightStyle,cs.borderRightColor);
}
function boxPen(h){return h<=PAGE*0.3?400:h<=PAGE*0.6?150:h<=PAGE*0.9?40:h<=PAGE?14:2;}
function isHead(el,cs,tag,bfs,h){
 if(/^H[1-6]$/.test(tag)||tag==='SUMMARY'||tag==='CAPTION'||tag==='DT'||tag==='LEGEND'||el.getAttribute('role')==='heading') return true;
 if(!/^(block|flex|grid|list-item|table|flow-root)$/.test(cs.display)) return false;
 var fw=parseInt(cs.fontWeight,10)||400, fs=parseFloat(cs.fontSize)||bfs, lh=parseFloat(cs.lineHeight)||fs*1.45;
 if(fw<600||fs<Math.max(bfs*1.12,15.5)||h>lh*2.6) return false;
 var tx=(el.textContent||'').trim().length;
 return tx>0&&tx<=80;
}
function blockOf(el,win,cache){
 var e=el, path=[];
 while(e&&e.nodeType===1){
  if(cache.has(e)){var b=cache.get(e);path.forEach(function(x){cache.set(x,b);});return b;}
  path.push(e);
  var d=win.getComputedStyle(e).display;
  if(!/^inline|^contents$|^ruby/.test(d)){path.forEach(function(x){cache.set(x,e);});return e;}
  e=e.parentElement;
 }
 return null;
}
function measure(doc){
 var win=doc.defaultView, body=doc.body, soft=[], hard=[], vis=[], forced=[], links=[], heads=[], tables=[], theads=[];
 var bfs=parseFloat(win.getComputedStyle(body).fontSize)||15;
 var all=body.getElementsByTagName('*'), i, el, cs, r, t, b, h, tag, pen;
 for(i=0;i<all.length;i++){
  el=all[i]; if(el.ownerSVGElement) continue;
  cs=win.getComputedStyle(el);
  if(cs.display==='none') continue;
  r=el.getBoundingClientRect(); t=r.top; b=r.bottom; h=b-t;
  if(h<0.5||r.width<0.5) continue;
  tag=el.tagName.toUpperCase();
  if(FORCE.test(cs.breakBefore||'')||FORCE.test(cs.pageBreakBefore||'')) forced.push(t);
  if(FORCE.test(cs.breakAfter||'')||FORCE.test(cs.pageBreakAfter||'')) forced.push(b);
  if(el.hasAttribute('data-pdf-link')) links.push({k:+el.getAttribute('data-pdf-link'),t:t,b:b,l:r.left,r:r.right});
  if(cs.visibility==='hidden') continue;
  if(ATOM[tag]){hard.push([t,b,h<=PAGE?INF:1]); vis.push([t,b]); continue;}
  pen=0;
  var dc=deco(cs);
  if(dc){vis.push([t,b]); pen=boxPen(h);}
  if(/avoid/.test(cs.breakInside||'')||/avoid/.test(cs.pageBreakInside||'')) pen=Math.max(pen,h<=PAGE?600:2);
  if(tag==='TR') pen=Math.max(pen,h<=PAGE?300:2);
  if(tag==='TABLE') tables.push(el);
  if(pen){
   soft.push([t,b,pen]);
   /* 한 쪽보다 긴 칸은 나누되, 위나 아래에 조금만 남지 않게 합니다 */
   if(pen<=2){soft.push([t,t+PAGE*0.12,30]); soft.push([b-PAGE*0.12,b,30]);}
  }
  if(isHead(el,cs,tag,bfs,h)) heads.push([t,b]);
 }
 /* 표의 머리줄은 첫 줄과 같은 쪽에 둡니다 */
 tables.forEach(function(tb){
  var th=tb.tHead, row=tb.tBodies&&tb.tBodies[0]&&tb.tBodies[0].rows[0];
  if(th&&row){var a=th.getBoundingClientRect(), z=row.getBoundingClientRect(); if(z.bottom-a.top<=PAGE) soft.push([a.top,z.bottom,900]);}
  if(th){var hb=th.getBoundingClientRect(), T=tb.getBoundingClientRect(); if(hb.height>0&&hb.height<=PAGE*0.2) theads.push([T.top,T.bottom,hb.top,hb.bottom]);}
 });
 /* 글줄 */
 var tw=doc.createTreeWalker(body,NodeFilter.SHOW_TEXT,null), n, rg=doc.createRange(), rs, k, q, cache=new Map(), lines=new Map();
 while((n=tw.nextNode())){
  if(!/\S/.test(n.data)) continue;
  var pe=n.parentElement; if(!pe||pe.ownerSVGElement||pe.closest('svg,script,style,noscript,template,textarea,select,button')) continue;
  rg.selectNodeContents(n); rs=rg.getClientRects();
  var blk=null;
  for(k=0;k<rs.length;k++){
   q=rs[k]; if(q.height<0.5||q.width<0.5) continue;
   hard.push([q.top,q.bottom,INF]); vis.push([q.top,q.bottom]);
   if(!blk) blk=blockOf(pe,win,cache);
   if(blk){var L=lines.get(blk); if(!L){L=[];lines.set(blk,L);} L.push([q.top,q.bottom]);}
  }
 }
 /* 문단: 줄 사이에서 나누면 벌점, 첫 줄이나 마지막 줄만 따로 남으면 더 큰 벌점 */
 lines.forEach(function(L){
  L.sort(function(a,b){return a[0]-b[0];});
  var m=[], c=null;
  L.forEach(function(x){if(c&&x[0]<c[1]-1){if(x[1]>c[1])c[1]=x[1];if(x[0]<c[0])c[0]=x[0];}else{c=[x[0],x[1]];m.push(c);}});
  if(m.length<2) return;
  var z=m.length-1;
  soft.push([m[0][0],m[z][1],6]);
  soft.push([m[0][0],m[1][0]+0.6,40]);
  soft.push([m[z-1][1]-0.6,m[z][1],40]);
 });
 /* 제목은 바로 뒤 내용(세 줄쯤)과 같은 쪽에 둡니다 */
 if(heads.length){
  var vs=vis.slice().sort(function(a,b){return a[0]-b[0];});
  heads.forEach(function(hd){
   var j, nx=null;
   for(j=0;j<vs.length;j++){if(vs[j][0]>=hd[1]-0.5){nx=vs[j];break;}}
   if(!nx||nx[0]>hd[1]+PAGE*0.3) return;
   var e=Math.min(nx[0]+Math.min(nx[1]-nx[0],bfs*1.7*3),hd[1]+PAGE*0.35);
   if(e-hd[0]<=PAGE*0.6) soft.push([hd[0],e,900]);
  });
 }
 var start=Infinity, end=0;
 vis.forEach(function(v){if(v[0]<start)start=v[0];if(v[1]>end)end=v[1];});
 if(!vis.length){start=0;end=40;}
 forced=forced.filter(function(x,i,a){return a.indexOf(x)===i;}).sort(function(a,b){return a-b;});
 return {soft:soft,hard:hard,vis:vis,forced:forced,links:links,theads:theads,start:Math.max(0,start),end:end,docH:Math.ceil(doc.documentElement.getBoundingClientRect().height)};
}
function bestBreak(iv,y,lim){
 var lo=y+PAGE*0.08, cand=[lim], act=[], i, a, j;
 for(i=0;i<iv.length;i++){
  a=iv[i]; if(a[0]>=lim) break; if(a[1]<=y) continue;
  act.push(a);
  if(a[0]>lo&&a[0]<lim) cand.push(a[0]);
  if(a[1]>lo&&a[1]<lim) cand.push(a[1]);
 }
 var bc=lim, bv=Infinity;
 for(i=0;i<cand.length;i++){
  var c=cand[i], v=14*(lim-c)/PAGE;
  for(j=0;j<act.length&&v<bv;j++){a=act[j]; if(a[0]<c-0.5&&a[1]>c+0.5) v+=a[2];}
  if(v<bv-1e-9||(Math.abs(v-bv)<=1e-9&&c>bc)){bv=v;bc=c;}
 }
 return bc;
}
function spans(vis,c){for(var i=0;i<vis.length;i++){if(vis[i][0]<c-0.5&&vis[i][1]>c+0.5) return true;} return false;}
function paginate(m){
 var iv=m.soft.concat(m.hard).sort(function(a,b){return a[0]-b[0];}), out=[], y=m.start, end=m.end, guard=0, i;
 while(y<end-0.5&&guard++<600){
  /* 표 중간에서 시작하는 쪽: 맨 위에 그 표의 머리줄을 다시 넣고, 그만큼 쪽 높이를 줄입니다 */
  var hd=null;
  if(out.length) m.theads.forEach(function(t){if(t[3]<=y+0.5&&y<t[1]-2&&(!hd||t[2]>hd[0])) hd=[Math.floor(t[2]),Math.ceil(t[3])];});
  var lim=y+PAGE-2*PAD-(hd?hd[1]-hd[0]:0), c=null;
  for(i=0;i<m.forced.length;i++){if(m.forced[i]>y+2&&m.forced[i]<=lim&&m.forced[i]<end-0.5){c=m.forced[i];break;}}
  if(c==null&&end<=lim+0.5){out.push({s:y,e:end,n:Infinity,cut:false,hd:hd});break;}
  if(c==null) c=bestBreak(iv,y,lim);
  if(c<=y+1) c=lim;
  var cut=spans(m.vis,c);
  if(cut){
   /* 카드 안을 나눌 때는 두 글줄 사이 빈칸의 가운데에서 나눕니다(위아래 글자 끝이 잘리지 않게) */
   var gb=-Infinity, gt=Infinity;
   m.hard.forEach(function(h){if(h[1]<=c+0.5&&h[1]>gb)gb=h[1]; if(h[0]>=c-0.5&&h[0]<gt)gt=h[0];});
   if(gt>gb&&gt-gb<80&&gb>y+1){var mid=(gb+gt)/2; if(mid<=lim) c=mid;}
  }
  var e=c, nx=c;
  if(!cut){
   /* 자른 자리가 빈칸이면: 이 쪽은 마지막 내용(앞 쪽에서 이어진 칸 포함)까지, 다음 쪽은 다음 내용부터 */
   e=y; nx=end;
   m.vis.forEach(function(v){if(v[1]<=c+0.5&&v[1]>e&&v[1]>y+0.5)e=v[1]; if(v[0]>=c-0.5&&v[0]<nx)nx=v[0];});
   if(e<=y) e=c;
  }
  out.push({s:y,e:e,n:nx,cut:cut,hd:hd});
  y=nx;
 }
 /* 쪽 가장자리의 그림자와 글자 끝이 잘리지 않게 여백을 조금 둡니다(이웃 쪽과 겹치지 않는 만큼만) */
 var H=m.docH||Infinity;
 return out.map(function(p,k){
  var pv=k?out[k-1]:null, s=p.s, e=p.e;
  if(!pv) s=Math.max(0,s-PAD); else if(!pv.cut) s=Math.max(pv.e,s-PAD);
  if(!p.cut) e=Math.min(p.n,e+PAD,H);
  s=Math.floor(s); e=Math.ceil(e);
  var cap=PAGE-(p.hd?p.hd[1]-p.hd[0]:0);
  if(e-s>cap) e=s+cap;
  return {s:s,e:Math.max(s+1,e),hd:p.hd};
 });
}

/* ── 3. SVG로 옮겨 쪽마다 그리기 ── */
function serialize(doc){
 var cl=doc.documentElement.cloneNode(true);
 arr(cl.querySelectorAll('script,noscript,link,base,meta[http-equiv]')).forEach(function(x){x.parentNode.removeChild(x);});
 var x=new XMLSerializer().serializeToString(cl);
 return x.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g,'');
}
function painter(doc){
 var fs=parseFloat(doc.defaultView.getComputedStyle(doc.documentElement).fontSize)||16;
 return {enc:encodeURIComponent(serialize(doc)),fs:fs};
}
function draw(P,s,h){
 var svg1='<svg xmlns="http://www.w3.org/2000/svg" width="'+VW+'" height="'+h+'" style="font-size:'+P.fs+'px;background:none">'
  +'<foreignObject x="0" y="0" width="'+VW+'" height="'+h+'">'
  +'<div xmlns="http://www.w3.org/1999/xhtml" style="position:relative;top:'+(-s)+'px;width:'+VW+'px;margin:0;padding:0;font-size:medium">';
 var svg2='</div></foreignObject></svg>';
 var url='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg1)+P.enc+encodeURIComponent(svg2);
 return new Promise(function(res,rej){
  var im=new Image();
  im.onload=function(){
   function go(){
    try{
     var cv=document.createElement('canvas'); cv.width=Math.round(VW*SCALE); cv.height=Math.max(1,Math.round(h*SCALE));
     var c=cv.getContext('2d'); c.fillStyle='#fff'; c.fillRect(0,0,cv.width,cv.height); c.drawImage(im,0,0,cv.width,cv.height);
     res(cv);
    }catch(e){rej(e);}
   }
   var p=im.decode?im.decode().catch(function(){}):Promise.resolve();
   p.then(function(){
    /* Safari는 SVG 안의 그림을 처음 그릴 때 빠뜨리는 일이 있어, 한 번 그려 둔 뒤 다시 그립니다 */
    if(SAFARI){try{var t=document.createElement('canvas');t.width=t.height=2;t.getContext('2d').drawImage(im,0,0,2,2);}catch(e){} setTimeout(go,80);}
    else go();
   });
  };
  im.onerror=function(){rej(new Error('svg'));};
  im.src=url;
 });
}
function jpeg(cv,q){
 return new Promise(function(res,rej){
  if(cv.toBlob) cv.toBlob(function(b){b?res(b):rej(new Error('jpeg'));},'image/jpeg',q);
  else{try{var d=cv.toDataURL('image/jpeg',q),s=atob(d.split(',')[1]),u=new Uint8Array(s.length);for(var i=0;i<s.length;i++)u[i]=s.charCodeAt(i);res(new Blob([u],{type:'image/jpeg'}));}catch(e){rej(e);}}
 });
}
/* 바닥글의 한국어 글자는 PDF 기본 글꼴에 없어 작은 그림으로 넣습니다 */
async function label(pdf,text){
 var fs=30, cv=document.createElement('canvas'), c=cv.getContext('2d'), f='500 '+fs+'px '+FONT;
 c.font=f; var w=Math.ceil(c.measureText(text).width)+12;
 cv.width=w; cv.height=Math.round(fs*1.45); c=cv.getContext('2d');
 c.fillStyle='#fff'; c.fillRect(0,0,cv.width,cv.height); c.font=f; c.fillStyle='#8a857c'; c.textBaseline='middle'; c.fillText(text,2,cv.height/2+1);
 var b=await jpeg(cv,0.92), o={ref:pdf.jpeg(b,cv.width,cv.height),w:cv.width,h:cv.height}; cv.width=cv.height=0;
 return o;
}

/* 한 문서(리포트 또는 목차)를 PDF 쪽으로 만듭니다. dry이면 쪽 수만 셉니다 */
async function renderDoc(pdf,html,o,ui){
 var f=await frame(html);
 try{
  var doc=f.contentDocument; if(!doc||!doc.body) throw new Error('load');
  await prep(doc,o); ui.check();
  var m=measure(doc), sl=paginate(m);
  if(o.dry) return {count:sl.length};
  var P=painter(doc), first=pdf.pages.length, i;
  for(i=0;i<sl.length;i++){
   ui.check();
   var s=sl[i].s, e=sl[i].e, h=e-s, hd=sl[i].hd, H=hd?hd[1]-hd[0]:0;
   var cv=await draw(P,s,h); ui.check();
   if(hd){
    var hc=await draw(P,hd[0],H), cc=document.createElement('canvas'), x=cc.getContext('2d');
    cc.width=cv.width; cc.height=hc.height+cv.height; x.drawImage(hc,0,0); x.drawImage(cv,0,hc.height);
    hc.width=hc.height=0; cv.width=cv.height=0; cv=cc;
   }
   var blob=await jpeg(cv,JQ), ref=pdf.jpeg(blob,cv.width,cv.height); cv.width=cv.height=0;
   var lk=[];
   if(o.linkTo) m.links.forEach(function(l){
    if(l.t<s-1||l.b>e+1) return;
    var to=o.linkTo(l.k); if(to==null) return;
    lk.push({to:to,rect:[(ML+l.l*MM)*PT,(PH-MT-(l.b-s+H)*MM)*PT,(ML+l.r*MM)*PT,(PH-MT-(l.t-s+H)*MM)*PT]});
   });
   pdf.page({img:ref,h:h+H,foot:o.foot||null,links:lk});
   ui.page();
  }
  return {first:first,count:sl.length};
 }finally{if(f.parentNode) f.parentNode.removeChild(f);}
}

/* ── 4. PDF 작성기 ──
   JPEG 그림은 받은 그대로(DCTDecode) 넣고, 쪽 번호는 PDF 기본 글꼴(Helvetica)로 씁니다.
   한국어 제목(책갈피, 문서 정보)은 UTF-16으로 넣습니다. */
function f2(v){return String(Math.round(v*100)/100);}
function hex(s){s=String(s||'');var h='FEFF',i;for(i=0;i<s.length;i++)h+=('000'+s.charCodeAt(i).toString(16).toUpperCase()).slice(-4);return '<'+h+'>';}
function pdfDate(){
 var t=new Date(),p=function(n){return (n<10?'0':'')+n;},z=-t.getTimezoneOffset(),sg=z>=0?'+':'-';z=Math.abs(z);
 return 'D:'+t.getFullYear()+p(t.getMonth()+1)+p(t.getDate())+p(t.getHours())+p(t.getMinutes())+p(t.getSeconds())+sg+p(Math.floor(z/60))+"'"+p(z%60)+"'";
}
function rndHex(){var a=new Uint8Array(16),s='',i;try{crypto.getRandomValues(a);}catch(e){for(i=0;i<16;i++)a[i]=Math.floor(Math.random()*256);}for(i=0;i<16;i++)s+=('0'+a[i].toString(16)).slice(-2);return s;}
var HELV={'0':556,'1':556,'2':556,'3':556,'4':556,'5':556,'6':556,'7':556,'8':556,'9':556,' ':278,'/':278};
function Pdf(){this.parts=[];this.len=0;this.xref=[];this.n=3;this.pages=[];this.put('%PDF-1.4\n');this.put(new Uint8Array([37,226,227,207,211,10]));}
Pdf.prototype.put=function(x){this.parts.push(x);this.len+=typeof x==='string'?x.length:(x.size!=null?x.size:x.byteLength);};
Pdf.prototype.alloc=function(){return ++this.n;};
Pdf.prototype.obj=function(n,body){this.xref[n]=this.len;this.put(n+' 0 obj\n'+body+'\nendobj\n');};
Pdf.prototype.jpeg=function(blob,w,h){
 var n=this.alloc(); this.xref[n]=this.len;
 this.put(n+' 0 obj\n<< /Type /XObject /Subtype /Image /Width '+w+' /Height '+h+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+blob.size+' >>\nstream\n');
 this.put(blob); this.put('\nendstream\nendobj\n');
 return n;
};
Pdf.prototype.page=function(p){this.pages.push(p);return this.pages.length-1;};
Pdf.prototype.outline=function(items,refs,pos){
 var self=this, root=this.alloc(), top=FH(items,root);
 function dest(p){var k=pos[p];return k==null?'':' /Dest ['+refs[k]+' 0 R /FitH '+f2(PH*PT)+']';}
 function FH(list,parent){
  var nums=list.map(function(){return self.alloc();}), vis=0;
  list.forEach(function(it,i){
   var kids=it.kids&&it.kids.length?FH(it.kids,nums[i]):null;
   self.obj(nums[i],'<< /Title '+hex(it.t)+' /Parent '+parent+' 0 R'+(i?' /Prev '+nums[i-1]+' 0 R':'')+(i<list.length-1?' /Next '+nums[i+1]+' 0 R':'')
    +(kids?' /First '+kids.first+' 0 R /Last '+kids.last+' 0 R /Count '+(it.open?kids.count:-kids.count):'')+dest(it.p)+' >>');
   vis+=1+(kids&&it.open?kids.count:0);
  });
  return {first:nums[0],last:nums[nums.length-1],count:vis};
 }
 this.obj(root,'<< /Type /Outlines /First '+top.first+' 0 R /Last '+top.last+' 0 R /Count '+top.count+' >>');
 return root;
};
Pdf.prototype.finish=function(o){
 var self=this, order=o.order||this.pages.map(function(x,i){return i;}), N=order.length, pos={}, i;
 order.forEach(function(pi,k){pos[pi]=k;});
 var font=this.alloc(); this.obj(font,'<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
 var refs=order.map(function(){return self.alloc();});
 order.forEach(function(pi,k){
  var p=self.pages[pi], iw=CW*PT, ih=p.h*MM*PT, s='', xo='/I0 '+p.img+' 0 R';
  s+='q '+f2(iw)+' 0 0 '+f2(ih)+' '+f2(ML*PT)+' '+f2((PH-MT)*PT-ih)+' cm /I0 Do Q\n';
  if(p.foot){var L=p.foot, lh=3.0*PT, lw=lh*L.w/L.h; s+='q '+f2(lw)+' 0 0 '+f2(lh)+' '+f2(ML*PT)+' '+f2(7.0*PT)+' cm /L0 Do Q\n'; xo+=' /L0 '+L.ref+' 0 R';}
  var num=(k+1)+' / '+N, fs=7.5, tw=0, j; for(j=0;j<num.length;j++) tw+=HELV[num[j]]||556; tw=tw*fs/1000;
  s+='BT /F1 '+fs+' Tf 0.541 0.522 0.486 rg '+f2((PW-MR)*PT-tw)+' '+f2(7.9*PT)+' Td ('+num+') Tj ET\n';
  var cs=self.alloc(); self.obj(cs,'<< /Length '+s.length+' >>\nstream\n'+s+'endstream');
  var an=[];
  (p.links||[]).forEach(function(l){
   var tk=pos[l.to]; if(tk==null) return;
   var a=self.alloc(); self.obj(a,'<< /Type /Annot /Subtype /Link /Rect ['+l.rect.map(f2).join(' ')+'] /Border [0 0 0] /Dest ['+refs[tk]+' 0 R /FitH '+f2(PH*PT)+'] >>'); an.push(a+' 0 R');
  });
  self.obj(refs[k],'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+f2(PW*PT)+' '+f2(PH*PT)+'] /Resources << /XObject << '+xo+' >> /Font << /F1 '+font+' 0 R >> /ProcSet [/PDF /Text /ImageC] >> /Contents '+cs+' 0 R'+(an.length?' /Annots ['+an.join(' ')+']':'')+' >>');
 });
 var ol=o.outline&&o.outline.length?this.outline(o.outline,refs,pos):0;
 this.obj(2,'<< /Type /Pages /Kids ['+refs.map(function(r){return r+' 0 R';}).join(' ')+'] /Count '+N+' >>');
 this.obj(1,'<< /Type /Catalog /Pages 2 0 R'+(ol?' /Outlines '+ol+' 0 R /PageMode /UseOutlines':'')+' /Lang (ko-KR) /ViewerPreferences << /DisplayDocTitle true >> >>');
 this.obj(3,'<< /Title '+hex(o.title)+' /Author '+hex('Sophia Deutsch Akademie')+' /Creator '+hex('SODA 학습 포탈')+' /Producer (SODA LERNPORTAL) /CreationDate ('+pdfDate()+') >>');
 var start=this.len, cnt=this.n+1, x='xref\n0 '+cnt+'\n0000000000 65535 f \n';
 for(i=1;i<cnt;i++) x+=('0000000000'+this.xref[i]).slice(-10)+' 00000 n \n';
 var id=rndHex();
 x+='trailer\n<< /Size '+cnt+' /Root 1 0 R /Info 3 0 R /ID [<'+id+'> <'+id+'>] >>\nstartxref\n'+start+'\n%%EOF\n';
 this.put(x);
 return new Blob(this.parts,{type:'application/pdf'});
};

/* ── 표지와 목차 ── */
var FRONT_CSS='*{box-sizing:border-box}'
 +'body{margin:0;background:#fff;color:#262220;font:15px/1.6 '+FONT+';word-break:keep-all;overflow-wrap:anywhere}'
 +'.fp{padding:2px 2px 8px}'
 +'.brand{display:flex;align-items:center;gap:10px;margin:0 0 20px;font-size:12.5px;font-weight:700;letter-spacing:.08em;color:#6b665f;line-height:1.35}'
 +'.brand svg{width:22px;height:26px;flex:none}.brand small{display:block;font-weight:500;letter-spacing:0;font-size:12px}'
 +'.hero{background:#2E3A55;color:#fff;border-radius:16px;padding:28px 30px 26px;margin:0 0 16px}'
 +'.hero .k{margin:0 0 4px;font-size:13.5px;font-weight:700;letter-spacing:.04em;opacity:.78}'
 +'.hero h1{margin:0;font-size:34px;line-height:1.25;letter-spacing:.01em}'
 +'.hero .m{margin:10px 0 0;font-size:14px;opacity:.86}'
 +'.sum{display:grid;grid-template-columns:repeat(5,1fr);gap:8px;margin:0 0 24px}'
 +'.sum div{border:1px solid #e3e0d8;border-radius:12px;padding:9px 12px 8px;line-height:1.35}'
 +'.sum b{display:block;font-size:21px;color:#2E3A55}.sum span{font-size:12.5px;color:#6b665f;font-weight:600}'
 +'h2.toc{margin:0 0 4px;font-size:19px;color:#2E3A55}'
 +'h3.ch{display:flex;align-items:baseline;justify-content:space-between;margin:20px 0 2px;padding:0 2px 6px;border-bottom:2px solid #2E3A55;font-size:16.5px;line-height:1.4}'
 +'h3.ch span{font-size:13px;color:#6b665f;font-weight:600}'
 +'h4.grp{margin:12px 2px 2px;font-size:13px;font-weight:700;color:#2E3A55;letter-spacing:.02em}'
 +'.row{display:grid;grid-template-columns:64px minmax(0,1fr) auto 40px;align-items:baseline;column-gap:12px;padding:7px 2px;border-bottom:1px solid #ebe8e1;font-size:14.5px;line-height:1.5}'
 +'.row .n{font-weight:700;color:#2E3A55;white-space:nowrap}'
 +'.row .d{color:#8a857c;font-size:12.5px;white-space:nowrap;font-variant-numeric:tabular-nums}'
 +'.row .p{text-align:right;font-weight:700;font-variant-numeric:tabular-nums;color:#262220}'
 +'.how{margin:22px 0 0;font-size:12.5px;color:#8a857c;line-height:1.6}';
function frontDoc(o,pageOf){
 var meta=[o.level?'현재 레벨 '+o.level:'','리포트 '+o.total+'개',o.pages?o.pages+'쪽':'','내려받은 날 '+o.date].filter(Boolean).join(' · ');
 var h='<div class="fp"><div class="brand">'+LOGO+'<span>SOPHIA DEUTSCH AKADEMIE<small>학습 포탈</small></span></div>'
  +'<div class="hero"><p class="k">'+esc(o.title)+'</p><h1>'+esc(o.name)+'</h1><p class="m">'+esc(meta)+'</p></div>';
 if(o.cats.length>1) h+='<div class="sum">'+o.cats.map(function(c){return '<div><b>'+c.count+'</b><span>'+esc(c.name)+'</span></div>';}).join('')+'</div>';
 h+='<h2 class="toc">목차</h2>';
 o.cats.forEach(function(c){
  if(o.cats.length>1) h+='<h3 class="ch">'+esc(c.name)+'<span>'+c.count+'개</span></h3>';
  c.groups.forEach(function(gr,gi){
   if(gr.name) h+='<h4 class="grp"'+(o.cats.length>1||gi?'':' style="margin-top:6px"')+'>'+esc(gr.name)+'</h4>';
   gr.items.forEach(function(it){
    h+='<div class="row" data-pdf-link="'+it.k+'"><span class="n">'+esc(it.label)+'</span><span class="t">'+esc(it.title||c.name)+'</span><span class="d">'+esc(it.date)+'</span><span class="p">'+(pageOf?pageOf(it):'000')+'</span></div>';
   });
  });
 });
 h+='<p class="how">목차의 리포트를 누르면 그 쪽으로 이동합니다. 리포트마다 새 쪽에서 시작합니다.</p></div>';
 return '<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><title>목차</title><style>'+FRONT_CSS+'</style></head><body>'+h+'</body></html>';
}

/* ── PDF 만들기 ──
   spec: {one: 리포트} 또는 {cats: 분류 목록, all: 전체 여부} */
async function make(d,spec,ui){
 var name=String(d.name||'학생'), stamp=today(), pdf=new Pdf(), labels={};
 async function foot(t){if(!labels[t]) labels[t]=await label(pdf,t); return labels[t];}
 if(spec.one){
  var it=spec.one;
  ui.progress({i:0,n:1});
  await renderDoc(pdf,it.html,{foot:await foot(footText(name,it)),reveal:true},ui);
  var nb=oneBase(name,it);
  return {blob:pdf.finish({title:nb}),name:nb+'.pdf',pages:pdf.pages.length,reports:1};
 }
 var cats=spec.cats, items=flat(cats), i;
 items.forEach(function(x,k){x.k=k;});
 for(i=0;i<items.length;i++){
  ui.progress({i:i,n:items.length});
  var r=await renderDoc(pdf,items[i].html,{foot:await foot(footText(name,items[i])),reveal:true},ui);
  items[i].first=r.first; items[i].count=r.count;
 }
 ui.progress({front:true,n:items.length});
 var title=spec.all?'학습 리포트 전체':cats[0].name+' 리포트', R=pdf.pages.length;
 var info={name:name,level:d.level,title:title,date:stamp,total:items.length,cats:cats};
 var F=(await renderDoc(pdf,frontDoc(info,null),{dry:true,front:true},ui)).count;
 info.pages=R+F;
 var fr=await renderDoc(pdf,frontDoc(info,function(x){return x.first+F+1;}),{front:true,foot:await foot(name+' · 목차'),linkTo:function(k){return items[k]?items[k].first:null;}},ui);
 var order=[], j;
 for(j=0;j<fr.count;j++) order.push(fr.first+j);
 for(j=0;j<R;j++) order.push(j);
 var ol=cats.map(function(c){
  var kids=[];
  c.groups.forEach(function(gr){
   var ik=gr.items.map(function(x){return {t:x.label+' · '+(x.title||c.name)+(x.date?' · '+x.date:''),p:x.first};});
   if(gr.name&&c.groups.length>1) kids.push({t:gr.name+' ('+gr.items.length+')',p:gr.items[0].first,kids:ik,open:false});
   else if(gr.name) kids.push({t:gr.name+' ('+gr.items.length+')',p:gr.items[0].first,kids:ik,open:true});
   else kids=kids.concat(ik);
  });
  return {t:c.name+' ('+c.count+')',p:c.groups[0].items[0].first,kids:kids,open:true};
 });
 if(cats.length===1) ol=ol[0].kids;
 ol.unshift({t:'목차',p:fr.first});
 var base=fileBase([name,title,stamp]);
 return {blob:pdf.finish({title:name+' '+title,order:order,outline:ol}),name:base+'.pdf',pages:order.length,reports:items.length};
}

/* ── 진행 창(화면 아래) ── */
var JOB=null, CANCEL={cancel:1}, box=null, lastUrl=null;
function fmtSize(n){return n>=1048576?(Math.round(n/104857.6)/10)+'MB':Math.max(1,Math.round(n/1024))+'KB';}
function jobBox(){
 if(box&&box.parentNode) return box;
 box=document.createElement('div'); box.className='pj'; box.id='pdfjob'; box.setAttribute('role','status'); box.setAttribute('aria-live','polite'); box.hidden=true;
 box.addEventListener('click',function(e){
  var b=e.target.closest&&e.target.closest('[data-a]'); if(!b) return;
  var a=b.getAttribute('data-a');
  if(a==='cancel'&&JOB){JOB.cancel=true;b.disabled=true;b.textContent='취소하는 중…';}
  else if(a==='close') box.hidden=true;
  else if(a==='share'&&box._file){try{navigator.share({files:[box._file],title:box._file.name}).catch(function(){});}catch(err){}}
 });
 document.body.appendChild(box);
 return box;
}
function boxSet(html){var b=jobBox(); b.innerHTML=html; b.hidden=false; return b;}
function setBusy(on){arr(document.querySelectorAll('[data-pdfbtn]')).forEach(function(b){b.disabled=on;});}
function save(name,blob){
 if(lastUrl){try{URL.revokeObjectURL(lastUrl);}catch(e){}}
 var u=lastUrl=URL.createObjectURL(blob);
 if(!IOS){
  var a=document.createElement('a'); a.href=u; a.download=name; a.rel='noopener'; a.style.display='none';
  document.body.appendChild(a); a.click(); setTimeout(function(){if(a.parentNode)a.parentNode.removeChild(a);},4000);
 }
 return u;
}
async function run(d,spec,what){
 if(JOB){boxSet('<div class="pj-h"><b>이미 PDF를 만들고 있습니다</b></div><p class="pj-m">지금 만드는 파일이 끝난 뒤에 다시 눌러 주십시오.</p><div class="pj-a"><button type="button" class="btn" data-a="close">닫기</button></div>');return;}
 var job=JOB={cancel:false}, pages=0, lock=null, t0=Date.now();
 setBusy(true);
 function show(p){
  var pct=p.front?96:p.n>1?Math.min(95,Math.round(((p.i||0)/p.n)*95)):Math.min(90,8+pages*14);
  var st=p.front?'목차를 만드는 중':(p.n>1?'리포트 '+(p.i+1)+'/'+p.n:'리포트를 그리는 중');
  boxSet('<div class="pj-h"><b>PDF를 만드는 중입니다</b><span>'+esc(what)+'</span></div><div class="pj-bar"><i style="width:'+pct+'%"></i></div>'
   +'<p class="pj-m">'+st+(pages?' · '+pages+'쪽':'')+'. 다 만들 때까지 이 화면을 닫지 마십시오.</p><div class="pj-a"><button type="button" class="btn" data-a="cancel">취소</button></div>');
  last=p;
 }
 var last={i:0,n:1};
 try{if(navigator.wakeLock&&navigator.wakeLock.request) lock=await navigator.wakeLock.request('screen');}catch(e){}
 try{
  show({i:0,n:1});
  var out=await make(d,spec,{
   check:function(){if(job.cancel) throw CANCEL;},
   progress:function(p){show(p);},
   page:function(){
    pages++; var w=box&&box.querySelector('.pj-m'), bar=box&&box.querySelector('.pj-bar i');
    if(w&&!last.front) w.textContent=(last.n>1?'리포트 '+(last.i+1)+'/'+last.n:'리포트를 그리는 중')+' · '+pages+'쪽. 다 만들 때까지 이 화면을 닫지 마십시오.';
    if(bar&&last.n===1&&!last.front) bar.style.width=Math.min(90,8+pages*14)+'%';
   }
  });
  var u=save(out.name,out.blob), file=null;
  try{file=new File([out.blob],out.name,{type:'application/pdf'});}catch(e){}
  var canShare=!!(file&&navigator.canShare&&(IOS||/Android/i.test(UA))&&(function(){try{return navigator.canShare({files:[file]});}catch(e){return false;}})());
  var b=boxSet('<div class="pj-h"><b>PDF를 만들었습니다</b><span>'+out.pages+'쪽 · '+fmtSize(out.blob.size)+'</span></div>'
   +'<p class="pj-m">'+esc(out.name)+'<br>'+(IOS?'「PDF 저장」을 누르면 파일을 열거나 저장할 수 있습니다.':'내려받기가 시작되지 않았으면 「PDF 저장」을 누르십시오.')
   +(INAPP?'<br>카카오톡 같은 앱 안의 화면에서는 저장되지 않을 수 있습니다. 그때는 다른 브라우저로 여십시오.':'')+'</p>'
   +'<div class="pj-a"><a class="btn main" href="'+u+'" download="'+esc(out.name)+'">PDF 저장</a>'+(canShare?'<button type="button" class="btn" data-a="share">공유</button>':'')+'<button type="button" class="btn" data-a="close">닫기</button></div>');
  b._file=file;
  b.setAttribute('data-ms',String(Date.now()-t0));
 }catch(e){
  if(e===CANCEL){if(box) box.hidden=true;}
  else{
   try{console.error(e);}catch(_){}
   boxSet('<div class="pj-h"><b>PDF를 만들지 못했습니다</b></div><p class="pj-m">'+(e&&e.message==='svg'?'이 브라우저에서는 리포트를 그림으로 옮기지 못했습니다. Chrome이나 Safari 최신 버전으로 열어 주십시오.':'화면을 새로 고친 뒤 다시 시도해 주십시오. 계속 안 되면 선생님께 알려 주십시오.')+'</p><div class="pj-a"><button type="button" class="btn" data-a="close">닫기</button></div>');
  }
 }finally{
  JOB=null; setBusy(false);
  if(lock){try{lock.release();}catch(e){}}
 }
}

function canPdf(){
 try{return !!(window.XMLSerializer&&window.Blob&&window.URL&&URL.createObjectURL&&'srcdoc' in document.createElement('iframe')&&document.createElement('canvas').getContext);}catch(e){return false;}
}

/* 리포트를 보는 화면의 「PDF로 받기」: 지금 보고 있는 리포트 하나 */
function pdfOne(d,r){
 var html=String(r&&r.html||''), it=null;
 try{it=flat(collect(d)).filter(function(x){return x.html===html;})[0]||null;}catch(e){}
 if(!it) it={label:'',title:String(r&&r.title||''),date:String(r&&r.date||''),html:html,cat:'리포트',group:''};
 run(d,{one:it},(it.cat?it.cat+' · ':'')+(it.label||it.title));
}

/* 화면 위쪽의 접이식 카드. 리포트가 하나도 없으면 아무것도 보이지 않습니다 */
function panelHtml(d){
 if(!canPdf()) return '';
 var cats; try{cats=collect(d);}catch(e){return '';}
 if(!cats.length) return '';
 var n=total(cats), k=0;
 var h='<details class="card dlcard" id="dlc"><summary><span>리포트 PDF 내려받기</span><small>'+n+'개</small></summary><div class="dlbody">'
  +'<button type="button" class="btn dlall" data-k="all" data-pdfbtn>전체 PDF로 받기<small>리포트 '+n+'개를 한 파일로</small></button>';
 if(cats.length>1){
  h+='<div class="dlgrid">';
  cats.forEach(function(c){h+='<button type="button" class="btn" data-k="'+esc(c.key)+'" data-pdfbtn>'+esc(c.name)+'<small>'+c.count+'개</small></button>';});
  h+='</div>';
 }
 h+='<details class="dlone"><summary>리포트 하나씩 받기</summary><div class="dllist">';
 cats.forEach(function(c){
  h+='<p class="dlc">'+esc(c.name)+'</p>';
  c.groups.forEach(function(gr){
   if(gr.name) h+='<p class="dlg">'+esc(gr.name)+'</p>';
   gr.items.forEach(function(it){
    h+='<button type="button" class="dlrow" data-i="'+(k++)+'" data-pdfbtn><span class="tn">'+esc(it.label)+'</span><span class="tt">'+esc(it.title||c.name)+(it.date?'<small>'+esc(it.date)+'</small>':'')+'</span><span class="pdf">PDF</span></button>';
   });
  });
 });
 h+='</div></details>'
  +'<p class="note">전체와 분류 파일은 맨 앞에 목차가 있고, 리포트마다 새 쪽에서 시작합니다. 문단과 카드는 쪽 경계에서 자르지 않고 다음 쪽으로 넘깁니다. 리포트가 많으면 1~2분 걸립니다.</p></div></details>';
 return h;
}
function bind(d){
 var root=document.getElementById('dlc'); if(!root) return;
 root.addEventListener('click',function(e){
  var b=e.target.closest&&e.target.closest('button[data-k],button[data-i]'); if(!b||!root.contains(b)||b.disabled) return;
  var cats; try{cats=collect(d);}catch(err){return;}
  if(b.hasAttribute('data-i')){
   var it=flat(cats)[+b.getAttribute('data-i')]; if(!it) return;
   run(d,{one:it},it.cat+' · '+it.label);
  }else{
   var k=b.getAttribute('data-k'), sel=k==='all'?cats:cats.filter(function(c){return c.key===k;});
   if(!sel.length) return;
   run(d,{cats:sel,all:k==='all'},k==='all'?'전체 · 리포트 '+total(sel)+'개':sel[0].name+' · 리포트 '+sel[0].count+'개');
  }
 });
}

window.HADownload={panelHtml:panelHtml,bind:bind,collect:collect,pdfOne:pdfOne,canPdf:canPdf,make:make,fileName:fileName,
 _t:{measure:measure,paginate:paginate,frame:frame,prep:prep,PAGE:PAGE}};
})();
