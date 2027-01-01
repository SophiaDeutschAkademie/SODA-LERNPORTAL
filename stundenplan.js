/* SODA-LERNPORTAL(학습 포탈) 시간표 집계 화면(선생님용). 관리자 화면의 「시간표 집계」 버튼을 누르면 admin.js가 이 파일을 받아 HAStundenplan.open()을 부릅니다.

   하는 일
   - 학생이 「시간표 종합」 페이지에서 만들어 보낸 제출 코드(SP2-…, 예전 SP1-…)를 넣으면 대상 월 · 반별로 모아, 가능 인원 표와 편성 후보, 제출 명단을 보여 줍니다.
   - 자료는 학습 기록 저장 서버(Cloudflare Worker soda-sync의 /kv)에 저장합니다. 관리자(김종훈)로 로그인하면 어느 기기에서나 같은 자료가 보입니다.
     서버 코드(sync-server/soda-sync.js)는 고치지 않고 그대로 씁니다.
   - 대상 월은 이번 달부터 보이고 처음에는 다음 달이 골라집니다. 달이 바뀌면 지난달은 목록에서 빠집니다.
     지난달 자료는 서버에 남아 있고, 명단 아래 「지난달 자료 지우기」로 지웁니다(지난달 자료가 있을 때만 보임).

   - 홈페이지 신청서(신규 · 계속 수강)로 낸 가능 시간은 신청 서버(anmeldung-server/worker.js의 plans)가 같은 저장 형식으로 바로 올립니다.
     수강 신청 화면(anmeldung.js)의 「시간표 집계로 보내기」는 신청서의 가능 시간을 제출 코드로 바꿔 여기에 넣습니다(open()의 codes).

   관리자 확인
   - 관리자 파일(data/{sid}.bin)의 키를 서버의 /token에 보내면 서버가 그 파일이 열리는지 확인하고 13시간짜리 저장 토큰을 줍니다(학생 저장과 같은 방법).
     로그인한 뒤 관리자 파일이 새로 저장되면(학생 추가, 휴강 등) 로그인 때의 키로는 열리지 않으므로, 지금 게시된 파일에서 키를 다시 계산해 한 번 더 확인합니다.
   - 토큰과 자료는 이 화면의 메모리에만 두고 브라우저에 저장하지 않습니다(관리자 로그인을 남기지 않는 것과 같음).

   저장 형식(D1 soda-sync의 kv 표, sid = 관리자 파일 id)
   - 키: stundenplan:{대상 월}:{반}:{이름}   예) stundenplan:2027-01:자격증 B1:홍길동
     이름 · 반 · 대상 월이 모두 같으면 같은 자료이고, 나중에 넣은 코드로 바뀝니다. 다른 달이나 다른 반은 따로 남습니다.
   - 값: {"v":1,"name","level","month","mode":"그룹|개인","place":"온라인|오프라인|무관","slots":46자리 16진수,"note"?,"hide"?:1,"at":바꾼 시각}
     slots: 월~일 7일 × 하루 26칸(09:00부터 30분씩) = 182칸. 칸 번호 = 요일(월 0) × 26 + 칸. 16진수 한 자리가 네 칸이고 낮은 비트가 앞 칸입니다.
   - 지운 자료는 값이 비어 있는 행으로 남아 다른 기기에서도 지워집니다. 같은 자료를 두 기기에서 고치면 나중에 고친 쪽이 남습니다.
   - 학생 이름이 들어 있으므로 관리자 파일 id 아래에만 저장합니다. 학생 로그인으로는 읽을 수 없습니다. */
