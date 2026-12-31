/* SODA-LERNPORTAL(학습 포탈) 성취 평가에 쓰는 학습 앱 기록 읽기
   achieve.js의 "레벨 도달 예상"이 학생 파일(리포트)만으로는 알 수 없는 값을 여기서 받습니다. 기록은 읽기만 하고 고치지 않습니다.
   - VOKALAB: 외운 단어 수, 날마다 늘어난 단어 수와 공부한 시간, 「오늘 복습」에서 다시 맞힌 비율
   - 훈련과 모의고사: Lesetraining · Hörtraining의 처음 푼 정답률, Goethe · telc 모의고사(읽기 · 듣기) 점수, 말하기 연습(SODA Sprechen) 평가 등급
   - 학습 시각: Lehrwerk 앱에서 공부한 5분 칸(soda-act)

   어디에서 읽는가
   - 학생 화면: 이 브라우저의 학습 기록(sync.js가 저장 서버와 맞춰 둔 값. 이 학생의 것이 아니면 저장 서버의 값)과 저장 서버(soda-sync)의 VOKALAB 기록.
     VOKALAB 기록은 커서(많은 학생은 2MB가 넘음) 값마다 줄인 셈만 localStorage 'soda-portal:ach'에 두고, 다음에는 바뀐 것만 받습니다.
   - 관리자 화면에서 연 학생 화면: 그 학생 파일의 키로 저장 토큰을 받아 저장 서버에서 읽습니다. 학생 화면과 같은 값이 나오게 하기 위한 것이고, 이 기기에 남기지 않습니다.
   읽지 못하면 null을 돌려주고, 성취 평가는 학생 파일에 있는 기록만으로 계산합니다.

   돌려주는 값(rec)
     voka  {lists:[{v 외운 단어, c 그중 복습에서 다시 맞힌 단어} × A1-A2 · B1 · B2], top 하고 있는 가장 높은 단어장(0~3),
            days:{날: [늘어난 단어, 분, 평가 수]}, ret:{날: [복습에서 맞힘, 잊음]}} 또는 null
     act   {first 첫 날, days:{날: {영역: 분}}} 또는 null
     tests [{L 레벨, a 영역, p 점수(0~1), n 문항 수, u 비중(모의고사 한 영역 = 1), t 날, k 종류(mt 모의고사 · tr 훈련 · sp 말하기 평가)}]
   날은 한국 시각의 날짜 번호(1970-01-01부터 센 날 수)입니다. */