(function(){
'use strict';
var API=String(window.SODA_SYNC_API||'https://soda-sync.windschlaf.workers.dev').replace(/\/+$/,''), PRE='stundenplan:';
var DAYS=['월','화','수','목','금','토','일'], SPD=26, TOTAL=182, T0=540;
var LEVELS=['문법','A2','B1','B2','C1','자격증 A2','자격증 B1','자격증 B2','자격증 C1','TestDaF 대비반','DTZ 대비반','생활 회화반'], MODES=['그룹','개인'], PLACES=['온라인','오프라인','무관'];
var POLL=45000;                                   /* 화면을 보는 동안 다른 기기의 변경을 확인하는 간격 */

var C=null, R={}, dirty={}, tok='', rev=0, loaded=false;          /* C: 관리자 로그인, R: 키 → 자료, dirty: 키 → 아직 올리지 않은 변경 시각 */
var V=null, ST={k:'load',at:0}, shownOn=false, pushed=false, styled=false, openNo=0;
function freshView(){return {m:'',lv:'전체',mode:'전체',place:'전체',slot:null,hi:null,len:3,k:2,ex:{},ed:null,nt:{},form:{days:[1,1,1,1,1,0,0],from:1140,to:1320}};}

function H(){return window.HA;}
function $(s){var a=H().app;return a?a.querySelector(s):null;}
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
function pad(n){return (n<10?'0':'')+n;}
function hm(m){return pad(Math.floor(m/60))+':'+pad(m%60);}
function numH(n){return n%1?n.toFixed(1):String(n);}
function norm(s){return String(s==null?'':s).normalize('NFC').replace(/[\s:]+/g,' ').trim();}
function ym(d){return d.getFullYear()+'-'+pad(d.getMonth()+1);}
function thisMonth(){return ym(new Date());}
function monKo(m){var p=m.split('-'), y=new Date().getFullYear();return (+p[0]!==y&&!(+p[0]===y+1&&+p[1]<=6)?p[0]+'년 ':'')+(+p[1])+'월';}
function slotKo(i){var m=T0+30*(i%SPD);return DAYS[Math.floor(i/SPD)]+' '+hm(m)+'–'+hm(m+30);}

/* ---------- 자료 ---------- */
function count(b){var n=0,i;for(i=0;i<TOTAL;i++) n+=b[i];return n;}
function dayCount(b){var n=0,d,k;for(d=0;d<7;d++) for(k=0;k<SPD;k++) if(b[d*SPD+k]){n++;break;} return n;}
function toHex(b){var h='',i,j,v;for(i=0;i<TOTAL;i+=4){v=0;for(j=0;j<4;j++) if(b[i+j]) v|=1<<j;h+=v.toString(16);}return h;}
function fromHex(h){var b=new Uint8Array(TOTAL),i,j,v;for(i=0;i<h.length;i++){v=parseInt(h[i],16);if(isNaN(v)) return null;for(j=0;j<4;j++) if((v&(1<<j))&&i*4+j<TOTAL) b[i*4+j]=1;}return b;}
function keyOf(r){return PRE+r.month+':'+r.level+':'+r.name;}
function pack(r){var o={v:1,name:r.name,level:r.level,month:r.month,mode:r.mode,place:r.place,slots:toHex(r.b),at:r.at};if(r.note) o.note=r.note;if(r.hide) o.hide=1;return JSON.stringify(o);}
function unpack(v){
 try{
  var o=JSON.parse(v), b=fromHex(String(o.slots||'')); if(!b||!o.name||!/^\d{4}-\d{2}$/.test(o.month)) return null;
  return {name:String(o.name),level:String(o.level||''),month:o.month,mode:o.mode==='개인'?'개인':'그룹',place:PLACES.indexOf(o.place)<0?'무관':o.place,note:String(o.note||''),hide:!!o.hide,b:b,at:+o.at||0};
 }catch(e){return null;}
}
/* 제출 코드 읽기. 잘린 코드는 일부만 읽어 넣지 않고 null을 돌려줍니다 */
function decode(code){
 try{
  var s=code.slice(4).replace(/-/g,'+').replace(/_/g,'/'); while(s.length%4) s+='=';
  var bin=atob(s), u=new Uint8Array(bin.length), i; for(i=0;i<bin.length;i++) u[i]=bin.charCodeAt(i);
  var p=new TextDecoder('utf-8',{fatal:true}).decode(u).split('\u001f'), v2=code.indexOf('SP2-')===0, hex=p[4]||'', b;
  if(p.length<5||!norm(p[0])||!/^\d{4}-(0[1-9]|1[0-2])$/.test(p[2])) return null;
  if(v2?hex.length!==46:hex.length!==23&&hex.length!==20) return null; /* 20자리: 일요일 칸이 없던 때의 SP1 코드 */
  if(p.length<7&&(v2||p.length!==5)) return null;
  if(p.length>=7&&(MODES.indexOf(p[5])<0||PLACES.indexOf(p[6])<0)) return null;
  b=fromHex(hex); if(!b) return null;
  if(!v2){ /* 예전 코드: 하루 13칸(1시간 단위). 한 칸을 30분 두 칸으로 바꿉니다 */
   var o=b; b=new Uint8Array(TOTAL);
   for(i=0;i<91;i++) if(o[i]){var q=Math.floor(i/13)*SPD+(i%13)*2; b[q]=1; b[q+1]=1;}
  }
  if(!count(b)) return null;
  return {name:norm(p[0]).slice(0,40),level:norm(p[1])||LEVELS[0],month:p[2],note:String(p[3]||'').trim(),mode:p[5]||'그룹',place:p[6]||'무관',hide:p[7]==='h',b:b,at:Date.now()};
 }catch(e){return null;}
}
function same(a,z){return a&&z&&toHex(a.b)===toHex(z.b)&&a.mode===z.mode&&a.place===z.place&&a.note===z.note&&!!a.hide===!!z.hide;}
function mark(k){dirty[k]=Math.max(Date.now(),(dirty[k]||0)+1); ST.k=ST.k==='net'||ST.k==='auth'?ST.k:'save'; drawState(); later(400);}

/* ---------- 서버 ---------- */
function b64(u){var s='',i;for(i=0;i<u.length;i++) s+=String.fromCharCode(u[i]);return btoa(s);}
async function post(path,body,keep){
 var ctl=window.AbortController?new AbortController():null, to=setTimeout(function(){if(ctl) ctl.abort();},15000);
 try{
  var r=await fetch(API+path,{method:'POST',headers:{'Content-Type':'text/plain'},body:JSON.stringify(body),credentials:'omit',cache:'no-store',keepalive:!!keep,signal:ctl?ctl.signal:undefined}), j=null;
  try{j=await r.json();}catch(e){}
  return {st:r.status,j:j};
 }finally{clearTimeout(to);}
}
/* 지금 게시된 관리자 파일의 키: 파일 앞 16바이트(salt)와 관리 비밀번호로 계산합니다(index.html의 keyBits와 같음) */
async function currentKey(me){
 var r=await fetch('data/'+me.sid+'.bin?v='+Date.now().toString(36),{cache:'no-store'}); if(!r.ok) throw new Error('file'+r.status);
 var salt=new Uint8Array(await r.arrayBuffer()).slice(0,16);
 var km=await crypto.subtle.importKey('raw',new TextEncoder().encode(me.pw.trim().normalize('NFKC')),'PBKDF2',false,['deriveBits']);
 return new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',salt:salt,iterations:600000,hash:'SHA-256'},km,256));
}
async function getTok(me){
 var r=await post('/token',{sid:me.sid,k:b64(me.kb)});
 if(r.st===401){me.kb=await currentKey(me); r=await post('/token',{sid:me.sid,k:b64(me.kb)});}
 if(r.st===200&&r.j&&r.j.tok){tok=r.j.tok;return;}
 var e=new Error('token'+r.st); e.auth=(r.st===401||r.st===404); throw e;
}
async function kv(me,body){
 var i,r;
 for(i=0;i<2;i++){
  if(!tok) await getTok(me);
  r=await post('/kv',Object.assign({tok:tok,now:Date.now()},body));
  if(C!==me) throw new Error('closed');
  if(r.st!==401) break;
  tok='';
 }
 if(r.st!==200||!r.j||!r.j.ok) throw new Error('kv'+r.st);
 return r.j;
}
function merge(items){ /* 다른 기기의 변경을 반영합니다. 이 화면에서 더 나중에 고친 자료는 그대로 두고 곧 올립니다 */
 var ch=false;
 (items||[]).forEach(function(x){
  if(typeof x.k!=='string'||x.k.indexOf(PRE)!==0||dirty[x.k]) return;
  var r=x.v===null||x.v===undefined?null:unpack(x.v);
  if(r) R[x.k]=r; else if(R[x.k]) delete R[x.k]; else return;
  ch=true;
 });
 return ch;
}
async function pull(me,cur){
 var r, n=0, ch=false, c=cur||'';
 do{
  r=await kv(me,{since:rev,cur:c}); ch=merge(r.items)||ch;
  if(r.more&&r.next){rev=r.next.since;c=r.next.cur;}
 }while(r.more&&r.next&&++n<500);
 rev=r.rev; return ch;
}
async function push(me){
 var ch=false, ks, sent, r;
 while((ks=Object.keys(dirty).slice(0,100)).length){
  sent={}; ks.forEach(function(k){sent[k]=dirty[k];});
  r=await kv(me,{since:rev,items:ks.map(function(k){return {k:k,v:R[k]?pack(R[k]):null,t:sent[k]};})});
  ks.forEach(function(k){if(dirty[k]===sent[k]) delete dirty[k];});
  ch=merge((r.items||[]).concat(r.rej||[]))||ch;
  if(r.more&&r.next){rev=r.next.since; ch=(await pull(me,r.next.cur))||ch;} else rev=r.rev;
 }
 return ch;
}
function takeCodes(){var t=C&&C.codes; if(!t||!shownOn||!loaded) return; C.codes=''; addCodes(t);} /* 수강 신청 화면에서 보낸 코드: 서버의 자료를 받은 뒤에 넣습니다 */
var run=null, again=false, timer=0, fails=0;
function later(ms){clearTimeout(timer); timer=setTimeout(cycle,ms);}
/* 받기 → 올리기. 한 번에 하나만 돌고, 도는 동안 들어온 요청은 끝난 뒤 한 번 더 돕니다 */
function cycle(){
 clearTimeout(timer);
 if(!C) return Promise.resolve(false);
 if(run){again=true;return run;}
 var me=C;
 run=(async function(){
  try{
   if(Object.keys(dirty).length&&ST.k==='ok'){ST.k='save';drawState();}
   var ch=await pull(me); ch=(await push(me))||ch;
   if(C!==me) return false;
   var first=!loaded; loaded=true; fails=0; ST={k:'ok',at:Date.now()};
   if(ch||first) drawAll(first); else drawState();
   takeCodes();
   if(Object.keys(dirty).length) again=true; else if(shownOn&&document.visibilityState!=='hidden') later(POLL);
   return true;
  }catch(e){
   if(C!==me) return false;
   fails++; ST={k:e&&e.auth?'auth':'net',at:ST.at}; drawState();
   later(Math.min(60000,2500*Math.pow(2,Math.min(fails,5))));
   return false;
  }
 })().then(function(ok){run=null; if(again&&C){again=false; if(ok) return cycle();} again=false; return ok;});
 return run;
}
function onSee(){if(shownOn&&document.visibilityState!=='hidden'){checkMonth(); cycle();}}
function onLeavePage(e){if(Object.keys(dirty).length){e.preventDefault(); e.returnValue='';}}

/* ---------- 화면에 보일 자료 ---------- */
function monthsList(){
 var n=new Date(), out=[], i, cur=thisMonth();
 for(i=0;i<=4;i++) out.push(ym(new Date(n.getFullYear(),n.getMonth()+i,1)));
 Object.keys(R).forEach(function(k){var m=R[k].month;if(m>cur&&out.indexOf(m)<0) out.push(m);});
 return out.sort();
}
function checkMonth(){ /* 달이 바뀌어 고른 달이 지난달이 되었으면 다음 달로 옮깁니다 */
 if(V&&(!V.m||V.m<thisMonth())){var n=new Date(); V.m=ym(new Date(n.getFullYear(),n.getMonth()+1,1)); V.slot=null; V.hi=null; if(loaded) drawAll();}
}
function inMonth(){return Object.keys(R).filter(function(k){return R[k].month===V.m;});}
function lvRank(l){var i=LEVELS.indexOf(l);return i<0?99:i;}
var KO=new Intl.Collator('ko');
function listed(){ /* 고른 달과 필터에 맞는 자료(가린 학생 포함), 반 → 이름 순서 */
 return inMonth().filter(function(k){
  var r=R[k];
  if(V.lv!=='전체'&&r.level!==V.lv) return false;
  if(V.mode!=='전체'&&r.mode!==V.mode) return false;
  if(V.place!=='전체'&&r.place!==V.place&&!(V.place!=='무관'&&r.place==='무관')) return false; /* 「무관」으로 낸 학생은 온라인 · 오프라인 어느 쪽에도 나옵니다 */
  return true;
 }).sort(function(a,z){var p=R[a],q=R[z];return (p.hide?1:0)-(q.hide?1:0)||lvRank(p.level)-lvRank(q.level)||KO.compare(p.name,q.name);});
}
function visible(){return listed().filter(function(k){return !R[k].hide;});}

/* ---------- 화면 ---------- */
var CSS='.stp{--h0:#f1efe9;--h1:#e1e5ee;--h2:#c3cbdb;--h3:#97a5c1;--h4:#5b6c94;--h5:#2E3A55}'
+'.stp .card{margin:0}.stp h2{margin:0}.stp .sb{margin:2px 0 12px;color:var(--mute);font-size:13.5px;line-height:1.6}'
+'.stp button:focus-visible,.stp select:focus-visible,.stp input:focus-visible,.stp textarea:focus-visible{outline:2px solid var(--acc);outline-offset:2px}'
+'.stp-warn{margin:0 0 14px;padding:12px 16px;border:1px solid #d9b8b3;border-radius:12px;background:#fbf1ef;color:var(--bad);font-size:14px;line-height:1.6}.stp-warn:empty{display:none}'
+'.stp-bar{display:grid;gap:12px}.stp-mon{display:flex;flex-wrap:wrap;gap:8px}'
+'.stp-mon button{display:inline-flex;align-items:baseline;gap:7px;min-height:44px;padding:8px 18px;border:1.5px solid var(--line);border-radius:12px;background:#fff;font-size:17px;font-weight:700;cursor:pointer}'
+'.stp-mon button small{font-size:13px;font-weight:600;color:var(--mute)}.stp-mon button:hover{border-color:var(--acc)}'
+'.stp-mon button[aria-pressed="true"]{border-color:var(--acc);background:var(--acc);color:#fff}.stp-mon button[aria-pressed="true"] small{color:#dfe3ec}'
+'.stp-fl{display:flex;flex-wrap:wrap;gap:8px 22px}.stp-fl>div{display:flex;flex-wrap:wrap;align-items:center;gap:6px}.stp-fl span{font-size:13px;font-weight:600;color:var(--mute);margin-right:2px}'
+'.stp-c{min-height:34px;padding:4px 12px;border:1px solid var(--line);border-radius:999px;background:#fff;font-size:13.5px;font-weight:600;cursor:pointer}.stp-c:hover{border-color:var(--acc)}.stp-c small{margin-left:5px;font-size:12.5px;font-weight:500;color:var(--mute)}'
+'.stp-c[aria-pressed="true"]{border-color:var(--acc);background:var(--accbg);color:var(--acc)}.stp-c.x[aria-pressed="true"]{border-color:var(--line);background:#efece4;color:var(--mute);text-decoration:line-through}'
+'.stp-cols{display:grid;grid-template-columns:minmax(0,1.65fr) minmax(330px,1fr);grid-template-rows:auto 1fr auto;gap:14px;align-items:start;margin:14px 0}'
+'.stp-heat{grid-column:1;grid-row:1/span 2}.stp-side{grid-column:2}.stp-full{grid-column:1/-1}'
+'.stp textarea,.stp input[type=text]{display:block;width:100%;border:1.5px solid var(--line);border-radius:10px;padding:9px 11px;font:inherit;font-size:16px;line-height:1.5;background:#fff;color:var(--ink)}'
+'.stp textarea.code{min-height:92px;resize:vertical;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;overflow-wrap:anywhere}'
+'.stp select{min-height:36px;max-width:100%;padding:4px 6px;border:1.5px solid var(--line);border-radius:8px;background:#fff;color:var(--ink);font:inherit;font-size:14px}'
+'.stp .btn.main.full{width:100%;margin-top:10px;padding:11px}'
+'.stp-res{margin:10px 0 0;padding:0;list-style:none;font-size:13.5px;line-height:1.6}.stp-res:empty{display:none}.stp-res li{padding:3px 0}.stp-res .bad{color:var(--bad)}'
+'.stp-add{margin-top:12px;border-top:1px solid var(--line);padding-top:4px}.stp-add summary{padding:8px 0;cursor:pointer;font-size:14px;font-weight:600;color:var(--acc)}'
+'.stp-add .g{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}.stp-add .g .w{grid-column:1/-1}.stp-add label{display:block;font-size:13px;font-weight:600;margin-bottom:3px}.stp-add select{width:100%}'
+'.stp-h{display:grid;grid-template-columns:90px repeat(7,minmax(0,1fr));gap:2px}.stp-h .d{padding:2px 0 6px;text-align:center;font-size:14px;font-weight:700}'
+'.stp-h .t{display:flex;align-items:center;justify-content:flex-end;padding-right:8px;font-size:12px;color:var(--ink);font-variant-numeric:tabular-nums;white-space:nowrap}.stp-h .t.hf{color:#8f897f}.stp-h .t b{display:none;font-weight:400}'
+'.stp-h .c{height:23px;padding:0;border:0;border-radius:4px;background:var(--h0);color:var(--ink);font-size:12.5px;font-weight:700;line-height:1;cursor:pointer;font-variant-numeric:tabular-nums}'
+'.stp-h .gs{margin-top:4px}.stp-h .c:hover{box-shadow:inset 0 0 0 1.5px var(--acc)}'
+'.stp-h .h1{background:var(--h1)}.stp-h .h2{background:var(--h2)}.stp-h .h3{background:var(--h3)}.stp-h .h4{background:var(--h4);color:#fff}.stp-h .h5{background:var(--h5);color:#fff}'
+'.stp-h .on{background:var(--acc)}.stp-h .hi{box-shadow:inset 0 0 0 2.5px #c47a1c}.stp-h .se{outline:2.5px solid var(--ink);outline-offset:1px}'
+'.stp-lg{display:flex;flex-wrap:wrap;align-items:center;gap:4px 6px;margin-top:10px;font-size:13px;color:var(--mute)}.stp-lg i{width:20px;height:12px;border-radius:3px}'
+'.stp-det{margin-top:12px;padding:12px 14px;border-radius:12px;background:#f1f3f8;font-size:14px;line-height:1.65}.stp-det:empty{display:none}.stp-det b{color:var(--acc)}'
+'.stp-bl{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px;margin-top:10px}'
+'.stp-bl button{display:block;width:100%;min-width:0;padding:9px 12px;border:1px solid var(--line);border-radius:10px;background:#fff;text-align:left;cursor:pointer}.stp-bl button:hover{border-color:var(--acc)}'
+'.stp-bl button[aria-pressed="true"]{border-color:#c47a1c;box-shadow:inset 0 0 0 1.5px #c47a1c}.stp-bl b{display:block;font-size:14px;line-height:1.5;font-variant-numeric:tabular-nums}.stp-bl small{display:block;font-size:13px;line-height:1.5;color:var(--mute)}'
+'.stp-rw{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin:0 0 8px}.stp-rw>span{font-size:13px;font-weight:600;color:var(--mute)}.stp-rw .bt{display:flex;gap:6px}'
+'.stp-say{margin:10px 0 0;font-size:14px;line-height:1.6}.stp-say.no{color:var(--bad)}'
+'.stp-gh{display:flex;align-items:baseline;gap:8px;margin:18px 0 0;padding:8px 12px;border-radius:8px;background:var(--acc);color:#fff;font-size:15px;font-weight:700}.stp-gh small{font-size:13px;font-weight:500;color:#dfe3ec}.stp-gh.p{background:#6b665f}.stp-gh.p small{color:#efece4}'
+'.stp-r{display:grid;grid-template-columns:minmax(120px,1fr) 124px 82px 104px 82px 116px 296px;align-items:center;gap:6px 10px;padding:9px 12px;border-bottom:1px solid var(--line)}'
+'.stp-r.hd{padding:8px 12px 4px;font-size:12.5px;font-weight:600;color:var(--mute);border-bottom:0}.stp-r .nm{font-weight:700;font-size:15.5px;line-height:1.4}.stp-r .nm small{display:block;font-weight:500;font-size:12.5px;color:var(--bad)}'
+'.stp-r .hr{font-size:14px;font-variant-numeric:tabular-nums}.stp-r .hr small{color:var(--mute)}.stp-r .ac{display:flex;flex-wrap:wrap;justify-content:flex-end;gap:6px}.stp-r select{width:100%}'
+'.stp .btn.sm{min-height:34px;padding:4px 10px;font-size:13px}.stp .btn.sm.on{background:var(--acc);color:#fff}.stp .btn.dng{border-color:#c9a09b;color:var(--bad)}.stp .btn.dng:hover{background:#f6e6e3}'
+'.stp-r.off .nm,.stp-r.off .hr{opacity:.5;text-decoration:line-through}'
+'.stp-x{padding:14px;border-bottom:1px solid var(--line);background:#f8f7f4}.stp-x p{margin:0;white-space:pre-wrap;font-size:14.5px;line-height:1.7}.stp-x h3{margin:0 0 8px;font-size:14px}'
+'.stp-x .stp-h{max-width:760px;margin-top:12px}.stp-x label.nt{display:block;max-width:760px;margin-top:14px;font-size:13px;font-weight:600}.stp-x label.nt textarea{margin-top:4px;min-height:64px;font-weight:400;font-size:15px;resize:vertical}'
+'.stp-ft{display:flex;flex-wrap:wrap;gap:8px;margin-top:16px}'
+'.stp-empty{padding:22px 16px;border:1px dashed var(--line);border-radius:12px;text-align:center;color:var(--mute);font-size:14.5px;line-height:1.7}'
+'.stp-t{position:fixed;left:50%;bottom:calc(18px + env(safe-area-inset-bottom));z-index:950;transform:translateX(-50%);display:flex;align-items:center;gap:14px;width:max-content;max-width:calc(100vw - 28px);padding:12px 18px;border-radius:14px;background:#262220;color:#fff;font-size:14.5px;line-height:1.5;box-shadow:0 14px 40px rgba(20,24,36,.28)}'
+'.stp-t button{flex:none;border:0;background:none;color:#ffd48a;font-weight:700;font-size:14.5px;padding:4px;cursor:pointer}'
+'@media(max-width:1000px){.stp-cols{grid-template-columns:minmax(0,1fr);grid-template-rows:none}.stp-heat,.stp-side,.stp-full{grid-column:1;grid-row:auto}}'
+'@media(max-width:1100px){.stp-r.hd{display:none}.stp-r{grid-template-columns:minmax(0,1.5fr) minmax(0,1fr) minmax(0,1.3fr) minmax(0,1fr);padding:12px 4px;gap:8px}.stp-r .nm{grid-column:1/span 2;grid-row:1}.stp-r .hr{grid-column:3/span 2;grid-row:1;text-align:right}.stp-r .ac{grid-column:1/-1;justify-content:flex-start}.stp .btn.sm{min-height:40px}.stp select{min-height:40px}}'
+'@media(max-width:560px){.stp-r{gap:8px 5px}.stp-r select{padding:4px 2px;font-size:13.5px}.stp-h{grid-template-columns:40px repeat(7,minmax(0,1fr))}.stp-h .t{padding-right:5px;font-size:11.5px}.stp-h .t span{display:none}.stp-h .t b{display:inline}.stp-c{min-height:38px}.stp-mon button{padding:8px 13px;font-size:16px}.stp-x{margin:0 -14px}}';

function gridHtml(cell){ /* 요일 머리줄과 26줄. cell(i)는 칸 하나의 버튼입니다. 좁은 화면에서는 시작 시각만 보입니다 */
 var h='<div></div>'+DAYS.map(function(d){return '<div class="d">'+d+'</div>';}).join(''), k, d, m, g;
 for(k=0;k<SPD;k++){
  m=T0+30*k; g=k&&k%2===0?' gs':'';
  h+='<div class="t'+(k%2?' hf':'')+g+'"><span>'+hm(m)+'–'+hm(m+30)+'</span><b>'+Math.floor(m/60)+':'+pad(m%60)+'</b></div>';
  for(d=0;d<7;d++) h+=cell(d*SPD+k,g);
 }
 return h;
}
function chips(list,cur,attr){return list.map(function(x){var v=x[0];return '<button type="button" class="stp-c" data-'+attr+'="'+esc(v)+'" aria-pressed="'+(v===cur)+'">'+esc(x[1])+(x[2]===undefined?'':'<small>'+x[2]+'명</small>')+'</button>';}).join('');}
function opts(list,cur){var l=list.indexOf(cur)<0?[cur].concat(list):list;return l.map(function(v){return '<option value="'+esc(v)+'"'+(v===cur?' selected':'')+'>'+esc(v)+'</option>';}).join('');}

function drawState(){
 var s=$('#stp-st'), w=$('#stp-w'), n=Object.keys(dirty).length; if(!s) return;
 s.textContent=ST.k==='ok'?(n?'저장하고 있습니다':'서버에 저장됨 · '+hm(new Date(ST.at).getHours()*60+new Date(ST.at).getMinutes())+' 확인')
  :ST.k==='save'?'저장하고 있습니다':ST.k==='load'?'서버에서 불러오고 있습니다':'서버에 연결하지 못했습니다';
 w.textContent=ST.k==='net'?'저장 서버에 연결하지 못했습니다. '+(n?'아직 저장하지 못한 변경이 '+n+'건 있습니다. 이 화면을 닫지 말고 기다리십시오. ':'')+'연결되면 자동으로 이어서 저장합니다.'
  :ST.k==='auth'?'서버가 관리자 로그인을 확인하지 못했습니다. 방금 관리자 화면에서 학생 정보를 저장했다면 1~2분 뒤 자동으로 다시 확인합니다. 계속되면 로그아웃한 뒤 다시 로그인하십시오.'+(n?' 저장하지 못한 변경 '+n+'건이 있습니다.':''):'';
}
function drawBar(){
 var el=$('#stp-bar'); if(!el) return;
 var by={}, lv={}, ks; Object.keys(R).forEach(function(k){by[R[k].month]=(by[R[k].month]||0)+1;});
 ks=inMonth(); ks.forEach(function(k){lv[R[k].level]=(lv[R[k].level]||0)+1;});
 if(V.lv!=='전체'&&!lv[V.lv]) V.lv='전체';
 var ls=Object.keys(lv).sort(function(a,z){return lvRank(a)-lvRank(z);}), g=ks.filter(function(k){return R[k].mode==='그룹';}).length;
 el.innerHTML='<div class="stp-mon" role="group" aria-label="대상 월">'+monthsList().map(function(m){return '<button type="button" data-m="'+m+'" aria-pressed="'+(m===V.m)+'">'+monKo(m)+'<small>'+(by[m]||0)+'명</small></button>';}).join('')+'</div>'
  +'<div class="stp-fl"><div role="group" aria-label="반"><span>반</span>'+chips([['전체','전체',ks.length]].concat(ls.map(function(l){return [l,l,lv[l]];})),V.lv,'lv')+'</div>'
  +'<div role="group" aria-label="수업 형태"><span>형태</span>'+chips([['전체','전체'],['그룹','그룹',g],['개인','개인',ks.length-g]],V.mode,'mode')+'</div>'
  +'<div role="group" aria-label="수업 방식"><span>방식</span>'+chips([['전체','전체'],['온라인','온라인'],['오프라인','오프라인']],V.place,'place')+'</div></div>';
}
function names(ks){return ks.map(function(k){return esc(R[k].name)+(V.lv==='전체'?' ('+esc(R[k].level)+')':'');}).join(', ');}
function drawHeat(){
 var el=$('#stp-hg'); if(!el) return;
 var ks=visible(), cnt=new Array(TOTAL).fill(0), max=0, i, hi={};
 ks.forEach(function(k){var b=R[k].b;for(i=0;i<TOTAL;i++) if(b[i]) cnt[i]++;}); for(i=0;i<TOTAL;i++) if(cnt[i]>max) max=cnt[i];
 (V.hi?V.hi.cells:[]).forEach(function(c){hi[c]=1;});
 el.innerHTML=gridHtml(function(i,g){var n=cnt[i];return '<button type="button" class="c'+g+(n?' h'+Math.max(1,Math.ceil(n/max*5)):'')+(hi[i]?' hi':'')+(V.slot===i?' se':'')+'" data-i="'+i+'" aria-label="'+slotKo(i)+' '+n+'명">'+(n||'')+'</button>';});
 $('#stp-hs').textContent=monKo(V.m)+(V.lv==='전체'?'':' · '+V.lv)+(V.mode==='전체'?'':' · '+V.mode)+' · '+ks.length+'명. 칸의 숫자는 그 시간에 가능한 인원이고, 칸을 누르면 이름이 나옵니다.';
 $('#stp-lg').innerHTML=max?'1명 '+[1,2,3,4,5].map(function(n){return '<i style="background:var(--h'+n+')"></i>';}).join('')+' '+max+'명':'';
 var d='', yes, no;
 if(V.slot!==null&&ks.length){yes=ks.filter(function(k){return R[k].b[V.slot];}); no=ks.filter(function(k){return !R[k].b[V.slot];});
  d='<b>'+slotKo(V.slot)+'</b><br>가능 '+yes.length+'명'+(yes.length?': '+names(yes):'')+(no.length?'<br>불가 '+no.length+'명: '+names(no):'');}
 $('#stp-det').innerHTML=d;
}
function cellsOf(d,h){var a=[],q;for(q=0;q<V.len;q++) a.push(d*SPD+h+q);return a;}
function fits(b,d,h){for(var q=0;q<V.len;q++) if(!b[d*SPD+h+q]) return false;return true;}
function blockKo(d,h){var s=T0+30*h;return DAYS[d]+' '+hm(s)+'–'+hm(s+30*V.len);}
function lenKo(){return V.len===2?'1시간':V.len===3?'1시간 30분':'2시간';}
function drawBlocks(){
 var el=$('#stp-bl'); if(!el) return;
 var ks=visible(), all=[], show=[], d, h, w;
 $('#stp-len').innerHTML='<span>수업 길이</span>'+chips([[2,'1시간'],[3,'1시간 30분 (80분 수업)'],[4,'2시간']],V.len,'len');
 for(d=0;d<7;d++) for(h=0;h<=SPD-V.len;h++){w=ks.filter(function(k){return fits(R[k].b,d,h);}); if(w.length) all.push({d:d,h:h,w:w,s:w.join('|')});}
 all.sort(function(a,z){return z.w.length-a.w.length||(a.h%2)-(z.h%2)||a.d-z.d||a.h-z.h;}); /* 인원 → 정시 시작 → 요일 · 시간 순서 */
 all.some(function(b){ /* 같은 학생들이 들어오는 겹친 시간대는 하나만 보입니다 */
  if(!show.some(function(s){return s.d===b.d&&s.s===b.s&&Math.abs(s.h-b.h)<V.len;})) show.push(b);
  return show.length>=8;
 });
 el.innerHTML=show.length?'<div class="stp-bl">'+show.map(function(b){return '<button type="button" data-hi="'+b.d+'.'+b.h+'" aria-pressed="'+(!!V.hi&&V.hi.id===b.d+'.'+b.h)+'"><b>'+blockKo(b.d,b.h)+'</b><small>'+b.w.length+'명 · '+b.w.slice(0,4).map(function(k){return esc(R[k].name);}).join(', ')+(b.w.length>4?' 외 '+(b.w.length-4)+'명':'')+'</small></button>';}).join('')+'</div>'
  :'<div class="stp-empty">'+(ks.length?lenKo()+' 이상 이어서 가능한 시간대가 없습니다.':'자료를 넣으면 후보가 나옵니다.')+'</div>';
}
/* 주 횟수 편성: 요일이 서로 다른 n회 가운데 가장 많은 인원이 모두 참석할 수 있는 조합을 찾습니다. 인원이 같으면 정시에 시작하는 회차가 많은 쪽입니다 */
function plan(ks,n){
 var lo=[],hiM=[],bl=[],d,h,j,a,b,best=-1,off=9,tot=0,res=[];
 function pop(x){var c=0;while(x){x&=x-1;c++;}return c;}
 for(d=0;d<7;d++) for(h=0;h<=SPD-V.len;h++){a=0;b=0;for(j=0;j<ks.length;j++) if(fits(R[ks[j]].b,d,h)){if(j<30) a|=1<<j; else b|=1<<(j-30);} if(a||b) bl.push([d,h,a,b,h%2]);}
 (function rec(st,pk,x,y,o){
  var i,q,c;
  if(pk.length===n){
   c=pop(x)+pop(y);
   if(c>best||(c===best&&o<off)){best=c;off=o;tot=0;res=[];}
   if(c===best&&o===off){tot++; if(res.length<8) res.push({p:pk.slice(),x:x,y:y});}
   return;
  }
  for(i=st;i<bl.length;i++){q=bl[i]; if(pk.length&&q[0]<=pk[pk.length-1][0]) continue; if((x&q[2])||(y&q[3])){pk.push(q); rec(i+1,pk,x&q[2],y&q[3],o+q[4]); pk.pop();}}
 })(0,[],-1,-1,0);
 return {best:best,tot:tot,res:res,has:function(r,j){return j<30?!!(r.x&(1<<j)):!!(r.y&(1<<(j-30)));}};
}
var planMemo={s:'',r:null};
function drawPlan(){
 var el=$('#stp-pl'); if(!el) return;
 var ks=visible(), use=ks.filter(function(k){return !V.ex[k];}), h, p, sig;
 $('#stp-pk').innerHTML='<span>주 횟수</span>'+chips([[1,'주 1회'],[2,'주 2회'],[3,'주 3회']],V.k,'k');
 $('#stp-px').innerHTML=ks.length?'<span>뺄 학생</span>'+ks.map(function(k){return '<button type="button" class="stp-c x" data-ex="'+esc(k)+'" aria-pressed="'+!!V.ex[k]+'">'+esc(R[k].name)+'</button>';}).join(''):'';
 if(!use.length){el.innerHTML='<div class="stp-empty">'+(ks.length?'학생을 한 명 이상 남기십시오.':'자료를 넣으면 시간표를 찾습니다.')+'</div>';return;}
 if(use.length>60){el.innerHTML='<div class="stp-empty">위에서 반을 먼저 고르십시오.</div>';return;}
 sig=V.k+'/'+V.len+'/'+use.map(function(k){return k+toHex(R[k].b);}).join('|');
 if(planMemo.s!==sig) planMemo={s:sig,r:plan(use,V.k)};
 p=planMemo.r;
 if(p.best<1){el.innerHTML='<p class="stp-say no">주 '+V.k+'회로 맞는 시간대가 없습니다.</p>';return;}
 h=p.best===use.length?'<p class="stp-say"><b>'+use.length+'명 모두</b> 매번 참석할 수 있는 주 '+V.k+'회 시간표가 '+p.tot+'가지 있습니다.'+(p.tot>8?' 8가지만 보입니다.':'')+'</p>'
  :'<p class="stp-say no">'+use.length+'명이 모두 가능한 주 '+V.k+'회 시간표는 없습니다. 가장 많이 들어오는 조합은 '+p.best+'명입니다.</p>';
 el.innerHTML=h+'<div class="stp-bl">'+p.res.map(function(r){
  var id='p'+r.p.map(function(q){return q[0]+'.'+q[1];}).join('_'), miss=use.filter(function(k,j){return !p.has(r,j);});
  return '<button type="button" data-hi="'+id+'" aria-pressed="'+(!!V.hi&&V.hi.id===id)+'"><b>'+r.p.map(function(q){return blockKo(q[0],q[1]);}).join('<br>')+'</b><small>'+(miss.length?p.best+'명 · 빠지는 학생 '+miss.map(function(k){return esc(R[k].name);}).join(', '):use.length+'명 모두 가능')+'</small></button>';
 }).join('')+'</div>';
}
function rowHtml(k,dup){
 var r=R[k], n=count(r.b), ed=V.ed===k, h;
 h='<div class="stp-r'+(r.hide?' off':'')+'" data-k="'+esc(k)+'"><div class="nm">'+esc(r.name)+(dup[r.name]>1?'<small>같은 이름 '+dup[r.name]+'건</small>':'')+'</div>'
  +'<select data-f="level" aria-label="'+esc(r.name)+' 반">'+opts(LEVELS,r.level)+'</select>'
  +'<select data-f="mode" aria-label="'+esc(r.name)+' 수업 형태">'+opts(MODES,r.mode)+'</select>'
  +'<select data-f="place" aria-label="'+esc(r.name)+' 수업 방식">'+opts(PLACES,r.place)+'</select>'
  +'<select data-f="month" aria-label="'+esc(r.name)+' 대상 월">'+monthsList().map(function(m){return '<option value="'+m+'"'+(m===r.month?' selected':'')+'>'+monKo(m)+'</option>';}).join('')+'</select>'
  +'<div class="hr"><span data-n>'+numH(n/2)+'시간</span> <small data-d>'+dayCount(r.b)+'일</small></div>'
  +'<div class="ac"><button type="button" class="btn sm'+(ed?' on':'')+'" data-a="ed" aria-expanded="'+ed+'">시간 수정</button>'
  +(r.note?'<button type="button" class="btn sm'+(V.nt[k]?' on':'')+'" data-a="nt" aria-expanded="'+!!V.nt[k]+'">전달 사항</button>':'')
  +'<button type="button" class="btn sm" data-a="hd">'+(r.hide?'다시 보이기':'가리기')+'</button><button type="button" class="btn sm dng" data-a="rm">삭제</button></div></div>';
 if(r.note&&V.nt[k]) h+='<div class="stp-x"><h3>'+esc(r.name)+' 전달 사항</h3><p>'+esc(r.note)+'</p></div>';
 if(ed) h+=editHtml(k);
 return h;
}
function editHtml(k){
 var r=R[k], f=V.form, t='', m;
 function times(v,id){var o='';for(m=T0;m<=T0+30*SPD;m+=30) o+='<option value="'+m+'"'+(m===v?' selected':'')+'>'+hm(m)+'</option>';return '<select data-t="'+id+'" aria-label="'+(id==='from'?'시작':'끝')+' 시각">'+o+'</select>';}
 t='<div class="stp-x" data-x="'+esc(k)+'"><h3>'+esc(r.name)+' 가능한 시간</h3><div class="stp-rw">'+DAYS.map(function(d,i){return '<button type="button" class="stp-c" data-day="'+i+'" aria-pressed="'+!!f.days[i]+'">'+d+'</button>';}).join('')+'</div>'
  +'<div class="stp-rw">'+times(f.from,'from')+'<span>부터</span>'+times(f.to,'to')+'<span>까지</span><div class="bt"><button type="button" class="btn sm" data-a="put">가능으로 칠하기</button><button type="button" class="btn sm" data-a="cut">지우기</button></div></div>'
  +'<p class="note">요일과 시각을 고른 뒤 누르거나, 아래 칸을 하나씩 눌러 고칩니다. 고치면 바로 저장됩니다.</p>'
  +'<div class="stp-h">'+gridHtml(function(i,g){return '<button type="button" class="c'+g+(r.b[i]?' on':'')+'" data-s="'+i+'" aria-pressed="'+!!r.b[i]+'" aria-label="'+slotKo(i)+'"></button>';})+'</div>'
  +'<label class="nt">전달 사항<textarea data-note maxlength="500">'+esc(r.note)+'</textarea></label></div>';
 return t;
}
var rosterWait=false;
function drawRoster(force){
 var el=$('#stp-ro'); if(!el) return;
 var ae=document.activeElement; /* 전달 사항을 쓰는 중에 다른 기기의 변경이 들어오면, 다 쓴 뒤에 다시 그립니다 */
 if(!force&&ae&&ae.hasAttribute&&ae.hasAttribute('data-note')&&el.contains(ae)){rosterWait=true;return;}
 rosterWait=false;
 var ks=listed(), dup={}, hid, cur=thisMonth(), old=Object.keys(R).filter(function(k){return R[k].month<cur;}).length;
 inMonth().forEach(function(k){dup[R[k].name]=(dup[R[k].name]||0)+1;});
 hid=ks.filter(function(k){return R[k].hide;}).length;
 $('#stp-rs').innerHTML=esc(monKo(V.m)+' 자료 '+ks.length+'명')+(hid?' · 가린 학생 '+hid+'명은 위의 표와 후보에서 빠집니다. <button type="button" class="btn sm" data-a="all">모두 다시 보이기</button>':'');
 el.innerHTML=ks.length?'<div class="stp-r hd"><span>이름</span><span>반</span><span>형태</span><span>방식</span><span>대상 월</span><span>가능 시간</span><span></span></div>'
  +MODES.map(function(m){var g=ks.filter(function(k){return R[k].mode===m;});return g.length?'<div class="stp-gh'+(m==='개인'?' p':'')+'">'+m+' 수업<small>'+g.length+'명</small></div>'+g.map(function(k){return rowHtml(k,dup);}).join(''):'';}).join('')
  :'<div class="stp-empty">'+(inMonth().length?'이 조건에 맞는 학생이 없습니다.':monKo(V.m)+' 자료가 아직 없습니다.<br>홈페이지 신청서로 낸 시간표는 저절로 올라옵니다. SP 코드로 받은 것은 「제출 코드 넣기」에 붙여 넣으십시오.')+'</div>';
 $('#stp-ft').innerHTML=(ks.length?'<button type="button" class="btn sm" data-a="csv">CSV 내려받기</button><button type="button" class="btn sm" data-a="cp">명단 복사</button>':'')
  +(inMonth().length?'<button type="button" class="btn sm dng" data-a="clr">'+monKo(V.m)+' 자료 모두 지우기</button>':'')
  +(old?'<button type="button" class="btn sm dng" data-a="old">지난달 자료 지우기 ('+old+'건)</button>':'');
}
function drawTop(){drawBar();drawHeat();drawBlocks();drawPlan();}
function drawAll(){if(!shownOn||!V) return; if(!V.m) checkMonth(); drawState(); if(!loaded) return; $('#stp-body').hidden=false; $('#stp-ld').hidden=true; drawTop(); drawRoster();}

/* ---------- 바꾸기 ---------- */
var tt=0, undo=null;
function toast(msg,back){ /* back: 되돌릴 자료 [[키, 예전 자료 또는 null]] */
 var t=document.getElementById('stp-t'); if(t) t.remove();
 undo=back||null; t=document.createElement('div'); t.id='stp-t'; t.className='stp-t'; t.setAttribute('role','status');
 t.innerHTML='<span>'+esc(msg)+'</span>'+(back?'<button type="button">되돌리기</button>':'');
 if(back) t.querySelector('button').addEventListener('click',function(){var u=undo; undo=null; t.remove(); if(!u) return; u.forEach(function(x){if(x[1]) R[x[0]]=x[1]; else delete R[x[0]]; mark(x[0]);}); drawAll(); toast('되돌렸습니다.');});
 document.body.appendChild(t); clearTimeout(tt); tt=setTimeout(function(){t.remove();},back?9000:3000);
}
function copyRec(r){var o={},k;for(k in r) o[k]=r[k]; o.b=new Uint8Array(r.b); return o;}
function addCodes(text){
 var out=$('#stp-res'), codes=String(text).match(/SP[12]-[A-Za-z0-9_-]+/g)||[], add=[],upd=[],eq=[],bad=[],old=[],by={},back=[],top;
 if(!codes.length){out.innerHTML='<li class="bad">SP1- 또는 SP2-로 시작하는 코드를 찾지 못했습니다. 학생이 보낸 코드를 그대로 붙여 넣으십시오.</li>';return text;}
 codes.forEach(function(c){
  var r=decode(c), k, p;
  if(!r){bad.push(c);return;}
  if(r.month<thisMonth()){old.push(r);return;}
  k=keyOf(r); p=R[k]; by[r.month]=(by[r.month]||0)+1;
  if(p&&same(p,r)){eq.push(r);return;}
  back.push([k,p?copyRec(p):null]); R[k]=r; mark(k); (p?upd:add).push(r);
 });
 function li(t,l){return l.length?'<li><b>'+t+' '+l.length+'명</b> '+l.map(function(r){return esc(r.name)+' ('+monKo(r.month)+' '+esc(r.level)+')';}).join(', ')+'</li>':'';}
 out.innerHTML=li('추가',add)+li('새 코드로 바꿈',upd)+li('이미 있는 내용과 같음',eq)
  +(old.length?'<li class="bad">지난달 코드라 넣지 않았습니다: '+old.map(function(r){return esc(r.name)+' ('+monKo(r.month)+')';}).join(', ')+'</li>':'')
  +(bad.length?'<li class="bad">읽지 못한 코드 '+bad.length+'개: '+bad.map(function(c){return esc(c.slice(0,16))+'…';}).join(', ')+' 코드가 중간에 잘리지 않았는지 확인하십시오.</li>':'');
 top=Object.keys(by).sort(function(a,z){return by[z]-by[a]||(a<z?-1:1);})[0];
 if(top&&(by[top]&&!by[V.m]||top!==V.m)){V.m=top;} /* 넣은 자료가 바로 보이도록 그 달로 옮깁니다 */
 V.lv='전체';V.mode='전체';V.place='전체';V.slot=null;V.hi=null;
 drawAll(); drawRoster(true);
 if(back.length) toast(back.length+'명의 자료를 넣었습니다.',back);
 return bad.join('\n'); /* 읽지 못한 코드만 입력 칸에 남깁니다 */
}
function move(k,f,v){ /* 반 · 형태 · 방식 · 대상 월 바꾸기. 반이나 월이 바뀌면 키도 바뀝니다 */
 var r=copyRec(R[k]), nk, back=[[k,copyRec(R[k])]]; r[f]=v; r.at=Date.now(); nk=keyOf(r);
 if(nk!==k){
  if(R[nk]&&!window.confirm(monKo(r.month)+' '+r.level+'에 '+r.name+' 학생 자료가 이미 있습니다. 그 자료를 지우고 바꾸시겠습니까?')){drawRoster(true);return;}
  back.push([nk,R[nk]?copyRec(R[nk]):null]); delete R[k]; mark(k); if(V.ed===k) V.ed=nk; if(V.nt[k]){delete V.nt[k];V.nt[nk]=1;} if(V.ex[k]){delete V.ex[k];V.ex[nk]=1;}
 }
 R[nk]=r; mark(nk); drawAll(); drawRoster(true);
 toast(r.name+' 학생을 '+(f==='month'?monKo(v)+' 자료로 옮겼습니다.':f==='level'?v+' 반으로 바꿨습니다.':f==='mode'?v+' 수업으로 바꿨습니다.':'수업 방식 '+v+'(으)로 바꿨습니다.'),back);
}
function rowNums(k){var el=$('.stp-r[data-k="'+CSS_esc(k)+'"]'), r=R[k]; if(!el||!r) return; el.querySelector('[data-n]').textContent=numH(count(r.b)/2)+'시간'; el.querySelector('[data-d]').textContent=dayCount(r.b)+'일';}
function CSS_esc(s){return String(s).replace(/["\\]/g,'\\$&');}
function download(name,text){
 var u=URL.createObjectURL(new Blob([text],{type:'text/csv;charset=utf-8'})), a=document.createElement('a');
 a.href=u; a.download=name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function(){URL.revokeObjectURL(u);},4000);
}
function csv(){
 var q=function(v){v=String(v==null?'':v); if(/^[=+\-@\t]/.test(v)) v="'"+v; return '"'+v.replace(/"/g,'""')+'"';}, i, hd=['이름','반','수업 형태','수업 방식','대상 월','주 가능 시간','가능 요일 수','전달 사항'], rows;
 for(i=0;i<TOTAL;i++) hd.push(slotKo(i));
 rows=visible().map(function(k){var r=R[k], a=[r.name,r.level,r.mode,r.place,r.month,numH(count(r.b)/2),dayCount(r.b),r.note]; for(i=0;i<TOTAL;i++) a.push(r.b[i]?'O':''); return a;});
 download('시간표 집계 '+V.m+(V.lv==='전체'?'':' '+V.lv)+'.csv','\ufeff'+[hd].concat(rows).map(function(a){return a.map(q).join(',');}).join('\r\n'));
}
function wipe(ks,msg){var back=ks.map(function(k){return [k,copyRec(R[k])];}); ks.forEach(function(k){delete R[k];mark(k);}); V.ed=null;V.slot=null;V.hi=null; drawAll(); drawRoster(true); toast(msg,back);}

function onClick(e){
 var b=e.target.closest('button'), d, a, k, r, i; if(!b||!V) return; d=b.dataset;
 if(d.m){V.m=d.m;V.slot=null;V.hi=null;V.ed=null;drawAll();drawRoster(true);return;}
 if(d.lv){V.lv=d.lv;V.slot=null;V.hi=null;drawTop();drawRoster(true);return;}
 if(d.mode){V.mode=d.mode;V.hi=null;drawTop();drawRoster(true);return;}
 if(d.place){V.place=d.place;V.hi=null;drawTop();drawRoster(true);return;}
 if(d.i){V.slot=V.slot===+d.i?null:+d.i;drawHeat();return;}
 if(d.len){V.len=+d.len;V.hi=null;drawHeat();drawBlocks();drawPlan();return;}
 if(d.k&&b.classList.contains('stp-c')){V.k=+d.k;V.hi=null;drawHeat();drawPlan();return;}
 if(d.ex){if(V.ex[d.ex]) delete V.ex[d.ex]; else V.ex[d.ex]=1; V.hi=null; drawHeat(); drawPlan(); return;}
 if(d.hi){ /* 후보를 누르면 가능 인원 표에서 그 자리를 표시합니다 */
  if(V.hi&&V.hi.id===d.hi) V.hi=null;
  else{V.hi={id:d.hi,cells:[]}; d.hi.replace('p','').split('_').forEach(function(x){var q=x.split('.');V.hi.cells=V.hi.cells.concat(cellsOf(+q[0],+q[1]));});}
  drawHeat();drawBlocks();drawPlan();return;
 }
 if(d.day){V.form.days[+d.day]=V.form.days[+d.day]?0:1;b.setAttribute('aria-pressed',!!V.form.days[+d.day]);return;}
 if(d.s){ /* 시간 수정: 칸 하나 */
  k=b.closest('[data-x]').dataset.x; r=R[k]; if(!r) return; i=+d.s; r.b[i]=r.b[i]?0:1; r.at=Date.now(); b.classList.toggle('on',!!r.b[i]); b.setAttribute('aria-pressed',!!r.b[i]);
  undo=null; var ot=document.getElementById('stp-t'); if(ot) ot.remove();   /* 앞 작업을 되돌리면 방금 고친 칸까지 사라지므로 알림을 치웁니다 */
  mark(k); rowNums(k); drawHeat(); drawBlocks(); drawPlan(); return;
 }
 a=d.a; if(!a) return;
 if(a==='put'||a==='cut'){
  k=b.closest('[data-x]').dataset.x; r=R[k]; if(!r) return;
  if(!V.form.days.some(Boolean)){toast('요일을 하나 이상 고르십시오.');return;}
  if(V.form.to<=V.form.from){toast('끝 시각을 시작 시각보다 늦게 고르십시오.');return;}
  var back=[[k,copyRec(r)]], n=0;
  V.form.days.forEach(function(on,dd){if(!on) return; for(i=0;i<SPD;i++){var s=T0+30*i; if(s>=V.form.from&&s+30<=V.form.to&&!!r.b[dd*SPD+i]!==(a==='put')){r.b[dd*SPD+i]=a==='put'?1:0;n++;}}});
  if(!n){toast(a==='put'?'이미 모두 칠해져 있습니다.':'지울 칸이 없습니다.');return;}
  r.at=Date.now(); mark(k); drawTop(); drawRoster(true); toast(r.name+' 학생의 '+n+'칸을 '+(a==='put'?'칠했습니다.':'지웠습니다.'),back); return;
 }
 if(a==='all'){listed().forEach(function(x){if(R[x].hide){R[x].hide=false;mark(x);}}); drawTop(); drawRoster(true); return;}
 if(a==='csv'){csv();return;}
 if(a==='cp'){
  var tx=visible().map(function(x){r=R[x];return [r.name,r.level,r.mode,r.place,numH(count(r.b)/2)+'시간',dayCount(r.b)+'일',r.note.replace(/\s+/g,' ')].join('\t');}).join('\n');
  navigator.clipboard.writeText(tx).then(function(){toast('명단을 복사했습니다.');},function(){toast('복사하지 못했습니다.');}); return;
 }
 if(a==='clr'){var ks=inMonth(); if(ks.length&&window.confirm(monKo(V.m)+' 자료 '+ks.length+'명을 모두 지웁니다. 다른 기기에서도 지워집니다. 계속하시겠습니까?')) wipe(ks,monKo(V.m)+' 자료를 모두 지웠습니다.'); return;}
 if(a==='old'){var cur=thisMonth(), os=Object.keys(R).filter(function(x){return R[x].month<cur;}); if(os.length&&window.confirm('지난달까지의 자료 '+os.length+'건을 지웁니다. 계속하시겠습니까?')) wipe(os,'지난달까지의 자료를 지웠습니다.'); return;}
 var row=b.closest('.stp-r'); k=row&&row.dataset.k; r=k&&R[k]; if(!r) return;
 if(a==='ed'){V.ed=V.ed===k?null:k;drawRoster(true);}
 else if(a==='nt'){if(V.nt[k]) delete V.nt[k]; else V.nt[k]=1; drawRoster(true);}
 else if(a==='hd'){r.hide=!r.hide;r.at=Date.now();mark(k);V.hi=null;drawTop();drawRoster(true);toast(r.name+(r.hide?' 학생을 가렸습니다. 명단에는 남아 있습니다.':' 학생을 다시 표시합니다.'));}
 else if(a==='rm') wipe([k],r.name+' 학생을 지웠습니다.');
}
function onChange(e){
 var t=e.target, row; if(!V) return;
 if(t.dataset.t){V.form[t.dataset.t]=+t.value;return;}
 if(t.dataset.f){row=t.closest('.stp-r'); if(row&&R[row.dataset.k]) move(row.dataset.k,t.dataset.f,t.value);}
}
var nt=0;
function saveNote(t){
 var x=t.closest('[data-x]'), k=x&&x.dataset.x, r=k&&R[k], v=t.value.trim(); clearTimeout(nt);
 if(r&&r.note!==v){r.note=v;r.at=Date.now();mark(k);}
}
function onInput(e){var t=e.target; if(t.hasAttribute('data-note')){clearTimeout(nt); nt=setTimeout(function(){saveNote(t);},700);}}
function onBlur(e){var t=e.target; if(t.hasAttribute&&t.hasAttribute('data-note')){saveNote(t); if(rosterWait) setTimeout(function(){if(rosterWait) drawRoster();},350);}} /* 바로 다시 그리면 방금 누른 버튼이 사라져 눌리지 않습니다 */

/* ---------- 열기 · 닫기 ---------- */
function open(o){
 if(!o||!o.sid||!o.kb) return;
 if(!C||C.sid!==o.sid){C={sid:o.sid,pw:o.pw,kb:o.kb}; R={}; dirty={}; tok=''; rev=0; loaded=false; fails=0; ST={k:'load',at:0}; V=freshView();}
 else{C.pw=o.pw; C.kb=o.kb;} /* 그사이 관리 비밀번호나 관리자 파일이 바뀌었을 수 있습니다 */
 C.back=o.back; C.codes=o.codes||''; shownOn=true; openNo++;
 if(!styled){var s=document.createElement('style'); s.textContent=CSS; document.head.appendChild(s); styled=true;}
 var app=H().app; app.className='wrap wide'; $_top(false);
 app.innerHTML='<div class="vhead"><div class="row"><div><div class="who">시간표 집계</div><div class="lv" id="stp-st" role="status"></div></div><div class="hb"><button type="button" class="btn" id="stp-bk">'+esc(o.bk||'관리자 화면으로')+'</button><button type="button" class="btn" id="stp-out">로그아웃</button></div></div></div>'
  +'<div class="stp" id="stp"><div class="stp-warn" id="stp-w" role="alert"></div><div class="stp-empty" id="stp-ld">서버에서 자료를 불러오고 있습니다.</div><div id="stp-body" hidden>'
  +'<section class="card stp-bar" id="stp-bar" aria-label="대상 월과 필터"></section>'
  +'<div class="stp-cols">'
  +'<section class="card stp-side"><h2>제출 코드 넣기</h2><p class="sb">학생이 보낸 SP 코드를 붙여 넣습니다. 여러 개를 한꺼번에 넣어도 되고, 앞뒤에 다른 글이 있어도 됩니다.</p>'
  +'<textarea class="code" id="stp-in" aria-label="제출 코드" placeholder="SP2-…" autocapitalize="off" autocorrect="off" spellcheck="false"></textarea><button type="button" class="btn main full" id="stp-go">집계에 넣기</button><ul class="stp-res" id="stp-res" role="status"></ul>'
  +'<details class="stp-add"><summary>코드 없이 직접 추가</summary><div class="g"><div class="w"><label for="stp-an">이름</label><input type="text" id="stp-an" maxlength="40" autocomplete="off"></div><div><label for="stp-al">반</label><select id="stp-al">'+opts(LEVELS,'A2')+'</select></div><div><label for="stp-am">형태</label><select id="stp-am">'+opts(MODES,'그룹')+'</select></div><div><label for="stp-ap">방식</label><select id="stp-ap">'+opts(PLACES,'무관')+'</select></div></div><button type="button" class="btn full main" id="stp-ab">추가하고 시간 넣기</button></details></section>'
  +'<section class="card stp-heat"><h2>가능 인원</h2><p class="sb" id="stp-hs"></p><div class="stp-h" id="stp-hg"></div><div class="stp-lg" id="stp-lg"></div><div class="stp-det" id="stp-det" role="status"></div></section>'
  +'<section class="card stp-side"><h2>편성 후보</h2><p class="sb">한 회차에 가장 많은 학생이 들어오는 시간대입니다. 누르면 표에 표시됩니다.</p><div class="stp-rw" id="stp-len"></div><div id="stp-bl"></div></section>'
  +'<section class="card stp-full"><h2>주 횟수에 맞는 시간표 찾기</h2><p class="sb">위에서 고른 반의 학생이 매번 함께 들을 수 있는 요일 조합을 찾습니다. 수업 길이는 「편성 후보」에서 고른 값을 씁니다.</p><div class="stp-rw" id="stp-pk"></div><div class="stp-rw" id="stp-px"></div><div id="stp-pl"></div></section>'
  +'</div><section class="card"><h2>제출 명단</h2><p class="sb" id="stp-rs"></p><div id="stp-ro"></div><div class="stp-ft" id="stp-ft"></div></section></div></div>';
 var root=$('#stp');
 root.addEventListener('click',onClick); root.addEventListener('change',onChange); root.addEventListener('input',onInput); root.addEventListener('focusout',onBlur);
 $('#stp-go').addEventListener('click',function(){var t=$('#stp-in'); t.value=addCodes(t.value);});
 $('#stp-ab').addEventListener('click',addPerson);
 $('#stp-an').addEventListener('keydown',function(e){if(e.key==='Enter'&&!e.isComposing) addPerson();});
 $('#stp-bk').addEventListener('click',function(){if(!pushed){goBack();return;} var no=openNo; history.back(); setTimeout(function(){if(shownOn&&openNo===no) goBack();},600);}); /* 뒤로 가기 신호가 오지 않는 브라우저를 위한 대비 */
 $('#stp-out').addEventListener('click',logout);
 try{history.pushState({stp:1},'',location.href); pushed=true;}catch(e){pushed=false;}
 checkMonth(); drawAll(); window.scrollTo(0,0); cycle();
}
function $_top(h){var t=document.getElementById('top'); if(t) t.hidden=h;}
function addPerson(){
 var n=norm($('#stp-an').value).slice(0,40), r, k;
 if(!n){toast('이름을 입력하십시오.');$('#stp-an').focus();return;}
 r={name:n,level:$('#stp-al').value,month:V.m,mode:$('#stp-am').value,place:$('#stp-ap').value,note:'',hide:false,b:new Uint8Array(TOTAL),at:Date.now()}; k=keyOf(r);
 if(R[k]) toast(monKo(V.m)+' '+r.level+'에 '+n+' 학생이 이미 있습니다. 시간 수정 창을 엽니다.');
 else{R[k]=r;mark(k);toast(monKo(V.m)+' 자료에 '+n+' 학생을 추가했습니다. 가능한 시간을 넣으십시오.',[[k,null]]);}
 $('#stp-an').value=''; V.lv='전체';V.mode='전체';V.place='전체';V.ed=k; drawAll(); drawRoster(true);
 var x=$('.stp-r[data-k="'+CSS_esc(k)+'"]'); if(x) x.scrollIntoView({block:'start',behavior:'smooth'});
}
function hide(){shownOn=false; clearTimeout(timer); var t=document.getElementById('stp-t'); if(t) t.remove();}
function goBack(){ /* 관리자 화면으로. 아직 올리지 않은 변경은 화면을 떠난 뒤에도 이어서 올립니다 */
 if(!shownOn) return; hide(); pushed=false; var b=C&&C.back; if(Object.keys(dirty).length) cycle(); if(b) b();
}
async function logout(){
 if(H().askOut&&!H().askOut()) return;
 var b=$('#stp-out');
 if(Object.keys(dirty).length){
  if(b){b.disabled=true;b.textContent='저장 중…';}
  await Promise.race([(async function(){await cycle(); if(Object.keys(dirty).length) await cycle();})(),new Promise(function(r){setTimeout(r,5000);})]);
  if(Object.keys(dirty).length&&!window.confirm('서버에 저장하지 못한 변경이 '+Object.keys(dirty).length+'건 있습니다. 지금 로그아웃하면 사라집니다. 로그아웃하시겠습니까?')){if(b){b.disabled=false;b.textContent='로그아웃';}return;}
 }
 (H().leaveNow||H().leave)();
}
function close(){ /* 관리자 로그아웃: admin.js의 close()가 부릅니다. 이 기기에 자료를 남기지 않습니다 */
 if(C&&tok&&Object.keys(dirty).length){ /* 남은 변경이 있으면 마지막으로 한 번 보냅니다 */
  try{post('/kv',{tok:tok,now:Date.now(),since:rev,items:Object.keys(dirty).slice(0,100).map(function(k){return {k:k,v:R[k]?pack(R[k]):null,t:dirty[k]};})},true).catch(function(){});}catch(e){}
 }
 hide(); pushed=false; C=null; R={}; dirty={}; tok=''; rev=0; loaded=false; V=null; undo=null; planMemo={s:'',r:null}; ST={k:'load',at:0};
}
window.addEventListener('popstate',function(e){if(shownOn&&!(e.state&&e.state.stp)) goBack();}); /* 뒤로 가기: 포탈을 떠나지 않고 관리자 화면으로 */
document.addEventListener('visibilitychange',onSee); window.addEventListener('focus',onSee);
window.addEventListener('online',function(){if(C){fails=0;cycle();}});
window.addEventListener('beforeunload',onLeavePage);
window.HAStundenplan={open:open,close:close};
})();