(function(){
'use strict';
var DAY=86400000, KST=9*3600000, CK='soda-portal:ach', TK='soda-portal:sync';
function api(){return String(window.SODA_SYNC_API||'https://soda-sync.windschlaf.workers.dev').replace(/\/+$/,'');}
function J(s){if(typeof s!=='string'||!s) return null; try{return JSON.parse(s);}catch(e){return null;}}
function obj(x){return x&&typeof x==='object'&&!Array.isArray(x)?x:{};}
function arr(x){return Array.isArray(x)?x:[];}
function num(x){x=Number(x);return isFinite(x)?x:0;}
function dayOf(ts){return Math.floor((num(ts)+KST)/DAY);}
function has(o,k){return Object.prototype.hasOwnProperty.call(o,k);}

/* ---------- VOKALAB ---------- */
/* 저장 이름의 앞부분 → 단어장(0 A1-A2, 1 B1, 2 B2, 3 C1). 같은 레벨의 전체 학습과 시험용 학습은 같은 단어를 담고 있습니다 */
var DECK={'voka-all-':0,'voka-ex-a12-':0,'voka-b1n-':1,'voka-ex-b1-':1,'voka-b2n-':2,'voka-ex-b2-':2,'voka-c1n-':3,'voka-ex-c1-':3};
var VRE=/^(voka-(?:ex-[a-z0-9]+|[a-z0-9]+)-)w\d+-(state|log)$/;
/* 2026-12-26 하루 동안 한 번만 눌러도 「학습됨」으로 바뀌었던 기록. VOKALAB이 되돌려 읽는 것(VSRS.unonce)과 같은 조건입니다 */
var ONCE=Date.UTC(2026,11,25,15,12);
function once(m){return m.streak===2&&m.rv===0&&m.ts>0&&m.ts<ONCE&&m.due>Math.floor((m.ts+DAY/2)/DAY)+3;}
/* 주차 기록 하나를 줄인 셈으로: state → {l 외운 단어, c 복습에서 다시 맞힌 단어}, log → {d:{날:[늘어난 단어, 밀리초, 평가 수, 복습에서 맞힘, 잊음]}} */
function digest(k,v){
 var m=VRE.exec(k), o=J(v), i, x; if(!m||!o) return null;
 if(m[2]==='state'){
  if(!has(DECK,m[1])) return null;
  var M=obj(o.mastery), size=Array.isArray(o.span)&&num(o.span[1])>0?num(o.span[1]):Infinity, l=0, c=0;   /* size 뒤의 자리는 다른 주차에서 넘어온 단어의 사본이라 세지 않습니다 */
  for(i in M) if(has(M,i)&&+i<size){x=obj(M[i]); if(x.learned&&!once(x)){l++; if(num(x.rv)>=1) c++;}}
  return {l:l,c:c};
 }
 var L=arr(o).filter(function(e){return e&&e.ts>0;}).sort(function(a,b){return a.ts-b.ts;}), P=L.filter(function(e){return e.type!=='sum';}), D={}, main=has(DECK,m[1]);
 P.forEach(function(e,j){
  var d=dayOf(e.ts), r=D[d]||(D[d]=[0,0,0,0,0]), s=String(e.msg||''), nx=P[j+1], g;
  if(main){
   if(e.type==='complete'&&s.indexOf('학습됨 —')===0) r[0]++;
   if(e.type==='review'&&s.indexOf('학습됨 → 학습 필요')===0){r[0]--; if(s.indexOf('(오늘 복습')>0) r[4]++;}
   if(e.type==='complete'&&s.indexOf('학습됨 유지')===0&&s.indexOf('(오늘 복습')>0) r[3]++;
  }
  if((e.type==='study'||e.type==='complete'||e.type==='review')&&/· (알아요|몰라요)/.test(s)) r[2]++;
  if(nx&&e.type!=='stop'&&e.type!=='pause'){g=nx.ts-e.ts; if(g>0&&g<=300000) r[1]+=g;}   /* 다음 기록까지 5분 안의 간격만 공부한 시간으로 셉니다(VOKALAB의 학습 시간과 같음) */
 });
 /* 오래된 주차는 앱이 날마다 한 줄(type sum)로 줄여 둡니다. 더 많이 담은 쪽을 씁니다 */
 L.forEach(function(e){
  if(e.type!=='sum'||!e.s||e.s.d==null) return;
  var r=D[e.s.d]; if(!r||num(e.s.r)>r[2]||(num(e.s.r)===r[2]&&num(e.s.ms)>r[1])) D[e.s.d]=[main?num(e.s.ld):0,num(e.s.ms),num(e.s.r),r?r[3]:0,r?r[4]:0];
 });
 for(i in D) D[i][1]=Math.round(D[i][1]);
 return {d:D};
}
function vokaOf(dig){
 var S={}, days={}, ret={}, any=false, k, m, g, d, r, x;
 for(k in dig) if(has(dig,k)&&(g=dig[k])){
  m=VRE.exec(k); if(!m) continue;
  if(m[2]==='state'){x=S[m[1]]||(S[m[1]]={v:0,c:0}); x.v+=num(g.l); x.c+=num(g.c); any=true;}
  else for(d in g.d){
   r=g.d[d]; x=days[d]||(days[d]=[0,0,0]); x[0]+=r[0]; x[1]+=r[1]/60000; x[2]+=r[2]; any=true;
   if(r[3]||r[4]){x=ret[d]||(ret[d]=[0,0]); x[0]+=r[3]; x[1]+=r[4];}
  }
 }
 if(!any) return null;
 /* 같은 레벨의 전체 학습과 시험용 학습은 단어가 겹치므로 더 많이 외운 쪽 하나만 셉니다 */
 var o={lists:[{v:0,c:0},{v:0,c:0},{v:0,c:0}],top:-1,days:days,ret:ret};
 for(k in S) if(has(S,k)){
  g=DECK[k]; if(S[k].v>=30&&g>o.top) o.top=g;             /* 잠깐 열어 본 단어장은 하고 있는 단어장으로 보지 않습니다 */
  if(g<3&&S[k].v>o.lists[g].v) o.lists[g]=S[k];
 }
 return o;
}

/* ---------- 훈련 · 모의고사 · 말하기 평가 · 학습 시각 ---------- */
var LVS={A2:1,B1:1,B2:1};
var WANT=/^(soda-act:\d{4}-\d{2}|listening-loop-history-soda-hoertraining|soda-lese-log|soda-sprechen:u:.+|soda(?:GZ|Telc)(?:A2|B1|B2)\.v\d+\.mt\d+\.(?:lesen|hoeren)\.result)$/;
var MRE=/^soda(GZ|Telc)(A2|B1|B2)\.v\d+\.mt(\d+)\.(lesen|hoeren)\.result$/;
/* 앱 → 영역. vo는 단어장(단어 수로 따로 셈), x는 여섯 영역에 고르게 나눕니다 */
var AREA={vokalab:'vo',woerter:'vo',uebungen:'grammar',syntalab:'grammar',formen:'grammar',fehler:'grammar',satz:'satz',lese:'reading',hoer:'listening',diktat:'listening',schreib:'writing',
 nuance:'vocab',ausdruecke:'vocab',praepositionen:'vocab',praefixe:'vocab',vmp:'vocab',nvv:'vocab',redemittel:'vocab',kuerze:'vocab',business:'vocab'};
/* 말하기 평가 등급 → 점수. telc는 A~D(시험의 배점 비율), Goethe와 과정 연습은 A~E */
var G5={A:1,B:0.75,C:0.5,D:0.25,E:0}, G4={A:1,B:0.714,C:0.429,D:0}, G4B1={A:1,B:0.75,C:0.25,D:0};
function kvRec(list){
 var o={act:null,tests:[]};
 list.forEach(function(it){
  var k=it[0], v=it[1], x, m;
  if(/^soda-act:/.test(k)){
   m=/^soda-act:(\d{4})-(\d{2})$/.exec(k); x=obj(obj(J(v)).d);
   Object.keys(x).forEach(function(dd){
    var day=Math.floor(Date.UTC(+m[1],+m[2]-1,+dd)/DAY), a=obj(x[dd]), r; if(!isFinite(day)) return;
    if(!o.act) o.act={first:day,days:{}}; if(day<o.act.first) o.act.first=day;
    r=o.act.days[day]||(o.act.days[day]={});
    Object.keys(a).forEach(function(id){var ar=AREA[id]||'x'; r[ar]=(r[ar]||0)+arr(a[id]).length*5;});
   });
  }else if(k==='listening-loop-history-soda-hoertraining'||k==='soda-lese-log'){
   /* 같은 지문을 다시 푼 것은 답을 본 뒤이므로 처음 푼 것만 셉니다 */
   var ho=k!=='soda-lese-log', seen={};
   arr(J(v)).map(obj).map(function(e){
    var f=ho?obj(e.first):{correct:e.right,total:e.total}, l=/^([ABC][12])/.exec(String(e.level||e.sectionLabel||'').toUpperCase());
    return {id:String((ho?e.itemId:e.id)||''),L:l?l[1]:'',c:num(f.correct),n:num(f.total),ts:ho?num(e.ts):Date.parse(e.ts)};
   }).filter(function(e){return e.n>0&&e.ts>0;}).sort(function(a,b){return a.ts-b.ts;}).forEach(function(e){
    if(e.id&&seen[e.id]) return; seen[e.id]=1;
    if(LVS[e.L]) o.tests.push({L:e.L,a:ho?'listening':'reading',p:Math.min(1,e.c/e.n),n:e.n,u:e.n/30,t:dayOf(e.ts),k:'tr'});
   });
  }else if((m=MRE.exec(k))){
   x=obj(J(v)); var s=obj(x.score), rows=arr(s.rows), bl=rows.filter(function(r){return r&&(r.g==null||r.g==='');}).length, dm=/^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(String(x.finished||'')), tot=num(s.total), mx=num(s.max)||100;
   if(!dm||!tot||s.points==null||bl/tot>0.3) return;   /* 답을 적지 않은 문항이 많으면 끝까지 푼 시험으로 보지 않습니다 */
   o.tests.push({L:m[2],a:m[4]==='lesen'?'reading':'listening',p:Math.max(0,Math.min(1,num(s.points)/mx)),n:tot,u:1,t:Math.floor(Date.UTC(+dm[1],+dm[2]-1,+dm[3])/DAY),k:'mt'});
  }else if(/^soda-sprechen:u:/.test(k)){
   x=obj(obj(J(v)).ex);
   Object.keys(x).forEach(function(ex){
    var l=/(?:^|-)(a2|b1|b2)(?:-|$)/i.exec(ex); if(!l) return; l=l[1].toUpperCase();
    Object.keys(obj(x[ex])).forEach(function(t){
     var r=obj(x[ex][t]), S=arr(obj(r.evaluation).scores).filter(function(q){return q&&/^[A-E]$/.test(q.grade||'');}), at=Date.parse(r.evaluatedAt||''); if(!S.length||!(at>0)) return;
     var telc=S.some(function(q){return q.points!=null;}), map=telc?(l==='B1'?G4B1:G4):G5;
     o.tests.push({L:l,a:'speaking',p:S.reduce(function(p,q){return p+(map[q.grade]||0);},0)/S.length,n:10,u:0.5,t:dayOf(at),k:'sp'});
    });
   });
  }
 });
 return o;
}
/* 이 브라우저의 학습 기록. sync.js가 지켜보지 않는 읽기(_get)로 읽어, 다른 기기의 새 기록이 들어와도 화면을 다시 불러오지 않게 합니다 */
function localList(){
 var out=[], n=0, i, k, v, Y=window.SodaSync;
 try{n=localStorage.length;}catch(e){return out;}
 for(i=0;i<n;i++){
  try{k=localStorage.key(i); if(!WANT.test(k||'')) continue; v=Y&&Y._get?Y._get(k):localStorage.getItem(k);}catch(e){continue;}
  if(typeof v==='string') out.push([k,v]);
 }
 return out;
}

/* ---------- 저장 서버 ---------- */
function post(path,body){
 var ctl=window.AbortController?new AbortController():null, to=setTimeout(function(){if(ctl) ctl.abort();},20000);
 return fetch(api()+path,{method:'POST',headers:{'Content-Type':'text/plain;charset=UTF-8'},body:JSON.stringify(body),credentials:'omit',cache:'no-store',signal:ctl?ctl.signal:undefined}).then(function(r){
  if(!r.ok){clearTimeout(to); var e=new Error('http'); e.status=r.status; throw e;}
  return r.json().then(function(j){clearTimeout(to); return j;});
 },function(){clearTimeout(to); throw new Error('net');});
}
function newTok(o){return post('/token',{sid:o.sid,k:o.k}).then(function(j){if(!j||!j.tok) throw new Error('token'); return j.tok;});}
/* 학생 화면은 포탈이 로그인할 때 받아 둔 토큰을 쓰고, 없거나 끝났으면 새로 받습니다. 관리자 화면은 언제나 새로 받습니다 */
function tokOf(o){
 var c=o.self?J((function(){try{return localStorage.getItem(TK);}catch(e){return null;}})()):null;
 return c&&c.sid===o.sid&&c.tok&&c.exp>Date.now()+60000?Promise.resolve(c.tok):newTok(o);
}
function withTok(o,fn){
 return tokOf(o).then(function(t){return fn(t).catch(function(e){if(!e||e.status!==401) throw e; return newTok(o).then(fn);});});
}
function pullKv(tok){
 var out=[], n=0;
 function step(since,cur){
  if(++n>60) return Promise.resolve(out);
  return post('/kv',{tok:tok,now:Date.now(),since:since,cur:cur}).then(function(r){
   arr(r.items).forEach(function(it){if(it&&typeof it.v==='string'&&WANT.test(it.k)) out.push([it.k,it.v]);});
   return r.more&&r.next?step(r.next.since,r.next.cur):out;
  });
 }
 return step(0,'');
}
/* VOKALAB 기록에서 c.rev 뒤에 바뀐 것만 받아 줄인 셈(c.dig)을 고칩니다. ch를 비워 보내므로 서버의 기록은 바뀌지 않습니다 */
function pullVoka(tok,c){
 var n=0;
 function step(cur){
  if(++n>200) return Promise.resolve(c);
  var b={tok:tok,app:'vokalab',rev:c.rev,ch:[]}; if(cur) b.cur=cur;
  return post('/sync',b).then(function(r){
   if(r.reset){c.rev=0; c.dig={}; return step(null);}
   arr(r.rows).forEach(function(x){var g=x[1]==null?null:digest(x[0],x[1]); if(g) c.dig[x[0]]=g; else delete c.dig[x[0]];});
   if(r.more&&r.cur) return step(r.cur);
   c.rev=num(r.rev); return c;
  });
 }
 return step(null);
}
function cacheGet(sid){
 var c=null; try{c=J(localStorage.getItem(CK));}catch(e){}
 return c&&c.v===1&&c.sid===sid&&c.dig&&typeof c.dig==='object'?c:{v:1,sid:sid,rev:0,dig:{}};
}
function cachePut(c){try{localStorage.setItem(CK,JSON.stringify(c));}catch(e){}}

function make(kv,dig){var o=kvRec(kv); o.voka=vokaOf(dig||{}); return o;}
/* 이 브라우저의 기록이 이 학생의 것인지(sync.js가 적어 둔 주인). 공용 기기에서 앞 학생의 기록이 남아 있거나 로그인이 저장되지 않는 브라우저이면 아닙니다 */
function isMine(o){var Y=window.SodaSync, s=null; try{s=Y&&Y.status?Y.status():null;}catch(e){} return !!(s&&s.on&&s.owner===o.sid);}
/* 로그인 직후에는 sync.js가 서버의 기록을 이 브라우저로 받는 중일 수 있어, 한 번 받을 때까지(최대 6초) 기다립니다 */
function settled(){
 var t0=Date.now();
 return new Promise(function(ok){
  (function look(){
   var Y=window.SodaSync, s=null; try{s=Y&&Y.status?Y.status():null;}catch(e){}
   if(!s||!s.on||s.err||(s.at&&!s.busy)||Date.now()-t0>6000) return ok();
   setTimeout(look,250);
  })();
 });
}
/* 지금 이 브라우저에 있는 것만으로(기다리지 않음). 화면을 처음 그릴 때 씁니다 */
function quick(o){return o&&o.self?make(isMine(o)?localList():[],cacheGet(o.sid).dig):null;}
/* o: {sid 학생 파일 id, k 그 파일을 여는 키(base64), self 학생 본인의 로그인} → Promise(rec) */
function load(o){
 if(!window.fetch||!o||!o.sid) return Promise.reject(new Error('input'));
 if(o.self){
  return settled().then(function(){
   var c=cacheGet(o.sid), here=isMine(o);   /* 이 브라우저의 기록을 쓸 수 없으면 관리자 화면처럼 저장 서버에서 읽습니다 */
   return withTok(o,function(t){return Promise.all([here?null:pullKv(t),pullVoka(t,c)]);}).then(function(r){cachePut(c); return make(r[0]||localList(),c.dig);},function(){var r=make(here?localList():[],c.dig); r.part=true; return r;});
  });
 }
 return withTok(o,function(t){return Promise.all([pullKv(t),pullVoka(t,{rev:0,dig:{}})]);}).then(function(r){return make(r[0],r[1].dig);});
}

window.HAAchRec={quick:quick,load:load,_make:make,_digest:digest,_kvRec:kvRec};
})();
