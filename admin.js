/* SODA-LERNPORTAL(학습 포탈) 관리자 화면. 로그인 화면에서 관리자 아이디로 로그인하면 index.html이 이 파일의 HAAdmin.open()을 부릅니다.
   관리자 파일(암호화)에 학생 명단과 학생 비밀번호가 들어 있어, 브라우저 안에서 학생 파일을 열어 현황을 계산합니다.
   계산한 현황은 암호화해 두었다가 바뀐 학생 파일만 다시 읽습니다(아래 「파일 읽기」 · 「계산해 둔 현황」 · 「현황 불러오기」).
   학생 추가·삭제는 GitHub API(Git Data API)로 저장소에 커밋 한 번으로 올립니다. 토큰이 필요합니다. */
(function(){
'use strict';
/* 저장소 이름은 페이지 주소(…github.io/저장소이름/)에서 읽습니다. 이름을 SODA-LERNPORTAL로 바꾸기 전 주소(HA-REPORT)에서 열어도 같은 저장소를 씁니다 */
var GH={owner:'SophiaDeutschAkademie',repo:(function(){var s=(location.pathname.split('/')[1]||'');return /^(soda-lernportal|ha-report)$/i.test(s)?s:'SODA-LERNPORTAL';})(),branch:'main'};
var UP='ABCDEFGHJKLMNPQRSTUVWXYZ', LO='abcdefghijkmnopqrstuvwxyz', DG='23456789', TKEY='ha-admin-token';
var LEVELS=['A2','B1','B2','C1','GRAMMATIK','ZERTIFIKAT A2','ZERTIFIKAT B1','ZERTIFIKAT B2','ZERTIFIKAT C1 HS','SNU'], EXAMS=['telc','GZ'];
function isZ(l){return /^ZERTIFIKAT/.test(l||'');}
var PR={state:'load',seen:{},sp:{},at:0}, A=null, S=null, st={}, token='', thr=7, flt='all', working=false, shown={}, styled=false, lastErr='', gen=0, pending={};

function H(){return window.HA;}
function $(s,r){return (r||document).querySelector(s);}
function esc(s){return H().esc(s);}

/* 난수와 인코딩 */
function randInt(n){
 var a=new Uint32Array(1), lim=Math.floor(4294967296/n)*n;
 do{crypto.getRandomValues(a);}while(a[0]>=lim);
 return a[0]%n;
}
function pickc(s){return s.charAt(randInt(s.length));}
function genPw(){
 var c=[],i,pool=UP+LO+DG;
 for(i=0;i<5;i++)c.push(pickc(UP));
 for(i=0;i<5;i++)c.push(pickc(LO));
 for(i=0;i<5;i++)c.push(pickc(DG));
 for(i=0;i<5;i++)c.push(pickc(pool));
 for(i=c.length-1;i>0;i--){var j=randInt(i+1),t=c[i];c[i]=c[j];c[j]=t;}
 return c.join('');
}
function randBytes(n){
 var out=new Uint8Array(n),o=0,l;
 while(o<n){l=Math.min(65536,n-o);crypto.getRandomValues(out.subarray(o,o+l));o+=l;}
 return out;
}
function hex10(){return Array.prototype.map.call(randBytes(10),function(x){return ('0'+x.toString(16)).slice(-2);}).join('');}
function decoySize(){return 30000+randInt(870000);}
function b64(u8){
 var s='',i,ch=0x8000;
 for(i=0;i<u8.length;i+=ch) s+=String.fromCharCode.apply(null,u8.subarray(i,i+ch));
 return btoa(s);
}
function randText(n){return b64(randBytes(Math.ceil(n*3/4)+4)).replace(/[+\/=]/g,'x').slice(0,n);}
function withPad(b){ /* 내용이 적은 학생 파일은 무작위 채움(pad)으로 가짜 파일과 비슷한 크기로 만듭니다 */
 var real={},k; for(k in b) if(k!=='pad') real[k]=b[k];
 if(JSON.stringify(real).length>=30000) return real;
 if(typeof b.pad==='string') return b;
 real.pad=randText(Math.max(0,decoySize()-JSON.stringify(real).length));
 return real;
}
async function encryptBundle(obj,pw,sid){
 var salt=randBytes(16), iv=randBytes(12), enc=new TextEncoder();
 var km=await crypto.subtle.importKey('raw',enc.encode(pw.trim().normalize('NFKC')),'PBKDF2',false,['deriveKey']);
 var key=await crypto.subtle.deriveKey({name:'PBKDF2',salt:salt,iterations:600000,hash:'SHA-256'},km,{name:'AES-GCM',length:256},false,['encrypt']);
 var ct=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv:iv,additionalData:enc.encode(sid)},key,enc.encode(JSON.stringify(obj))));
 var out=new Uint8Array(28+ct.length); out.set(salt,0); out.set(iv,16); out.set(ct,28);
 return out;
}

/* 날짜 */
function pad2(n){return (n<10?'0':'')+n;}
function ymd(d){return d.getFullYear()+'-'+pad2(d.getMonth()+1)+'-'+pad2(d.getDate());}
function parseD(s){var m=/^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(String(s||'').trim());return m?new Date(+m[1],+m[2]-1,+m[3]):null;}
function today0(){var t=new Date();return new Date(t.getFullYear(),t.getMonth(),t.getDate());}
function daysAgo(d){return Math.max(0,Math.round((today0()-d)/86400000));}
function fmtD(d){return (d.getFullYear()===today0().getFullYear()?'':d.getFullYear()+'.')+(d.getMonth()+1)+'.'+d.getDate();}
function agoText(n){return n===0?'오늘':n+'일 전';}
function agoNb(n){return agoText(n).replace(/ /g,'\u00a0');} /* 상태 칸에서 「2일 전」이 줄바꿈으로 갈라지지 않게 */

/* GitHub API */
async function gh(path,opt){
 opt=opt||{};
 var h={'Accept':opt.raw?'application/vnd.github.raw+json':'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'};
 if(token&&!opt.anon) h.Authorization='Bearer '+token;
 var init={method:opt.method||'GET',headers:h,cache:'no-store'};
 if(opt.body){init.body=JSON.stringify(opt.body);h['Content-Type']='application/json';}
 var r=await fetch('https://api.github.com/repos/'+GH.owner+'/'+GH.repo+'/'+path,init);
 if(!r.ok){var e=new Error('gh'+r.status);e.status=r.status;e.remain=r.headers.get('x-ratelimit-remaining');try{e.gh=(await r.json()).message;}catch(x){} throw e;}
 return opt.raw?await r.arrayBuffer():await r.json();
}
async function listData(){
 return (await dirList(true)).filter(function(f){return /\.bin$/.test(f.name)&&f.name!=='admin.bin';});
}
async function ghCommit(changes,msg,onStep){
 var ref=await gh('git/ref/heads/'+GH.branch), head=ref.object.sha;
 var cm=await gh('git/commits/'+head), tree=[], put=[], i, bl;
 for(i=0;i<changes.length;i++){
  if(onStep) onStep(i+1,changes.length);
  if(changes[i].del){tree.push({path:changes[i].path,mode:'100644',type:'blob',sha:null});continue;}
  bl=await gh('git/blobs',{method:'POST',body:{content:b64(changes[i].bytes),encoding:'base64'}});
  tree.push({path:changes[i].path,mode:'100644',type:'blob',sha:bl.sha}); if(/^data\//.test(changes[i].path)) put.push([bl.sha,changes[i].bytes]);
 }
 var nt=await gh('git/trees',{method:'POST',body:{base_tree:cm.tree.sha,tree:tree}});
 var nc=await gh('git/commits',{method:'POST',body:{message:msg,tree:nt.sha,parents:[head]}});
 await gh('git/refs/heads/'+GH.branch,{method:'PATCH',body:{sha:nc.sha,force:false}});
 dirNo++; dirCache={t:0,l:null}; dirP=null;
 put.forEach(function(x){dbPut('f',x[0],x[1].slice().buffer);}); /* 방금 올린 파일은 이 기기에 두어 다시 받지 않습니다 */
}

/* ===== 파일 읽기 (2026-12-24) =====
   예전에는 관리자 화면을 열 때마다 모든 학생 파일(합쳐서 수십 MB)을 GitHub API에서 세 개씩 받아 하나씩 열었습니다. 지금은 이렇게 읽습니다.
   1. 파일 목록(이름과 sha)만 먼저 받습니다. sha는 파일 내용에서 계산한 값이라, sha가 같으면 내용도 같습니다.
   2. 현황은 학생마다 sha와 함께 저장해 두고(아래 「계산해 둔 현황」), sha가 바뀐 학생의 파일만 받습니다.
   3. 파일은 이 기기에 받아 둔 것 → GitHub Pages → GitHub API 순서로 찾습니다. 받은 내용의 sha를 다시 계산해 목록과 같은 것만 쓰므로,
      Pages에 아직 반영되지 않은 예전 내용이 섞이지 않습니다. */
/* 저장소를 읽을 때: 토큰이 거부되면(만료 등) 토큰 없이 읽습니다. 공개 저장소라 됩니다(한 시간에 60번까지) */
var tokBad=null;
async function ghRead(path){
 if(token&&!tokBad){
  try{return await gh(path);}
  catch(e){if(!(e&&(e.status===401||e.status===403))) throw e; if(e.status===401) tokBad=e;}
 }
 return await gh(path,{anon:true});
}
/* 저장소 data/ 폴더의 파일 목록 [{name, sha, size}]. 이름과 sha만 오는 트리 API를 씁니다(contents API는 파일마다 주소가 여러 개 붙어 스무 배쯤 큽니다). 안 되면 contents로 읽습니다 */
var dirCache={t:0,l:null}, dirP=null, dirNo=0;
async function readDir(){
 try{
  var t=await ghRead('git/trees/'+GH.branch+':data');
  if(t&&t.tree&&!t.truncated) return t.tree.filter(function(x){return x.type==='blob';}).map(function(x){return {name:x.path,sha:x.sha,size:x.size||0};});
 }catch(e){if(e&&(e.status===401||e.status===403)) throw e;}
 return (await ghRead('contents/data?ref='+GH.branch)).filter(function(f){return f.type==='file';}).map(function(f){return {name:f.name,sha:f.sha,size:f.size||0};});
}
function dirList(force){
 if(!force&&dirCache.l&&Date.now()-dirCache.t<15000) return Promise.resolve(dirCache.l);
 if(!force&&dirP) return dirP;
 var no=dirNo, p=readDir().then(function(l){if(no===dirNo) dirCache={t:Date.now(),l:l}; if(dirP===p) dirP=null; return l;},function(e){if(dirP===p) dirP=null; throw e;});
 dirP=p; return p;
}
function fileIn(l,fid){return (l||[]).filter(function(x){return x.name===fid+'.bin';})[0]||null;}
function err404(){var e=new Error('nf');e.status=404;return e;}
function b64dec(s){var bin=atob(String(s).replace(/\s/g,'')),u=new Uint8Array(bin.length),i;for(i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);return u.buffer;}
function hexOf(u){return Array.prototype.map.call(u,function(x){return ('0'+x.toString(16)).slice(-2);}).join('');}
/* Git이 파일에 붙이는 sha: "blob 길이\0"와 내용의 SHA-1 */
async function gitSha(buf){
 var h=new TextEncoder().encode('blob '+buf.byteLength+'\0'), u=new Uint8Array(h.length+buf.byteLength);
 u.set(h,0); u.set(new Uint8Array(buf),h.length);
 return hexOf(new Uint8Array(await crypto.subtle.digest('SHA-1',u)));
}
function tfetch(url,init,ms){ /* ms 안에 응답이 시작되지 않으면 그만둡니다 */
 var c=window.AbortController?new AbortController():null, t=setTimeout(function(){if(c) c.abort();},ms);
 if(c) init.signal=c.signal;
 return fetch(url,init).then(function(r){clearTimeout(t);return r;},function(e){clearTimeout(t);throw e;});
}
function pause(ms){return new Promise(function(ok){setTimeout(ok,ms);});}

/* 이 기기에 두는 것(IndexedDB soda-admin). f: 받아 둔 파일(sha → 암호화된 내용 그대로, 저장소에 공개된 파일과 같음), c: 계산해 둔 현황(암호화).
   관리자 비밀번호와 로그인은 두지 않습니다. 쓸 수 없는 브라우저(사생활 보호 창 등)에서는 매번 새로 받습니다 */
var dbP=null;
function dbOpen(){
 if(!dbP) dbP=new Promise(function(ok){
  var q, over=false, t=setTimeout(function(){fin(null);},3000);
  function fin(d){if(over){if(d) d.close();return;} over=true; clearTimeout(t); ok(d);}
  try{q=indexedDB.open('soda-admin',1);}catch(e){fin(null);return;}
  q.onupgradeneeded=function(){q.result.createObjectStore('f');q.result.createObjectStore('c');};
  q.onsuccess=function(){var d=q.result; d.onversionchange=function(){d.close();dbP=null;}; d.onclose=function(){dbP=null;}; fin(d);};
  q.onerror=function(){fin(null);};
 });
 return dbP;
}
async function dbDo(store,mode,fn){ /* 실패하면 null */
 var d=await dbOpen(); if(!d) return null;
 return await new Promise(function(ok){
  try{
   var x=d.transaction(store,mode), q=fn(x.objectStore(store));
   x.oncomplete=function(){ok(q&&q.result!==undefined?q.result:null);};
   x.onerror=x.onabort=function(){ok(null);};
   setTimeout(function(){ok(null);},mode==='readonly'?3000:20000); /* 저장소가 응답하지 않는 브라우저에서 멈추지 않게 */
  }catch(e){ok(null);}
 });
}
function dbGet(store,k){return dbDo(store,'readonly',function(o){return o.get(k);});}
function dbPut(store,k,v){return dbDo(store,'readwrite',function(o){return o.put(v,k);});}
/* 저장소에 더 이상 없는 내용(바뀌기 전 파일)을 지웁니다 */
async function dbPrune(list){
 var on={}, ks=await dbDo('f','readonly',function(o){return o.getAllKeys();}); if(!ks) return;
 list.forEach(function(f){on[f.sha]=1;});
 ks=ks.filter(function(k){return !on[k];});
 if(ks.length) await dbDo('f','readwrite',function(o){ks.forEach(function(k){o.delete(k);});return null;});
}

/* 파일 하나를 sha로 받습니다. {sha, buf}를 돌려줍니다. 같은 파일을 동시에 두 번 받지 않습니다. keep: 다시 열 수 있게 메모리에 잠시 둡니다(최근 4개) */
var flying={}, recent=[];
function getFile(fid,sha,keep){
 var i; for(i=0;i<recent.length;i++) if(recent[i].sha===sha) return Promise.resolve(recent[i]);
 if(!flying[sha]) flying[sha]=pull(fid,sha).then(function(f){delete flying[sha];return f;},function(e){delete flying[sha];throw e;});
 return flying[sha].then(function(f){if(keep) recent=[f].concat(recent.filter(function(x){return x.sha!==f.sha;})).slice(0,4); return f;});
}
async function isHere(sha){return recent.some(function(x){return x.sha===sha;})||!!(await dbDo('f','readonly',function(o){return o.count(sha);}));}
async function pagesFile(fid,sha){ /* GitHub Pages 사본. 저장소에 올린 뒤 1~2분은 예전 내용일 수 있어 실제 sha를 함께 돌려줍니다 */
 var r=await tfetch('data/'+fid+'.bin'+(sha?'?v='+sha.slice(0,12):''),{cache:'no-store'},10000);
 if(!r.ok){var e=new Error('http'+r.status);e.status=r.status;throw e;}
 var b=await r.arrayBuffer();
 return {sha:await gitSha(b),buf:b};
}
async function pull(fid,sha){
 var b=await dbGet('f',sha), old=null, n, f;
 if(b&&b.byteLength&&await gitSha(b)===sha) return {sha:sha,buf:b};
 for(n=0;;n++){
  try{
   try{f=await pagesFile(fid,sha); if(f.sha===sha){dbPut('f',sha,f.buf);return f;} old=f;}catch(e){}
   /* contents API의 raw 응답은 작은 파일을 글자 코드로 바꿔 내용을 깨뜨릴 수 있어 Git blob(base64)으로 읽습니다 */
   b=b64dec((await ghRead('git/blobs/'+sha)).content); dbPut('f',sha,b);
   return {sha:sha,buf:b};
  }catch(e){
   if((!token||tokBad)&&old) return old; /* 토큰 없이 읽는 중이고 GitHub API 한도도 넘었으면 Pages 사본을 그대로 씁니다 */
   if(n||(e&&e.status&&e.status<500)) throw e;
   await pause(1000); /* 연결이 잠깐 끊긴 경우 한 번 더 */
  }
 }
}

/* 비밀번호에서 키를 계산해(PBKDF2 60만 번, index.html의 keyBits와 같음) 파일을 엽니다. 파일마다 0.05~0.3초가 걸리고 Chrome은 이 계산을 한 줄로 처리하므로,
   계산한 키를 메모리와 이 기기의 암호화한 현황(CC.k)에 두었다가 같은 파일을 다시 열 때 씁니다 */
var keys={};
async function bitsOf(pw,salt){
 var km=await crypto.subtle.importKey('raw',new TextEncoder().encode(String(pw).trim().normalize('NFKC')),'PBKDF2',false,['deriveBits']);
 return new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',salt:salt,iterations:600000,hash:'SHA-256'},km,256));
}
function keyFor(fid,pw,salt){
 var a=b64(salt), t=fnv(fid+'|'+pw), k=keys[fid], cc=CC, c=cc&&cc.k[fid];
 if(k&&k.a===a&&k.t===t) return k.p;
 k=keys[fid]={a:a,t:t,p:c&&c.a===a&&c.t===t?Promise.resolve(new Uint8Array(b64dec(c.b))):bitsOf(pw,salt)};
 if(cc) k.p.then(function(b){cc.k[fid]={a:a,t:t,b:b64(b)};},function(){});
 return k.p;
}
async function openBits(buf,bits,sid){
 var u=new Uint8Array(buf), k=await crypto.subtle.importKey('raw',bits,{name:'AES-GCM'},false,['decrypt']);
 return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:u.slice(16,28),additionalData:new TextEncoder().encode(sid)},k,u.slice(28))));
}
async function openFile(fid,pw,buf){return await openBits(buf,await keyFor(fid,pw,new Uint8Array(buf).slice(0,16)),fid);}

/* 관리자 파일. AF는 마지막으로 읽은 파일 {sha, buf, key}입니다. sha가 그대로면 다시 받거나 키를 다시 계산하지 않습니다. 부를 때마다 새 객체를 돌려줍니다 */
var AF=null;
async function adminFrom(list){
 var me=S, h=fileIn(list,me.sid), f, k, b; if(!h) throw err404();
 if(!AF||AF.sha!==h.sha){
  f=await getFile(me.sid,h.sha); k=await bitsOf(me.pw,new Uint8Array(f.buf).slice(0,16));
  if(S!==me) throw new Error('closed');
  AF={sha:f.sha,buf:f.buf,key:k};
 }
 b=await openBits(AF.buf,AF.key,me.sid);
 b.students=b.students||[]; b.decoys=b.decoys||[];
 return b;
}
async function adminFresh(){return await adminFrom(await dirList(true));}
/* 학생 파일의 가장 최근 내용. 파일 목록을 받지 못하면 GitHub Pages 사본으로 읽습니다 */
async function fetchFile(fid){
 var l=null, h; try{l=await dirList();}catch(e){}
 if(!l) return (await pagesFile(fid)).buf;
 h=fileIn(l,fid); if(!h) throw err404();
 return (await getFile(fid,h.sha)).buf;
}
function msgOf(e){
 if(e&&e.status===401) return '토큰이 올바르지 않거나 만료되었습니다.';
 if(e&&e.status===403){
  if(e.remain==='0') return 'GitHub 요청 한도를 넘었습니다. 잠시 뒤 다시 시도하십시오.';
  return '토큰에 이 저장소의 쓰기 권한이 없습니다. 토큰을 만들 때 Resource owner를 SophiaDeutschAkademie(조직)로 고르고 Contents를 Read and write로 설정해야 합니다. 조직이 토큰 승인을 요구하면 조직 관리자 승인도 필요합니다.'+(e.gh?' (GitHub 응답: '+e.gh+')':'');
 }
 if(e&&e.status===404) return '저장소나 파일을 찾을 수 없습니다. 토큰이 SODA-LERNPORTAL 저장소에 접근할 수 있는지 확인하십시오.';
 if(e&&(e.status===409||e.status===422)) return '다른 곳에서 저장소가 먼저 바뀌었습니다. 새로 불러오기를 누른 뒤 다시 시도하십시오.';
 if(e&&e.name==='OperationError') return '비밀번호가 맞지 않습니다.';
 if(e&&(e.name==='TypeError'||e.name==='AbortError')) return '네트워크에 연결하지 못했습니다. 잠시 뒤 다시 시도하십시오.';
 return (e&&e.message)||'알 수 없는 오류가 났습니다.';
}

/* 현황 계산 */
function lastOf(list){
 var best=null;
 (list||[]).forEach(function(x){var d=parseD(x&&x.date);if(d&&(!best||d>best))best=d;});
 return best;
}
function summarize(b){
 /* ZERTIFIKAT 레벨의 시험 기록·리포트는 학생 화면의 "시험 준비" 탭에서 보이므로 과제 첨삭이 아니라 시험 준비로 셉니다 */
 function inZ(x){return isZ((x&&x.level)||b.level);}
 var ex=b.exams||[], rp=b.reports||[];
 var hx=ex.filter(function(x){return !inZ(x);}), hr=rp.filter(function(x){return !inZ(x);});
 var zx=ex.filter(inZ), zr=rp.filter(inZ);
 var o={name:b.name,level:b.level,exam:b.exam||'',gr:Array.isArray(b.grammatik),sp:(b.sprechen&&b.sprechen.id)?String(b.sprechen.id):'',
  ha:{last:lastOf(hx.concat(hr)),n:Math.max(hr.length,hx.length)},
  vk:{last:lastOf(b.voka),n:(b.voka||[]).length},
  gm:{last:lastOf(b.grammatik),n:(b.grammatik||[]).length},
  rs:{last:lastOf((b.results||[]).concat(zx,zr)),n:(b.results||[]).length+Math.max(zr.length,zx.length)},
  tr:{last:lastOf(b.training),n:(b.training||[]).length}};
 o.last=[o.ha.last,o.vk.last,o.gm.last,lastOf(zx.concat(zr))].reduce(function(m,d){return d&&(!m||d>m)?d:m;},null);
 return o;
}
/* ===== 계산해 둔 현황 =====
   학생마다 파일의 sha와 summarize() 결과를 모아 암호화해 둡니다. 다음에 열 때 sha가 같으면 그대로 쓰고, 다르면 그 학생 파일만 다시 읽습니다.
   - 두는 곳: 이 기기의 IndexedDB(soda-admin의 c)와 학습 기록 저장 서버(soda-sync의 /kv, 관리자 파일 id 아래 admin-cache:1).
     서버에 둔 것은 처음 쓰는 기기에서 씁니다. 두 곳 모두 관리 비밀번호로 계산한 키로 암호화한 내용만 있습니다.
   - CC: {v 계산 방법 표시, u 서버에도 올렸으면 1, s:{파일 id:{h 파일 sha, t 비밀번호 표시, a 파일의 salt, m 현황}},
          k:{파일 id:{a salt, t 비밀번호 표시, b 파일을 여는 키}}, p 마지막 로그인 · 말하기, w 최근 7일 학습(아래 loadWeek)}. k · p · w는 이 기기에만 두고 서버에는 올리지 않습니다.
   - 현황 계산을 고치면 SUMV가 저절로 바뀌어 예전에 계산해 둔 것은 쓰지 않고 다시 계산합니다. summarize()가 새 함수를 부르게 하면 아래 SUMV 목록에도 더합니다. */
function fnv(t){var h=2166136261,i;for(i=0;i<t.length;i++){h^=t.charCodeAt(i);h=Math.imul(h,16777619);}return (h>>>0).toString(36);}
var CC=null, SUMV='1.'+fnv([summarize,lastOf,parseD,isZ].map(String).join('|')), CKEY='admin-cache:1';
var SYNC=String(window.SODA_SYNC_API||'https://soda-sync.windschlaf.workers.dev').replace(/\/+$/,'');
function dOut(v){var o,k; if(v instanceof Date) return {$d:ymd(v)}; if(v&&typeof v==='object'){o={};for(k in v)o[k]=dOut(v[k]);return o;} return v;}
function dIn(v){var o,k; if(v&&typeof v==='object'){if(v.$d) return parseD(v.$d); o={};for(k in v)o[k]=dIn(v[k]);return o;} return v;}
function tagOf(s){return fnv(s.fid+'|'+s.password);}
function hit(s,sha){var c=CC&&CC.s[s.fid]; return c&&c.t===tagOf(s)&&(!sha||c.h===sha)?c:null;}
function aadOf(me){return new TextEncoder().encode('soda-admin-cache|'+me.sid);}
function cacheKey(me){
 if(!me.ck) me.ck=bitsOf(me.pw,aadOf(me)).then(function(b){return crypto.subtle.importKey('raw',b,{name:'AES-GCM'},false,['encrypt','decrypt']);});
 return me.ck;
}
async function seal(me,o){
 var iv=randBytes(12), ct=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv:iv,additionalData:aadOf(me)},await cacheKey(me),new TextEncoder().encode(JSON.stringify(o))));
 var u=new Uint8Array(12+ct.length); u.set(iv,0); u.set(ct,12); return u;
}
async function unseal(me,buf){ /* 열리지 않으면(관리 비밀번호를 바꿈 등) null. 계산 방법이 다르면 현황은 버리고 키만 씁니다 */
 try{
  var u=new Uint8Array(buf), o=JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:u.slice(0,12),additionalData:aadOf(me)},await cacheKey(me),u.slice(12))));
  if(o.v!==SUMV) o={u:0,s:{},k:o.k,p:o.p,w:o.w};
  return {v:SUMV,u:o.u||0,s:o.s||{},k:o.k||{},p:o.p||null,w:o.w||null};
 }catch(e){return null;}
}
async function readLocal(me){
 cacheKey(me).catch(function(){}); /* 저장본을 찾는 동안 키를 함께 계산합니다 */
 var b=await dbGet('c',me.sid); return b?await unseal(me,b):null;
}
async function saveLocal(me){ /* 저장하지 못해도 화면에는 영향이 없습니다 */
 if(!CC||S!==me) return;
 if(PR.state==='ok'&&!PR.old) CC.p={seen:PR.seen,sp:PR.sp,at:PR.at};
 try{var u=await seal(me,CC); await dbPut('c',me.sid,u.buffer);}catch(e){}
}
async function syncPost(path,body){
 var r=await tfetch(SYNC+path,{method:'POST',headers:{'Content-Type':'text/plain'},body:JSON.stringify(body),credentials:'omit',cache:'no-store'},10000);
 if(!r.ok){var e=new Error('sync'+r.status);e.status=r.status;throw e;}
 return await r.json();
}
/* 저장 서버의 값 하나를 주고받습니다. since를 아주 크게 주어 같은 관리자 자료(시간표 집계 등)는 받지 않습니다 */
async function syncItem(me,item){
 var ks=[me.kb].concat(AF&&AF.key!==me.kb?[AF.key]:[]), i;
 for(i=0;!me.tok;i++){
  try{me.tok=(await syncPost('/token',{sid:me.sid,k:b64(ks[i])})).tok;} /* 로그인 뒤 관리자 파일이 새로 저장됐으면 새 파일의 키로 */
  catch(e){if(e.status!==401||i>=ks.length-1) throw e;}
 }
 try{return await syncPost('/kv',{tok:me.tok,now:Date.now(),since:2000000000,items:[item]});}
 catch(e){if(e.status===401) me.tok=''; throw e;}
}
/* 받기: 아주 오래된 시각(1)으로 빈 값을 보내면 서버는 받아들이지 않고 가지고 있는 값을 rej로 돌려줍니다. 그래서 한 번의 요청으로 이 값만 받습니다 */
function readServer(me){
 if(!me.srv) me.srv=syncItem(me,{k:CKEY,v:null,t:1}).then(function(r){
  var x=(r.rej||[]).filter(function(i){return i.k===CKEY&&i.v;})[0]; return x?unseal(me,b64dec(x.v)):null;
 }).catch(function(){return null;});
 return me.srv;
}
async function saveServer(me){
 var c=CC, u=await seal(me,{v:c.v,s:c.s}); /* 마지막 로그인 · 말하기는 말하기 서버에 있으므로 올리지 않습니다 */
 await syncItem(me,{k:CKEY,v:b64(u),t:Date.now()}); c.u=1;
}
function techOf(x){ /* 학생 파일을 읽지 못한 까닭(읽는 중이거나 읽었으면 빈 값) */
 if(!x||x.state==='load'||x.state==='ok') return '';
 return {nopw:'비밀번호 필요',missing:'파일 없음',badpw:'비밀번호 불일치'}[x.state]||'불러오기 실패';
}
/* 휴강: 명단의 hold(휴강 시작일)가 있으면 휴강 중입니다. 휴강 중인 학생은 VOKA 경과 알림과 다른 분류에서 빠지고 따로 모입니다.
   휴강을 풀면 back(복귀일)이 남고, 복귀일 뒤에 낸 VOKA가 없으면 경과일을 복귀일부터 셉니다(복귀하자마자 빨간색이 되지 않게).
   휴강을 정한 날 바로 풀면 잘못 누른 것으로 보고 back을 남기지 않습니다(toggleHold) */
function vkBase(s,vl){var bk=parseD(s.back); return (vl&&bk&&bk>vl)?bk:vl;}
function cls(s){
 var x=st[s.fid]||{state:'load'}, t=techOf(x);
 if(s.hold) return {k:'hold',label:'휴강 중',rank:4,n:0,why:t};
 if(x.state==='load') return {k:'load',label:'불러오는 중',rank:5,n:0};
 if(t) return {k:'warn',label:t,rank:1,n:0};
 var m=x.sum, vl=m.vk&&m.vk.last, base=vkBase(s,vl), n=base?daysAgo(base):0; /* 경과일은 VOKA 제출일만 기준으로 셉니다. VOKA 제출이 없으면 날짜를 셀 수 없으므로 빨간색으로 표시하지 않습니다 */
 if(vl) return n>=thr?{k:'late',label:n+'일 경과',rank:0,n:n}:{k:'ok',label:'정상',rank:3,n:n};
 return {k:'norec',label:'VOKA 제출 없음',rank:2,n:0};
}
function inFilter(c,f){
 if(f==='all') return true;
 if(f==='late') return c.k==='late';
 if(f==='norec') return c.k==='norec'||c.norec===true;
 return c.k===f;
}

/* 화면 */
var CSS='.wrap.wide{max-width:1280px}.top:has(+ .wrap.wide) .top-in{max-width:1280px}.wrap.wide.ad{max-width:1360px}.top:has(+ .wrap.ad) .top-in{max-width:1360px}'
/* 머리글: 이름 · 버튼 · 수업 바로가기를 한 묶음으로 둡니다 */
+'.vhead.adm{padding:16px 20px 18px}.adm .row{align-items:center}.vhead.adm .who{font-size:19px}.adm .who small{margin-left:8px;font-size:13.5px;font-weight:500;opacity:.78}'
+'.vhead.adm .hb .btn{padding:6px 13px;font-size:13.5px}.vhead.adm .hb .go{background:#fff;border-color:#fff;color:var(--acc)}.vhead.adm .hb .go:hover{background:#e1e5ee}#anmn{display:inline-block;min-width:18px;margin-left:6px;padding:0 5px;border-radius:999px;background:#c77b22;color:#fff;font-size:12px;font-weight:700;line-height:18px;text-align:center}#anmn[hidden]{display:none}'
+'.cls{display:flex;flex-wrap:wrap;gap:10px 28px;margin-top:14px;padding-top:14px;border-top:1px solid rgba(255,255,255,.16)}.cls ul{list-style:none;margin:0;padding:0;display:flex;gap:6px}'
+'.cls a,.cls .off{display:flex;align-items:center;justify-content:center;min-width:46px;height:36px;padding:0 13px;border-radius:9px;background:rgba(255,255,255,.12);color:#fff;font-size:13.5px;font-weight:600;line-height:1;text-decoration:none;white-space:nowrap}'
+'.cls .sh{display:none}.cls a:hover{background:rgba(255,255,255,.24)}.cls a:focus-visible{outline:2px solid #fff;outline-offset:2px}.cls .off{background:none;border:1px dashed rgba(255,255,255,.36);color:rgba(255,255,255,.62);font-weight:500}'
+'.clg{display:flex;align-items:center;gap:10px}.clg>span{font-size:13px;line-height:1.3;color:rgba(255,255,255,.8);white-space:nowrap}'
+'@media(max-width:520px){.vhead.adm .hb.s{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));width:100%}.vhead.adm .hb.s .btn{grid-column:span 2;overflow:hidden;text-overflow:ellipsis}.vhead.adm .hb.s .btn:nth-last-child(-n+2){grid-column:span 3}}'
+'@media(max-width:700px){.vhead.adm{padding:14px}.adm .row{gap:8px}.adm .who small{display:none}.vhead.adm .hb{gap:5px}.vhead.adm .hb .btn{padding:6px 9px;font-size:12.5px}.cls{gap:6px;margin-top:10px;padding-top:10px}.cls>ul{width:100%}.cls>ul li{flex:1 1 auto}.clg{width:100%;gap:8px}.clg>span{flex:none;width:52px;white-space:normal;font-size:12px}.clg ul{flex:1;display:grid;grid-template-columns:repeat(5,1fr)}.cls a,.cls .off{height:38px;min-width:0;padding:0 2px;font-size:12.5px}.cls .fu{display:none}.cls .sh{display:inline}}'
/* 지난 접속: 컴퓨터에서는 이름과 버튼 사이, 핸드폰에서는 그 아래 한 줄. 누르면 접속 기록 창이 열립니다 */
+'.alast{flex:1;min-width:0;display:flex;align-items:center;gap:7px;margin:0 6px;padding:5px 8px;border:0;border-radius:8px;background:none;color:rgba(255,255,255,.86);font:inherit;font-size:13px;line-height:1.5;text-align:left;cursor:pointer}.alast[hidden]{display:none}.alast:disabled{cursor:default}.alast:enabled:hover{background:rgba(255,255,255,.12)}.alast:focus-visible{outline:2px solid #fff;outline-offset:1px}'
+'.alast .k{flex:none;opacity:.72}.alast .v{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.alast i{font-style:normal}.alast em{flex:none;padding:0 8px;border-radius:999px;background:#fff;color:var(--bad);font-size:12px;font-style:normal;font-weight:700}.alast svg{flex:none;width:14px;height:14px;opacity:.72;transform:rotate(-90deg)}'
+'@media(max-width:900px){.alast{order:3;flex:1 0 100%;margin:0;padding:5px 0}}@media(max-width:700px){.alast{flex-wrap:wrap;gap:0 7px}.alast .v{white-space:normal}.alast .w{display:none}}'
+'.alog{list-style:none;margin:0;padding:0;border:1px solid var(--line);border-radius:12px;background:#fff;font-size:14px;line-height:1.5}.alog li{display:grid;grid-template-columns:104px minmax(0,1fr) auto;gap:2px 12px;align-items:baseline;padding:9px 14px}.alog li+li{border-top:1px solid #efece5}.alog b{font-weight:600;font-variant-numeric:tabular-nums;white-space:nowrap}.alog i{font-style:normal;color:var(--mute)}.alog span{display:flex;flex-wrap:wrap;align-items:baseline;gap:2px 7px}.nt-an.al{margin:14px 0 0}'
+'.alog em{padding:0 8px;border-radius:999px;background:var(--accbg);color:var(--acc);font-size:12px;font-style:normal;font-weight:600;white-space:nowrap}.alog em.nw{background:#fbe6e3;color:var(--bad)}'
+'@media(max-width:560px){.alog li{grid-template-columns:94px minmax(0,1fr);gap:0 10px;padding:9px 12px}.alog i{grid-column:2;font-size:13px}}'
/* 학생 현황: 제목 줄, 보기 칸(수를 보여 주면서 누르면 그 학생만 추림) */
+'.card.reg{padding:18px 20px 14px}.rgh{display:flex;flex-wrap:wrap;align-items:center;gap:6px 14px}.rgh h2{margin:0;font-size:18px}.rgb{display:flex;gap:6px}.ald{flex:1;margin:0;font-size:13px;line-height:1.5;color:var(--mute)}.ald.err{color:var(--bad)}'
+'.thr{display:inline-flex;align-items:center;gap:6px;font-size:13px;color:var(--mute);white-space:nowrap}.thr input{width:50px;border:1.5px solid var(--line);border-radius:8px;padding:3px 4px 3px 8px;font:inherit;font-size:13.5px;line-height:1.5;color:var(--ink);background:#fff}'
+'.flt{display:grid;grid-template-columns:repeat(6,1fr);gap:1px;margin:14px 0 6px;border:1px solid var(--line);border-radius:12px;background:var(--line);overflow:hidden}'
+'.flt button{border:0;background:#fff;padding:9px 14px 10px;text-align:left;line-height:1.3;cursor:pointer}.flt button:hover{background:#f7f8fb}.flt button:focus-visible{outline:2px solid var(--acc);outline-offset:-2px}'
+'.flt b{display:block;font-size:21px;line-height:1.25;font-variant-numeric:tabular-nums}.flt span{display:block;font-size:12.5px;color:var(--mute)}.flt .late b{color:var(--bad)}.flt .warn b{color:var(--warn)}.flt .n0 b{color:#b3aea4}'
+'.flt [aria-selected="true"]{background:var(--accbg);box-shadow:inset 0 -3px 0 var(--acc)}.flt [aria-selected="true"]:hover{background:var(--accbg)}.flt [aria-selected="true"] span{color:var(--acc);font-weight:600}'
/* 학생 표: 학생 한 명이 한 줄, 왼쪽에 레벨·반을 한 번만 적습니다. 레벨 변경 · 비밀번호 · 삭제는 「관리」를 누르면 줄 아래에 열립니다 */
+'.at{width:100%;border-collapse:separate;border-spacing:0;font-size:13.5px;line-height:1.5}.at th,.at td{padding:7px 8px;text-align:left;white-space:nowrap;font-weight:400}.at td{height:44px;border-top:1px solid #efece5}'
+'.at thead th{position:sticky;top:0;z-index:2;background:#fff;box-shadow:inset 0 -1px 0 #b9c0d0;color:var(--mute);font-size:12.5px;font-weight:600}.at thead abbr{display:none;text-decoration:none}.at .g1 td{border-top-color:#b9c0d0}.at tbody:first-of-type .g1 td{border-top-color:transparent}'
+'.at i{margin-left:2px;font-style:normal;font-size:12px;color:var(--mute)}.at .no i{margin-left:0;color:inherit}.at .cd,.at .cl,.at .cp{font-variant-numeric:tabular-nums}.at .no{color:#b3aea4}.at .yn,.at .cl i.o{display:none}'
+'.at .cv{width:108px}.at td.cv{vertical-align:top;padding:9px 6px 9px 2px;color:var(--acc)}.at th.cv{padding-left:2px}.cv>div{position:sticky;top:44px}.cv>div{white-space:normal;line-height:1.35}.cv b{margin-right:2px;font-size:19px}.cv b{white-space:nowrap}.cv b.lg{font-size:14px;line-height:1.8}.cv small{display:inline-block;font-size:12px;color:var(--mute)}.cv .z{display:block;color:var(--acc);font-weight:600;font-size:11.5px}.at i.ph{display:none}'
+'.at td.cn{font-size:14.5px}.at a.nm{font-weight:700;color:var(--acc);text-decoration:underline;text-decoration-color:#b9c0d0;text-underline-offset:4px;cursor:pointer}.at a.nm:hover{text-decoration-color:currentColor}.at a.nm:focus-visible{outline:2px solid var(--acc);outline-offset:3px;border-radius:3px}'
+'.at tr[data-f]:hover>td:not(.cv){background:#f7f8fb}.at tr.late>td:not(.cv){background:#fdf0ee}.at tr.late:hover>td:not(.cv){background:#fbe6e3}.at tr.late .cn a,.at tr.late .cn b{color:var(--bad)}.at tr.hold>td:not(.cv){background:#f5f6f9}'
/* 최근 7일: 학생 첫 화면의 게이지를 작게. 색은 index.html의 .wg와 같습니다 */
+'.wm{--g:#2F7D5B;--gt:#DBE9E2;display:inline-flex;align-items:center;gap:6px;vertical-align:middle}.mi .wm{--g:#C4752A;--gt:#F5E6D7}.lo .wm{--g:#B5504A;--gt:#F4E0DD}.no .wm{--gt:#e8e4db}.wm svg{flex:none;width:34px;height:19.7px}.wm path{fill:none;stroke:var(--gt);stroke-width:29;stroke-linecap:round}.wm .fg{stroke:var(--g)}.wm b{font-weight:600;font-variant-numeric:tabular-nums}.wm small{margin-left:1px;font-size:11px;font-weight:500}'
+'.at .ca{text-align:right}@media(min-width:1180px){.at th.cn{width:128px}.at th.cw{width:88px}.at th.cs{width:140px}.at th.cd{width:84px}.at th.cl{width:106px}.at th.cp{width:100px}.at .ca{width:156px}}.acts{display:inline-flex;gap:2px}.lvh{display:none}'
/* 「휴강 중」 묶음의 제목 줄: 줄 전체가 버튼입니다. 화살표는 위 줄들의 「관리」 화살표와 같은 자리에 둡니다 */
+'.at tr.hf{display:table-row}.at .hf td{height:auto;padding:0}.at .hf+tr>td{border-top-color:#efece5}.hf button{display:flex;align-items:center;gap:6px;width:100%;min-height:44px;padding:0 19px 0 2px;border:0;background:none;color:var(--acc);font:inherit;text-align:left;cursor:pointer}.hf button:hover{background:#f7f8fb}.hf button:focus-visible{outline:2px solid var(--acc);outline-offset:-2px;border-radius:8px}'
+'.hf b{font-size:14px}.hf small{font-size:12px;color:var(--mute)}.hf em{font-style:normal}.hf span{display:inline-flex;align-items:center;gap:5px;margin-left:auto;font-size:13px;font-weight:500;color:#4b5675}.hf svg{width:14px;height:14px}.hf [aria-expanded="true"] svg{transform:rotate(180deg)}'
+'.at tr.det>td,.at tr.det:hover>td:not(.cv){height:auto;padding:0 0 10px;border-top:0;background:#fff;white-space:normal}.pn{display:flex;flex-wrap:wrap;align-items:center;gap:10px 16px;padding:12px 14px;border-radius:10px;background:#eef1f6;font-size:13px}'
+'.pn label{display:inline-flex;align-items:center;gap:7px;color:#4b5675;font-weight:600}.lvs{font:inherit;font-size:13.5px;font-weight:500;padding:4px 6px;border:1.5px solid #c5cbd8;border-radius:8px;background:#fff;color:var(--ink)}.pn .pwv{display:inline-flex;flex-wrap:wrap;align-items:center;gap:6px 10px}.pn .pwv b{font-weight:600;font-size:13.5px}.pn .dng{margin-left:auto}'
+'.pn p{flex-basis:100%;margin:0;color:#4b5675;font-size:12.5px;line-height:1.7}.pn .btn.ph,.pn p.ph{display:none}.lnk{display:inline-flex;align-items:center;gap:6px}.lnk input{width:170px;min-width:0;border:1.5px solid #c5cbd8;border-radius:8px;padding:4px 8px;font:inherit;font-size:13px;background:#fff}'
/* 폭에 따라: 1380px 이하는 글자와 칸 사이를 조금 줄이고 로그인 날짜를 뺌, 1260px 이하는 마지막 말하기 칸을 뺌(「관리」 안에 있음), 1179px 이하는 학생마다 두 줄(최근 7일은 아랫줄의 로그인 앞), 800px 이하는 짧은 칸 이름, 700px 이하(핸드폰)는 개수와 휴강중 버튼도 「관리」 안으로, 420px 이하는 로그인 시각도 뺌, 358px 이하는 게이지 그림 없이 숫자만 */
+'@media(max-width:1380px){.at{font-size:13px}.at th,.at td{padding-left:5px;padding-right:5px}.at .cv{width:98px}.at .cl i.w{display:none}.acts .btn.sm{padding-left:8px;padding-right:8px}.hf button{padding-right:14px}}@media(max-width:1260px){.at .cp{display:none}}@media(min-width:1180px) and (max-width:1380px){.at td.cn{max-width:126px;overflow:hidden;text-overflow:ellipsis}}'
+'@media(max-width:1179px){.at{font-size:13.5px}.card.reg{padding:14px}.at,.at tbody,.at thead{display:block}.at thead{position:sticky;top:0;z-index:2;background:#fff;border-bottom:1px solid #b9c0d0}.at thead th{position:static;background:none;box-shadow:none;padding:7px 0}'
+'.at tr{display:grid;grid-template-columns:minmax(0,1fr) repeat(5,86px) 156px;align-items:center}.at td{height:auto;padding:0;border:0!important;background:none!important}.at .cv,.at thead .cw,.at thead .cs,.at thead .cl{display:none}'
+'.at tr.lvh{display:block;margin-top:14px;padding:4px 8px;border-radius:8px;background:var(--accbg);color:var(--acc)}.at tbody:first-of-type tr.lvh{margin-top:8px}.at tr.lvh td{display:inline;font-size:13.5px;font-weight:700}.at tr.lvh small{margin-left:3px;font-size:12px;font-weight:500;color:#4b5675}'
+'.at tr[data-f]{padding:9px 0 9px 8px;border-bottom:1px solid #efece5}.at thead tr{padding-left:8px}.at tr.late{background:#fdf0ee}.at tr.hold{background:#f5f6f9}.at .cn{grid-area:1/1}.at .cs{grid-area:2/1/3/7;justify-self:start;padding-top:4px;max-width:calc(100% - 266px);overflow:hidden;text-overflow:ellipsis}.at .cw{grid-area:2/1/3/7;justify-self:end;margin-right:118px;padding-top:4px}.at td.cw::before{content:"최근 7일 ";margin-right:3px;font-size:12.5px;color:#4b5675}.at .wm b{min-width:2.86em}.at .cl{grid-area:2/1/3/7;justify-self:end;padding-top:4px;font-size:12.5px;color:#4b5675}.at td.cl::before{content:"로그인 "}.at .ca{grid-area:1/7/3/8;width:auto}.at .cd{text-align:right}.at .yw{display:none}.at .od{position:relative}.at .yn{display:block;position:absolute;left:0;bottom:calc(100% - 2px);font-size:10.5px;line-height:1;color:var(--mute)}'
+'.at tr.hf{padding:0}.at tr.lvh.hf td{display:block}.at tr.lvh.hf small{margin-left:0}.hf button{padding:0 9px 0 8px;border-radius:8px}.hf button:hover{background:#d5dbe7}.hf b{font-size:inherit}'
+'.at tr.det{display:block;padding:0 0 10px}.at tr.det>td{display:block;padding:0}.pn{padding:12px}}'
+'@media(max-width:800px){.flt button{padding-left:10px;padding-right:6px}.at tr{grid-template-columns:minmax(0,1fr) repeat(5,75px) 152px}.at .cn i,.at thead .cd span{display:none}.at .cs i.ph{display:inline}.at thead abbr{display:inline}}'
+'@media(max-width:700px){.top:has(+ .wrap.ad){display:none}.flt{grid-template-columns:repeat(3,1fr);margin-top:10px}.flt button{padding:6px 10px 7px}.flt b{font-size:18px}.flt span{font-size:12px}.rgh h2{flex:1}.rgb{order:2}.ald{order:3;flex:1 1 auto}.thr{order:4}'
+'.at tr{grid-template-columns:minmax(0,1fr) repeat(5,clamp(34px,11.2vw,46px)) 40px}.at{font-size:12.5px}.at td.cw::before{content:none}.at .cw{margin-right:107px}.at .cs{max-width:calc(100% - 186px)}.at .wm{gap:4px}.at .cd i,.at tr.hold .cs i:not(.ph){display:none}.at .cd.no i{display:inline}.at .ca .hb{display:none}.at .ca .mg{width:40px;height:44px;padding:0;justify-content:center}.at .ca .mg span{display:none}.at .ca .btn.mg,.at .ca .btn.mg:hover{background:none;border-color:transparent}.at .ca .mg svg{box-sizing:border-box;width:28px;height:28px;padding:7px;border-radius:8px}.at .ca .mg[aria-expanded="true"] svg{background:#d5dbe7}.pn .btn.ph{display:inline-flex}.pn p.ph{display:block}.hf button{padding-right:13px}}'
+'@media(max-width:700px){.pn{gap:10px}}@media(max-width:420px){.at .cl i{display:none}.at .cw{margin-right:88px}.at .cs{max-width:calc(100% - 162px)}.at .wm svg{width:30px;height:17.4px}}@media(max-width:380px){.flt button{padding:6px 7px 7px}.flt span{font-size:11.5px;letter-spacing:-.02em}.thr{gap:5px}.thr input{width:42px;padding-left:8px;padding-right:2px}.at,.at .cl{font-size:12px}.at .cw{margin-right:84px}.at .cs{max-width:calc(100% - 149px)}.at .wm{gap:3px}.at .wm svg{width:24px;height:14px}}@media(max-width:358px){.at .cw{margin-right:83px}.at .cs{max-width:calc(100% - 120px)}.at .wm svg{display:none}}'
+'@media(max-width:350px){.at{font-size:11.5px}.at td.cn{font-size:14px}.at tr{grid-template-columns:minmax(0,1fr) repeat(5,11vw) 28px}.at .ca .mg{width:28px}.at .ca .mg svg{width:22px;height:22px;padding:4px}.at .cl{font-size:12px}.hf button{padding-right:7px}}'
/* 처리 결과 알림: 표를 어디까지 내려 보고 있어도 보이게 화면 아래쪽에 띄웁니다(시간표 집계 화면의 알림과 같은 모양) */
+'.toast{position:fixed;left:50%;bottom:calc(18px + env(safe-area-inset-bottom));z-index:950;transform:translateX(-50%);width:max-content;max-width:min(640px,calc(100vw - 28px));padding:12px 18px;border-radius:14px;background:#262220;color:#fff;font-size:14.5px;line-height:1.5;box-shadow:0 14px 40px rgba(20,24,36,.28);cursor:pointer}.toast:empty{display:none}.toast.err{background:var(--bad)}'
+'.badge{display:inline-block;border-radius:999px;padding:1px 10px;font-size:12.5px;font-weight:700;line-height:1.7;white-space:nowrap}'
+'.badge.ok{background:#e4f0e8;color:#2f6a4c}.badge.late{background:var(--bad);color:#fff}'
+'.badge.norec,.badge.load{background:#efece4;color:#6b665f}.badge.warn{background:#f4ead2;color:#7d5f1b}.badge.hold{background:#dfe4ee;color:#3f4a63}'
+'.btn.sm{padding:4px 10px;font-size:13px}.btn.dng{border-color:#c9a09b;color:var(--bad)}.btn.dng:hover{background:#f6e6e3}'
+'.btn.hb,.btn.mg{display:inline-flex;align-items:center;gap:5px;border-color:transparent;background:transparent;color:#4b5675;font-weight:500}.btn.hb:hover,.btn.mg:hover{background:#e3e7ef}.btn.hb:focus-visible,.btn.mg:focus-visible{outline:2px solid var(--acc);outline-offset:1px}.pn .btn.hb:not(.on){border-color:#c5cbd8;background:#fff}.btn.hb svg,.btn.mg svg{width:14px;height:14px;flex:none}.btn.mg svg{transition:transform .15s}.btn.mg[aria-expanded="true"]{background:#e1e5ee;border-color:var(--acc);color:var(--acc)}.btn.mg[aria-expanded="true"] svg{transform:rotate(180deg)}'
+'.btn.hb.on{background:#4b5675;border-color:#4b5675;color:#fff;font-weight:600}.btn.hb.on:hover{background:#3f4a63}@media(prefers-reduced-motion:reduce){.btn.mg svg{transition:none}}'
+'.mono{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;letter-spacing:.03em;overflow-wrap:anywhere}'
/* 표 보는 법과 학생 관리: 제목만 보이고, 누르면 아래에 열립니다 */
+'.fold>summary{display:flex;align-items:center;gap:10px;list-style:none;cursor:pointer}.fold>summary::-webkit-details-marker{display:none}.fold>summary>svg{width:16px;height:16px;flex:none;color:var(--mute);transition:transform .15s}.fold[open]>summary>svg{transform:rotate(180deg)}.fold>summary:focus-visible{outline:2px solid var(--acc);outline-offset:2px;border-radius:6px}@media(prefers-reduced-motion:reduce){.fold>summary>svg{transition:none}}'
+'.hlp{margin-top:10px;font-size:13px;color:var(--mute)}.hlp>summary{display:inline-flex;gap:5px;padding:4px 0;font-weight:600}.hlp ul{margin:4px 0 6px;padding-left:18px;line-height:1.75}'
+'.card.mgt{padding:16px 20px 6px}.mgt h2{margin:0 0 6px;font-size:18px}.acd{border-top:1px solid var(--line)}.acd>summary{min-height:48px;font-size:14.5px;font-weight:600}.acd>summary small{margin-left:auto;font-size:12.5px;font-weight:500;color:var(--mute);text-align:right}.acd>summary:not(:has(small))>svg{margin-left:auto}.acd>div{padding:0 0 16px}.acd .note{margin:0}.acd .note.bad{color:var(--bad)}'
+'@media(max-width:480px){.card.mgt{padding:14px 14px 4px}}'
+'.aform{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;align-items:end;margin:10px 0 0}'
+'.aform label{display:block;font-weight:600;font-size:13px;margin-bottom:4px}.aform .btn{height:44px}'
+'.aform input[type=text],.aform input[type=password],.aform input[type=number],.aform select{width:100%;height:44px;border:1.5px solid var(--line);border-radius:10px;padding:0 10px;font:inherit;font-size:15px;background:#fff;color:var(--ink)}'
+'.cred{border:1.5px solid var(--acc);background:#f1f3f8;border-radius:12px;padding:12px 14px;margin:4px 0 12px}'
+'.cred div{margin:2px 0}'
/* 공지사항 관리 창 */
+'.nt-an{margin:0 0 12px;font-size:13px;line-height:1.65}.nt-an b{color:var(--ink)}'
+'.nt-new{display:block;width:100%;margin:0 0 4px;padding:11px}'
+'.nt-form{background:#fff;border:1.5px solid var(--acc);border-radius:12px;padding:14px 16px 16px;margin:0 0 6px}'
+'.nt-form h3{margin:0 0 2px;font-size:15.5px}'
+'.nt-form .fl{display:block;font-weight:600;font-size:13px;margin:12px 0 5px}'
+'.nt-form input[type=text],.nt-form textarea{display:block;width:100%;border:1.5px solid var(--line);border-radius:10px;padding:9px 11px;font:inherit;font-size:15px;line-height:1.6;background:#fff;color:var(--ink)}'
+'.nt-form textarea{min-height:170px;resize:vertical;line-height:1.75}'
+'.nt-form input[type=text]:focus,.nt-form textarea:focus{outline:2px solid var(--accbg);border-color:var(--acc)}'
+'.nt-to{display:flex;flex-wrap:wrap;gap:4px 16px}'
+'.nt-form .chk{display:inline-flex;align-items:center;gap:6px;font-size:14px;line-height:1.6;cursor:pointer}'
+'.nt-form .chk input{width:16px;height:16px;margin:0;accent-color:var(--acc)}'
+'.nt-form .chk.pin{display:flex;align-items:flex-start;margin-top:14px}.nt-form .chk.pin input{margin-top:4px}.nt-form .chk.pin small{display:block;color:var(--mute);font-size:12.5px}'
+'.nt-fb{display:flex;flex-wrap:wrap;gap:8px;margin-top:16px}'
+'.nt-tools{display:flex;gap:6px;justify-content:flex-end;margin:0 16px 14px}'
+'.nt-lh{margin:16px 2px 8px;font-size:13.5px;color:var(--mute);font-weight:600}'
+'#namsg:empty{display:none}#namsg{margin:6px 2px 4px}'
/* 개인 수업 자료 창 */
+'.ezl a.btn{text-decoration:none}.ezl{list-style:none;margin:0 0 12px;padding:0;border:1px solid var(--line);border-radius:12px;background:#fff}.ezl li{display:flex;align-items:center;gap:12px;padding:12px 14px}.ezl li+li{border-top:1px solid #efece5}.ezl span{flex:1;min-width:0}.ezl b{display:block;font-size:14.5px;line-height:1.5}.ezl i{font-style:normal;font-size:12.5px;color:var(--mute)}.ezl .btn{flex:none}'
+'.ezm{margin:10px 2px 0;font-size:14px;line-height:1.6;color:var(--acc);font-weight:600}.ezm.err{color:var(--bad)}.nt-form .note{margin:2px 0 0;font-size:13px}';
function injectStyle(){
 if(styled) return;
 var s=document.createElement('style'); s.textContent=CSS; document.head.appendChild(s); styled=true;
}
/* 알림은 화면 아래쪽에 뜹니다(#atmsg). 잘 끝난 알림은 7초 뒤에 사라지고, 오류는 누르거나 다음 알림이 올 때까지 남습니다 */
var sayT=0;
function say(msg,err){
 var m=$('#atmsg'); clearTimeout(sayT); if(!m) return;
 m.className='toast'+(err?' err':''); m.textContent=msg||'';
 function hide(){if(working) sayT=setTimeout(hide,3000); else say('');}
 if(msg&&!err) sayT=setTimeout(hide,7000);
}
/* 「학생 관리」의 항목을 열고 그 자리로 갑니다 */
function openItem(id){
 var d=$('#'+id), i=d&&d.querySelector('input:not([type=file]):not([type=checkbox])'); if(!d) return;
 d.open=true; d.scrollIntoView({block:'center',behavior:'smooth'}); if(i) i.focus({preventScroll:true});
}
function mergePending(obj){
 Object.keys(pending).forEach(function(f){
  var p=pending[f], cur=obj.students.filter(function(s){return s.fid===f;})[0];
  if(cur){cur.password=p.pw;if(p.name)cur.name=p.name;if(p.level)cur.level=p.level;if(!cur.id)cur.id=p.id;}
  else obj.students.push({id:p.id,fid:f,name:p.name,level:p.level,password:p.pw,added:ymd(new Date())});
 });
}
async function flushPending(){
 if(working||!Object.keys(pending).length) return;
 busy(true);
 try{
  say('연결한 비밀번호를 저장하고 있습니다.');
  var fresh=await adminFresh(); mergePending(fresh);
  await commitChanges([{path:'data/'+S.sid+'.bin',bytes:await encryptBundle(withPad(fresh),S.pw,S.sid)}],'데이터 갱신');
  A=fresh; pending={};
  say('연결한 비밀번호를 저장했습니다.');
 }catch(e){say(msgOf(e),true);}
 finally{busy(false);renderTable();}
}
function busy(b){
 working=b;
 document.querySelectorAll('#aman .btn,#atb .btn:not([data-a="more"]),#atb select,#arf').forEach(function(x){x.disabled=b;});
}
function needToken(){
 if(token) return true;
 say('GitHub 토큰을 먼저 입력하십시오. 「학생 관리」의 「GitHub 토큰」에서 입력합니다.',true); openItem('m-tok');
 return false;
}

/* 수업 바로가기: 학생 화면 「학습 진행하기」와 같은 목록(index.html의 LEARN)을 머리글 안에 한 줄로 보여 줍니다. 목록을 바꾸면 여기도 같이 바뀝니다.
   SODA A2 · B1 · B2 · C1과 Zwischen den Zeilen(ZdZ)은 학생용과 선생님용을 나누어 두 묶음으로 두고, 두 묶음의 순서를 똑같이 맞춥니다 */
var probed={};
var CH={a2:'A2',b1:'B1',b2:'B2',c1:'C1'}, SHORT={gr:'GRAMMATIK'}; /* SHORT: 핸드폰에서 쓰는 짧은 이름 */
function chOf(lv){var c=(A&&A.chapters&&A.chapters[lv])||{};return c;}
function linkSub(x){ /* 버튼에 마우스를 올리면 보이는 설명 */
 if(CH[x.k]){var n=Object.keys(chOf(CH[x.k])).length;return x.t+' 학생용. '+(n?'챕터 비밀번호 '+n+'개를 자동으로 입력합니다':'챕터 비밀번호가 등록되어 있지 않습니다');}
 return x.k==='zdz'?x.t+' 학생용':x.t+'. '+x.d;
}
function linkItem(x){
 var sub=linkSub(x), two=CH[x.k]||(x.k==='zdz'?'ZdZ':''), nm=two||x.t, sh=SHORT[x.k]; /* two: 학생용과 선생님용이 따로 있는 버튼의 이름 */
 if(x.probe&&probed[x.k]!==true) return '<span class="off" title="준비 중입니다">'+esc(nm)+'</span>';
 return '<a href="'+esc(x.u)+'" target="_blank" rel="noopener" data-k="'+esc(x.k)+'" title="'+esc(sub)+'"'+(two?' aria-label="'+esc(x.t)+' 학생용"':'')+'>'+(sh?'<span class="fu">'+esc(nm)+'</span><span class="sh">'+esc(sh)+'</span>':esc(nm))+'</a>';
}
function chSummary(){
 return ['A2','B1','B2','C1'].map(function(l){var n=Object.keys(chOf(l)).length;return n?l+' '+n+'개':'';}).filter(Boolean).join(' · ')||'아직 없음';
}
/* 선생님용은 SODA A2 · B1 · B2 · C1과 Zwischen den Zeilen(ZdZ)입니다. ZdZ는 텍스트마다 Explikation(직역 · 번역 · 낱말 설명) 화면이 더 있는 목차를 엽니다(아래 openZdzTeacher).
   SODA A2 · B1 · B2 · C1은 Arbeitsblatt에 「정답」 버튼과 「정답 보기」가, Explikation에 직역 · 번역 · 낱말 설명이 있는 화면으로 엽니다(주소에 ?lehrer=1). 문항마다 답 쓰는 칸도 있습니다.
   위의 SODA A2 등 버튼과 학생 화면의 링크는 학생용입니다: 정답 없이 문항마다 답 쓰는 칸이 있습니다.
   챕터 앱은 이 브라우저의 선생님 통과 로그인으로 선생님용 확인 파일이 열릴 때만 정답을 보여 주므로, 열기 전에 통과 로그인을 남깁니다 */
function teacherUrl(u){var i=u.indexOf('#');return i<0?u+'?lehrer=1':u.slice(0,i)+'?lehrer=1'+u.slice(i);}
function twoList(){var L=H().learn||[];return L.filter(function(x){return CH[x.k];}).concat(L.filter(function(x){return x.k==='zdz';}));}
function teacherItem(x){
 if(x.k==='zdz') return '<a href="'+esc(teacherUrl(x.u))+'" target="_blank" rel="noopener" data-tk="zdz" title="'+esc(x.t+' 선생님용(텍스트마다 Explikation: 직역 · 번역 · 낱말 설명)')+'" aria-label="'+esc(x.t)+' 선생님용">ZdZ</a>';
 if(x.probe&&probed[x.k]!==true) return '<span class="off" title="준비 중입니다">'+esc(CH[x.k])+'</span>';
 var n=Object.keys(chOf(CH[x.k])).length, sub=x.t+' 선생님용(Explikation 직역 · 낱말 설명, Arbeitsblatt 정답). '+(n?'챕터 비밀번호 '+n+'개를 자동으로 입력합니다':'챕터 비밀번호가 등록되어 있지 않습니다');
 return '<a href="'+esc(teacherUrl(x.u))+'" target="_blank" rel="noopener" data-tk="'+esc(x.k)+'" title="'+esc(sub)+'" aria-label="'+esc(x.t)+' 선생님용">'+esc(CH[x.k])+'</a>';
}
function linksHtml(){
 var L=H().learn||[], T=twoList(); if(!L.length) return '';
 function li(x,id,f){return '<li id="'+id+x.k+'">'+f(x)+'</li>';}
 return '<nav class="cls" id="alnav" aria-label="수업 바로가기"><ul>'+L.filter(function(x){return T.indexOf(x)<0;}).map(function(x){return li(x,'al-',linkItem);}).join('')+'</ul>'
  +(T.length?'<div class="clg"><span>SODA 학생용</span><ul>'+T.map(function(x){return li(x,'al-',linkItem);}).join('')+'</ul></div><div class="clg"><span>SODA 선생님용</span><ul>'+T.map(function(x){return li(x,'alt-',teacherItem);}).join('')+'</ul></div>':'')+'</nav>';
}
function lsay(msg,err){say(msg,err);}
function refreshLinks(){
 (H().learn||[]).forEach(function(x){var li=$('#al-'+x.k);if(li)li.innerHTML=linkItem(x);});
 twoList().forEach(function(x){var li=$('#alt-'+x.k);if(li)li.innerHTML=teacherItem(x);});
 var n=$('#alpwn'); if(n) n.textContent=chSummary();
}

/* SODA A2 · B1 · B2: 챕터 앱은 같은 사이트의 sessionStorage 'pw'+챕터 번호(예: pw01)에 맞는 비밀번호가 있으면 입력 없이 엽니다.
   새 탭을 열면서 그 탭의 sessionStorage에 비밀번호를 넣습니다. 이 탭에는 남기지 않습니다. 학생 화면의 링크는 바뀌지 않습니다 */
function putPw(st,pw,on){Object.keys(pw).forEach(function(no){try{if(on)st.setItem('pw'+no,pw[no]);else st.removeItem('pw'+no);}catch(e){}});}
function openWithPw(url,pw,w0){
 var w=null;
 if(w0&&!w0.closed){ /* 저장소에 올리는 동안 먼저 열어 둔 빈 탭: 그 탭에 비밀번호를 넣고 주소를 바꿉니다 */
  w=w0; try{putPw(w.sessionStorage,pw,true);}catch(e){} try{w.location.replace(url);}catch(e){}
 }else{
  putPw(sessionStorage,pw,true); /* 새 탭은 여는 순간 이 탭의 sessionStorage를 복사합니다 */
  try{w=window.open(url,'_blank');}catch(e){w=null;}
  putPw(sessionStorage,pw,false);
 }
 if(!w){lsay('새 탭이 막혔습니다. 브라우저 주소창 오른쪽의 팝업 차단 표시에서 이 사이트를 허용한 뒤 다시 누르십시오.',true);return;}
 var path=new URL(url,location.href).pathname, n=0;
 (function fill(){ /* 복사가 안 되는 브라우저를 위해 새 탭이 열린 뒤 한 번 더 넣습니다 */
  try{
   if(w.closed) return;
   if(w.location.pathname===path&&w.document.readyState!=='loading'){putPw(w.sessionStorage,pw,true);w.opener=null;return;}
  }catch(e){}
  if(++n<150) setTimeout(fill,100);
 })();
}

/* SODA GRAMMATIK · 눈치코치: 학습 포탈 로그인을 확인하므로 선생님 통과 로그인을 남긴 뒤 엽니다. 선생님용 확인 파일이 없으면 한 번 만듭니다(토큰 필요).
   이 브라우저에 학생의 로그인이 있으면 바꿉니다. 그대로 두면 그 학생으로 열려, 선생님이 누른 것이 학생 기록에 섞입니다. 학생 쪽은 머리글의 「○○ 화면」으로 다시 들어갑니다 */
async function encryptRaw(obj,key,sid){
 var iv=randBytes(12), enc=new TextEncoder();
 var k=await crypto.subtle.importKey('raw',key,'AES-GCM',false,['encrypt']);
 var ct=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv:iv,additionalData:enc.encode(sid)},k,enc.encode(JSON.stringify(obj))));
 var out=new Uint8Array(28+ct.length); out.set(randBytes(16),0); out.set(iv,16); out.set(ct,28);
 return out;
}
async function makeTeacher(){
 var files=await listData(), names={}, k;
 files.forEach(function(f){names[f.name]=1;});
 var fresh=await adminFresh();
 if(fresh.teacher&&fresh.teacher.sid&&fresh.teacher.k){A.teacher=fresh.teacher;return fresh.teacher;}
 var sid=hex10(); while(names[sid+'.bin']) sid=hex10();
 var key=randBytes(32);
 fresh.teacher={sid:sid,k:b64(key)};
 var changes=[{path:'data/'+sid+'.bin',bytes:await encryptRaw(withPad({role:'teacher'}),key,sid)}], count=files.length+1;
 for(k=0;k<fresh.decoys.length;k++){ /* 가짜 파일 하나를 지워 파일 수를 20개 단위로 유지합니다 */
  if(names[fresh.decoys[k]+'.bin']){changes.push({path:'data/'+fresh.decoys[k]+'.bin',bytes:null,del:true});fresh.decoys.splice(k,1);count--;break;}
 }
 while(count%20!==0){var d=hex10();changes.push({path:'data/'+d+'.bin',bytes:randBytes(decoySize())});fresh.decoys.push(d);count++;}
 mergePending(fresh);
 changes.push({path:'data/'+S.sid+'.bin',bytes:await encryptBundle(withPad(fresh),S.pw,S.sid)});
 await ghCommit(changes,'데이터 갱신',function(i,n){lsay('선생님용 확인 파일을 저장소에 올리고 있습니다. ('+i+'/'+n+')');});
 A=fresh; pending={};
 return fresh.teacher;
}
async function openGrammatik(url){
 if(A.teacher&&H().teacherSess(A.teacher,true)){window.open(url,'_blank','noopener');return;}
 if(!token){lsay('처음 한 번은 선생님용 확인 파일을 만들어야 합니다. 아래 "학생 관리"에서 GitHub 토큰을 입력한 뒤 다시 누르십시오.',true);return;}
 if(working) return;
 var w=window.open('about:blank','_blank'); /* 저장소에 올리는 동안 팝업 차단을 피하려고 탭을 먼저 엽니다 */
 busy(true);
 try{
  var t=await makeTeacher();
  H().teacherSess(t,true);
  lsay('');
  if(w&&!w.closed){w.opener=null;w.location.replace(url);} else window.open(url,'_blank','noopener');
 }catch(e){if(w&&!w.closed)w.close();lsay(msgOf(e),true);}
 finally{busy(false);}
}
async function openKursTeacher(url,lv){
 var pw=chOf(lv);
 if(A.teacher&&H().teacherSess(A.teacher,true)){openWithPw(url,pw);return;}
 if(!token){lsay('처음 한 번은 선생님용 확인 파일을 만들어야 합니다. 아래 "학생 관리"에서 GitHub 토큰을 입력한 뒤 다시 누르십시오.',true);return;}
 if(working) return;
 var w=window.open('about:blank','_blank'); /* 저장소에 올리는 동안 팝업 차단을 피하려고 탭을 먼저 엽니다 */
 busy(true);
 try{
  var t=await makeTeacher();
  H().teacherSess(t,true);
  lsay('');
  openWithPw(url,pw,w);
 }catch(e){if(w&&!w.closed)w.close();lsay(msgOf(e),true);}
 finally{busy(false);}
}
/* Zwischen den Zeilen 선생님용. 텍스트 자료(ZdZ 저장소 lehrer/*.bin)의 열쇠는 lehrer/key.json에 챕터 비밀번호 두 개(A2와 B1의 같은 번호)로 잠겨 있습니다.
   관리자 파일에 등록된 비밀번호로 그 열쇠를 열어 선생님 통과 로그인에 함께 넣으면(zk) ZdZ가 자료를 엽니다. 열쇠는 이 화면을 새로 열 때까지 기억합니다 */
var zdzK='';
async function zdzKey(){
 if(zdzK) return zdzK;
 var r=await fetch('/ZdZ/lehrer/key.json',{cache:'no-cache'}), i, x; if(!r.ok){x=new Error('http'+r.status);x.status=r.status;throw x;}
 var j=await r.json(), enc=new TextEncoder();
 for(i=0;i<j.slots.length;i++){
  var s=j.slots[i], p=s.p.map(function(n){var q=n.split('-');return chOf(q[0])[q[1]];});
  if(!p[0]||!p[1]) continue;
  try{
   var km=await crypto.subtle.importKey('raw',enc.encode(p.join('\n')),'PBKDF2',false,['deriveKey']);
   var k=await crypto.subtle.deriveKey({name:'PBKDF2',salt:b64dec(s.s),iterations:j.it,hash:'SHA-256'},km,{name:'AES-GCM',length:256},false,['decrypt']);
   var w=new Uint8Array(b64dec(s.w));
   zdzK=b64(new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv:w.subarray(0,12),additionalData:enc.encode('zdz-lehrer-key')},k,w.subarray(12))));
   return zdzK;
  }catch(e){}
 }
 return '';
}
async function openZdzTeacher(url){
 if(zdzK&&A.teacher&&H().teacherSess(A.teacher,true,zdzK)){window.open(url,'_blank','noopener');return;}
 if(!A.teacher&&!token){lsay('처음 한 번은 선생님용 확인 파일을 만들어야 합니다. 아래 "학생 관리"에서 GitHub 토큰을 입력한 뒤 다시 누르십시오.',true);return;}
 if(working) return;
 var w=window.open('about:blank','_blank'); /* 열쇠를 여는 동안 팝업 차단을 피하려고 탭을 먼저 엽니다 */
 busy(true);
 try{
  var zk=await zdzKey();
  if(!zk){if(w&&!w.closed)w.close();lsay('Zwischen den Zeilen 선생님용은 SODA A2와 B1의 챕터 비밀번호로 잠겨 있습니다. 아래 "학생 관리"의 「챕터 비밀번호 등록」에서 비밀번호 파일을 등록한 뒤 다시 누르십시오.',true);return;}
  var t=A.teacher||await makeTeacher();
  H().teacherSess(t,true,zk);
  lsay('');
  if(w&&!w.closed){w.opener=null;w.location.replace(url);} else window.open(url,'_blank','noopener');
 }catch(e){if(w&&!w.closed)w.close();lsay(msgOf(e),true);}
 finally{busy(false);}
}
function onTeacherLinks(e){
 var a=e.target.closest('a[data-tk]'); if(!a) return;
 if(a.dataset.tk==='zdz'){e.preventDefault();openZdzTeacher(a.href);return;}
 if(!CH[a.dataset.tk]) return;
 e.preventDefault();
 openKursTeacher(a.href,CH[a.dataset.tk]);
}
function onLinks(e){
 var a=e.target.closest('a[data-k]'); if(!a) return;
 var k=a.dataset.k;
 if(k==='gr'||k==='nk'){e.preventDefault();openGrammatik(a.href);return;} /* 학습 포탈 로그인을 확인하는 앱: 선생님 통과 로그인을 남기고 엽니다 */
 if(CH[k]){var pw=chOf(CH[k]);if(Object.keys(pw).length){e.preventDefault();openWithPw(a.href,pw);}}
}

/* 챕터 비밀번호 등록: 챕터 비밀번호 파일(HTML)을 고르면 읽어서 관리자 파일 안에 암호화해 넣습니다. 저장소에 평문으로 올리지 않습니다.
   - HTML: <section id="a2">처럼 레벨별로 묶인 표(챕터 번호 .no와 비밀번호 <code>). 묶음이 없으면 파일 이름이나 제목의 A2 · B1 · B2 · C1로 레벨을 정합니다.
   - 텍스트: 한 줄에 "A2 01 비밀번호" */
function pad2s(n){n=String(parseInt(n,10));return n.length<2?'0'+n:n;}
function lvIn(t){var m=/\b(A2|B1|B2|C1)\b/i.exec(String(t||'').replace(/[_\-]/g,' '));return m?m[1].toUpperCase():'';}
function parsePwFile(name,text){
 var out={}, add=function(lv,no,pw){if(!lv||!no||!pw)return;(out[lv]=out[lv]||{})[pad2s(no)]=pw;};
 if(/<code[\s>]/i.test(text)){
  var doc=new DOMParser().parseFromString(text,'text/html');
  var secs=Array.prototype.filter.call(doc.querySelectorAll('section[id]'),function(x){return lvIn(x.id);});
  var groups=secs.length?secs.map(function(x){return [lvIn(x.id),x];}):[[lvIn(name)||lvIn((doc.querySelector('h1,h2,title')||{}).textContent),doc.body]];
  groups.forEach(function(g){
   g[1].querySelectorAll('code').forEach(function(c){
    var row=c.parentElement; while(row&&row!==g[1]&&!row.querySelector('.no')) row=row.parentElement;
    var noEl=row&&row!==g[1]?row.querySelector('.no'):null, no=noEl&&/\d+/.exec(noEl.textContent);
    add(g[0],no&&no[0],c.textContent.trim());
   });
  });
 }else{
  String(text).split(/\r?\n/).forEach(function(l){var m=/^\s*(A2|B1|B2|C1)\s*[-·.\s]\s*(\d{1,2})\s*[:\-·.\s]\s*(\S+)\s*$/i.exec(l);if(m)add(m[1].toUpperCase(),m[2],m[3]);});
 }
 return out;
}
async function savePwFiles(fl){
 if(!fl||!fl.length) return;
 if(working) return;
 if(!token){lsay('챕터 비밀번호를 저장하려면 아래 "학생 관리"에서 GitHub 토큰을 먼저 입력하십시오.',true);return;}
 var got={}, i, lv, n=0, txt;
 for(i=0;i<fl.length;i++){
  txt=await fl[i].text(); var r=parsePwFile(fl[i].name,txt);
  for(lv in r){got[lv]=got[lv]||{};Object.keys(r[lv]).forEach(function(no){got[lv][no]=r[lv][no];n++;});}
 }
 if(!n){lsay('파일에서 챕터 비밀번호를 찾지 못했습니다. 챕터 비밀번호 HTML 파일을 고르십시오.',true);return;}
 busy(true);
 try{
  var fresh=await adminFresh(); mergePending(fresh);
  fresh.chapters=fresh.chapters||{};
  for(lv in got){fresh.chapters[lv]=fresh.chapters[lv]||{};Object.keys(got[lv]).forEach(function(no){fresh.chapters[lv][no]=got[lv][no];});}
  await ghCommit([{path:'data/'+S.sid+'.bin',bytes:await encryptBundle(withPad(fresh),S.pw,S.sid)}],'데이터 갱신',function(){lsay('관리자 파일에 저장하고 있습니다.');});
  A=fresh; pending={};
  refreshLinks();
  lsay('챕터 비밀번호를 저장했습니다: '+Object.keys(got).map(function(l){return l+' '+Object.keys(got[l]).length+'개';}).join(' · ')+'. 이제 수업 바로가기에서 비밀번호 입력 없이 열립니다.');
 }catch(e){lsay(msgOf(e),true);}
 finally{busy(false);}
}
/* 시간표 집계(stundenplan.js): 학생이 보낸 SP 제출 코드를 모아 반을 편성하는 화면입니다. 자료는 저장 서버(soda-sync)에 관리자 파일 id로 저장해
   어느 기기에서나 관리자로 로그인하면 같은 자료가 보입니다. 파일은 처음 누를 때 받습니다. stundenplan.js를 고치면 SPV를 올립니다 */
var SPV='5';
function openStundenplan(o){ /* o: 수강 신청 화면에서 보낼 때 {codes: 넣을 코드, bk: 돌아가는 버튼의 글, back} */
 if(!A||!S) return;
 if(working){lsay('저장이 끝난 뒤 다시 누르십시오.');return;}
 o=o&&o.codes?o:{};
 loadScreen('HAStundenplan','stundenplan.js?v='+SPV,$('#stpb'),'시간표 집계',function(){
  window.HAStundenplan.open({sid:S.sid,pw:S.pw,kb:S.kb,codes:o.codes,bk:o.bk,back:o.back||function(){open({keep:true});}});
 });
}
/* 처음 누를 때 화면 파일을 받고 엽니다. b: 받는 동안 누르지 못하게 할 버튼(관리자 화면에서 눌렀을 때만 있음) */
function loadScreen(key,src,b,name,go){
 var s, g=gen; if(window[key]){go();return;}
 if(b) b.disabled=true;
 s=document.createElement('script'); s.src=src;
 s.onload=function(){if(b) b.disabled=false; if(A&&S&&g===gen&&(!b||b.isConnected)) go();};
 s.onerror=function(){s.remove(); if(b) b.disabled=false; if(name) lsay(name+' 화면을 불러오지 못했습니다. 인터넷 연결을 확인한 뒤 다시 누르십시오.',true);};
 document.head.appendChild(s);
}
/* 수강 신청(anmeldung.js): 학원 홈페이지로 들어온 신청서와 Microsoft Forms에서 옮겨 온 신청서를 보고 관리하고 통계를 봅니다. 자료는 수강 신청 서버(soda-anmeldung)에 있습니다.
   아직 처리하지 않은 새 신청 수를 버튼에 보입니다. anmeldung.js를 고치면 ANV를 올립니다 */
var ANV='9';
function openAnmeldung(o){
 if(!A||!S) return;
 if(working){lsay('저장이 끝난 뒤 다시 누르십시오.');return;}
 loadScreen('HAAnmeldung','anmeldung.js?v='+ANV,$('#anmb'),'수강 신청',function(){
  window.HAAnmeldung.open({sid:S.sid,pw:S.pw,kb:S.kb,here:!!(o&&o.here),
   students:function(){return A?A.students.map(function(s){return {name:s.name,level:s.level,hold:!!s.hold};}):[];},
   back:function(){open({keep:true});},
   plan:function(codes){openStundenplan({codes:codes,bk:'수강 신청으로',back:function(){openAnmeldung({here:true});}});},
   add:function(name,level){ /* 「학생 추가」에 이름과 레벨을 채워 둡니다. 추가는 선생님이 누릅니다 */
    openItem('m-add'); $('#an').value=name; if(LEVELS.indexOf(level)>=0) $('#al').value=level; $('#aew').hidden=!isZ($('#al').value);
    say(name+' 학생의 이름과 레벨을 채웠습니다. 확인한 뒤 「추가」를 누르십시오.');
   }});
 });
}
function anmCount(){
 var g=gen; if(!A||!S||!$('#anmb')) return;
 loadScreen('HAAnmeldung','anmeldung.js?v='+ANV,null,'',function(){
  window.HAAnmeldung.count({sid:S.sid,pw:S.pw,kb:S.kb}).then(function(n){var b=$('#anmn'); if(g!==gen||!b) return; b.hidden=!n; b.textContent=n||''; b.setAttribute('aria-label','새 신청 '+n+'건');});
 });
}
function probeLinks(){
 (H().learn||[]).forEach(function(x){
  if(!x.probe||probed[x.k]!=null) return;
  fetch(x.probe,{method:'HEAD',cache:'no-store'}).then(function(r){
   probed[x.k]=r.ok; var li=$('#al-'+x.k); if(r.ok&&li) li.innerHTML=linkItem(x);
   var lt=$('#alt-'+x.k); if(r.ok&&lt&&CH[x.k]) lt.innerHTML=teacherItem(x);
  }).catch(function(){});
 });
}

/* 공지사항 관리: 머리글의 「공지사항」 버튼으로 엽니다(index.html의 공지 창을 넓게 씀). 공지는 저장소의 notices.json에 GitHub API로 커밋합니다(토큰 필요).
   학생 화면은 index.html의 공지사항(NT)이 이 파일을 읽어 보여 줍니다. notices.json은 공개 파일이라 학생 이름이나 연락처는 쓰지 않습니다.
   올리기 · 고치기 · 지우기는 저장소의 최신 notices.json을 다시 읽은 뒤 그 위에 바꿉니다. 커밋 메시지는 "공지 등록" · "공지 수정" · "공지 삭제"입니다. */
var NPATH='notices.json', NA={list:[],state:'idle',edit:null,msg:'',err:false,busy:false,seen:{}};
function NT(){return H().notice;}
function nsay(m,err){NA.msg=m||''; NA.err=!!err; var e=$('#namsg'); if(e){e.className='msg'+(err?' err':''); e.textContent=NA.msg;}}
function nBusy(b){
 NA.busy=b;
 document.querySelectorAll('#nt-bd button,#nt-bd input,#nt-bd textarea').forEach(function(x){if(!x.hasAttribute('data-ntx')) x.disabled=b;});
}
function noticeId(){return 'n'+Date.now().toString(36)+hex10().slice(0,4);}
async function readNotices(){
 if(token){ /* 토큰이 있으면 저장소에서 바로 읽습니다. GitHub Pages 사본은 몇 분 늦을 수 있습니다 */
  try{var f=await gh('contents/'+NPATH+'?ref='+GH.branch); return JSON.parse(new TextDecoder().decode(b64dec(f.content||'')));}
  catch(e){if(e&&e.status===404) return {notices:[]}; if(!(e&&(e.status===401||e.status===403))) throw e;}
 }
 var r=await fetch(NPATH+'?t='+Date.now(),{cache:'no-store'});
 if(r.status===404) return {notices:[]};
 if(!r.ok){var x=new Error('http'+r.status); x.status=r.status; throw x;}
 return await r.json();
}
async function writeNotices(list,msg){
 var out={v:1,notices:NT().norm({notices:list}).map(function(n){
  var o={id:n.id,date:n.date,title:n.title,body:n.body}; if(n.upd) o.upd=n.upd; if(n.to.length) o.to=n.to.slice(); if(n.pin) o.pin=true; return o;
 })};
 await ghCommit([{path:NPATH,bytes:new TextEncoder().encode(JSON.stringify(out,null,1)+'\n')}],msg,function(){nsay('저장소에 올리고 있습니다.');});
 NA.list=NT().set(out); NA.state='ok';
}
async function openNotices(){
 if(!A||!NT()) return;
 NA.edit=null; NA.msg=''; NA.err=false; NA.seen={};
 NT().show({title:'공지사항 관리',wide:true,mode:'admin',render:renderNotices});
 await loadNotices();
}
async function loadNotices(){
 NA.state='load'; renderNotices();
 try{NA.list=NT().set(await readNotices()); NA.state='ok';}
 catch(e){NA.state='err'; nsay(msgOf(e),true);}
 renderNotices();
}
function nfind(id){return NA.list.filter(function(x){return x.id===id;})[0]||null;}
function formGet(){
 var f=$('#naf'); if(!f) return null;
 return {edit:f.getAttribute('data-edit'),t:$('#nat').value,b:$('#nab').value,p:$('#nap').checked,
  to:Array.prototype.filter.call(document.querySelectorAll('#nato input'),function(x){return x.checked&&x.value;}).map(function(x){return x.value;})};
}
function formHtml(n,fs){
 var t=fs?fs.t:(n?n.title:''), b=fs?fs.b:(n?n.body:''), to=fs?fs.to:(n?n.to:[]), p=fs?fs.p:!!(n&&n.pin);
 return '<div class="nt-form" id="naf" data-edit="'+esc(NA.edit)+'"><h3>'+(n?'공지 고치기':'새 공지')+'</h3>'
  +'<label class="fl" for="nat">제목</label><input id="nat" type="text" maxlength="120" autocomplete="off" value="'+esc(t)+'">'
  +'<label class="fl" for="nab">내용</label><textarea id="nab" maxlength="5000" placeholder="줄바꿈은 그대로 보이고, https로 시작하는 주소는 링크가 됩니다.">'+esc(b)+'</textarea>'
  +'<span class="fl" id="natl">대상</span><div class="nt-to" id="nato" role="group" aria-labelledby="natl"><label class="chk"><input type="checkbox" value=""'+(to.length?'':' checked')+'> 모든 학생</label>'
  +LEVELS.map(function(l){return '<label class="chk"><input type="checkbox" value="'+esc(l)+'"'+(to.indexOf(l)>=0?' checked':'')+'> '+esc(l)+'</label>';}).join('')+'</div>'
  +'<label class="chk pin"><input type="checkbox" id="nap"'+(p?' checked':'')+'><span>중요 공지로 맨 위에 고정<small>30일이 지나도 아직 열어 보지 않은 학생에게는 새 공지로 셉니다(나중에 들어온 학생 포함).</small></span></label>'
  +'<div class="nt-fb"><button type="button" class="btn main" data-na="save">'+(n?'고친 내용 올리기':'공지 올리기')+'</button><button type="button" class="btn" data-na="cancel">취소</button></div></div>';
}
function renderNotices(){
 var bd=$('#nt-bd'); if(!bd||!A||!NT()||NT().mode()!=='admin') return;
 var fs=formGet(), mark=[]; if(fs&&fs.edit!==String(NA.edit)) fs=null; /* 다시 그릴 때 쓰던 글을 지우지 않습니다 */
 var h='<p class="note nt-an">학생은 로그인한 뒤 머리글의 「공지사항」에서 봅니다. 새 공지는 버튼 옆에 숫자로 표시됩니다. 대상을 고르지 않으면 모든 학생에게 보이고, 올린 뒤 학생 화면에 나타나기까지 1~2분 걸립니다.<br><b>공지는 저장소에 공개 파일(notices.json)로 올라갑니다.</b> 학생 이름, 연락처, 계좌번호 같은 정보는 쓰지 마십시오.</p>';
 if(NA.edit) h+=formHtml(NA.edit==='new'?null:nfind(NA.edit),fs);
 else h+='<button type="button" class="btn main nt-new" data-na="new">새 공지 쓰기</button>';
 h+='<div class="msg'+(NA.err?' err':'')+'" id="namsg" role="status">'+esc(NA.msg)+'</div>';
 if(NA.state==='load'||NA.state==='idle') h+='<div class="nt-empty" role="status">공지를 불러오고 있습니다.</div>';
 else if(NA.state==='err') h+='<div class="nt-empty">공지를 불러오지 못했습니다.<br><button type="button" class="btn" data-na="reload">다시 불러오기</button></div>';
 else if(!NA.list.length) h+='<div class="nt-empty">올린 공지가 없습니다. 「새 공지 쓰기」로 첫 공지를 올리십시오.</div>';
 else{
  h+='<h3 class="nt-lh">올린 공지 '+NA.list.length+'개</h3>';
  NA.list.forEach(function(n){
   /* 이 기기에서 아직 열어 보지 않은 공지는 「새 공지」로 보이고, 창을 연 동안에는 그 표시를 그대로 둡니다 */
   var nw=!!NA.seen[n.id]||(!!NT().fresh&&NT().fresh(n));
   if(nw&&!NA.seen[n.id]){NA.seen[n.id]=1; mark.push(n.id);}
   h+=NT().item(n,{open:true,isNew:nw,tools:'<div class="nt-tools"><button type="button" class="btn sm" data-na="edit" data-id="'+esc(n.id)+'">고치기</button><button type="button" class="btn sm dng" data-na="del" data-id="'+esc(n.id)+'">지우기</button></div>'});
  });
 }
 bd.innerHTML=h; bd.onclick=onNotice; bd.onchange=onNoticeTo;
 if(mark.length&&NT().mark) NT().mark(mark); /* 읽음으로 남기고 머리글 숫자를 고칩니다 */
 if(NA.busy) nBusy(true);
}
function onNotice(e){
 var b=e.target.closest('[data-na]'); if(!b||NA.busy) return;
 var a=b.getAttribute('data-na'), id=b.getAttribute('data-id');
 if(a==='new'||a==='edit'){
  NA.edit=a==='new'?'new':id; nsay(''); renderNotices();
  var bd=$('#nt-bd'); if(bd) bd.scrollTop=0; var t=$('#nat'); if(t) t.focus();
 }
 else if(a==='cancel'){NA.edit=null; nsay(''); renderNotices();}
 else if(a==='save') saveNotice();
 else if(a==='del') deleteNotice(id);
 else if(a==='reload') loadNotices();
}
/* 대상: 「모든 학생」과 레벨은 함께 고를 수 없습니다. 아무것도 고르지 않으면 「모든 학생」입니다 */
function onNoticeTo(e){
 var c=e.target; if(!c.closest||!c.closest('#nato')) return;
 var all=$('#nato input[value=""]'), lv=Array.prototype.slice.call(document.querySelectorAll('#nato input:not([value=""])'));
 if(c===all){if(all.checked) lv.forEach(function(x){x.checked=false;}); else if(!lv.some(function(x){return x.checked;})) all.checked=true;}
 else all.checked=!lv.some(function(x){return x.checked;});
}
function noTokenMsg(what){return '공지를 '+what+' GitHub 토큰이 필요합니다. 이 창을 닫고 관리자 화면 아래 「학생 관리 → GitHub 토큰」에 입력하십시오.';}
async function saveNotice(){
 if(working||NA.busy) return;
 var fs=formGet(); if(!fs) return;
 var title=fs.t.replace(/\s+/g,' ').trim(), body=fs.b.replace(/\r\n?/g,'\n').replace(/[ \t]+$/gm,'').trim(), eid=NA.edit==='new'?null:NA.edit;
 if(!title){nsay('제목을 입력하십시오.',true); $('#nat').focus(); return;}
 if(!body){nsay('내용을 입력하십시오.',true); $('#nab').focus(); return;}
 if(!token){nsay(noTokenMsg('올리려면'),true); return;}
 busy(true); nBusy(true);
 try{
  nsay('저장소의 공지를 확인하고 있습니다.');
  var list=NT().norm(await readNotices()), today=ymd(new Date()), n, nid=null;
  if(eid){
   n=list.filter(function(x){return x.id===eid;})[0];
   if(!n) throw new Error('이 공지는 저장소에서 이미 지워졌습니다. 창을 닫았다가 다시 여십시오.');
   if(n.title===title&&n.body===body&&n.pin===fs.p&&n.to.join('|')===fs.to.join('|')){NA.edit=null; NA.list=NT().set({notices:list}); NA.state='ok'; nsay('바뀐 내용이 없습니다.'); return;}
   n.title=title; n.body=body; n.to=fs.to; n.pin=fs.p; if(n.date!==today) n.upd=today;
  }else{nid=noticeId(); list.push({id:nid,date:today,title:title,body:body,to:fs.to,pin:fs.p});}
  await writeNotices(list,eid?'공지 수정':'공지 등록');
  if(nid&&NT().mark) NT().mark([nid]); /* 관리자가 올린 공지는 관리자에게 새 공지로 세지 않습니다 */
  NA.edit=null;
  nsay(eid?'공지를 고쳤습니다. 학생 화면에는 1~2분 뒤에 반영됩니다.':'공지를 올렸습니다. 학생 화면에는 1~2분 뒤에 나타납니다.');
 }catch(e){nsay(msgOf(e),true);}
 finally{busy(false); nBusy(false); renderNotices();}
}
async function deleteNotice(id){
 if(working||NA.busy) return;
 var n=nfind(id); if(!n) return;
 if(!token){nsay(noTokenMsg('지우려면'),true); return;}
 if(!window.confirm('「'+n.title+'」 공지를 지웁니다.\n학생 화면에서도 사라지고 되돌릴 수 없습니다. 계속하시겠습니까?')) return;
 busy(true); nBusy(true);
 try{
  nsay('저장소의 공지를 확인하고 있습니다.');
  var list=NT().norm(await readNotices()), left=list.filter(function(x){return x.id!==id;});
  if(left.length===list.length){NA.list=NT().set({notices:list}); NA.state='ok'; nsay('이 공지는 이미 지워져 있습니다.'); return;}
  await writeNotices(left,'공지 삭제');
  if(NA.edit===id) NA.edit=null;
  nsay('공지를 지웠습니다. 학생 화면에서는 1~2분 뒤에 사라집니다.');
 }catch(e){nsay(msgOf(e),true);}
 finally{busy(false); nBusy(false); renderNotices();}
}

var hvT=0, openF='', holdOpen=false; /* openF: 「관리」를 열어 둔 학생. holdOpen: 표 맨 아래 「휴강 중」 묶음을 펼쳤는지(로그인하면 늘 접힌 채로 시작) */
var DN='<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 6.2l4 4 4-4"/></svg>';
function open(o){
 var keep=!!(o&&o.keep&&A&&S); /* 학생 화면에서 돌아올 때는 불러온 현황을 그대로 씁니다 */
 if(!keep){
  var sess=H().session(); if(!sess||!sess.data) return;
  forget();
  S={sid:sess.sid,pw:sess.pw,kb:sess.kb,raw:sess.raw}; A=sess.data; A.students=A.students||[]; A.decoys=A.decoys||[];
  st={}; shown={}; pending={}; flt='all'; thr=7; lastErr=''; tokenChecked=false; openF=''; holdOpen=false;
  try{token=localStorage.getItem(TKEY)||'';}catch(e){token='';}
  if(A.token) token=A.token; /* 관리자 파일에 암호화되어 들어 있는 토큰 */
 }
 injectStyle();
 var app=H().app; app.className='wrap wide ad'; $('#top').hidden=false;
 var sb=H().stuBtn?H().stuBtn():'';
 var h='<div class="vhead adm"><div class="row"><div class="who">관리자<small>'+esc(A.name||'')+'</small></div><div class="hb'+(sb?' s':'')+'"><button type="button" class="btn go" id="anmb" title="홈페이지로 들어온 수강 신청과 재등록 신청을 보고 관리합니다">수강 신청<b id="anmn" hidden></b></button><button type="button" class="btn go" id="stpb" title="학생이 보낸 SP 코드를 모아 가능한 시간과 반 편성 후보를 봅니다">시간표 집계</button>'+(window.HANeu?window.HANeu.adm():'')+(NT()&&NT().btn?NT().btn():'<button type="button" class="btn ntc" data-ntc aria-haspopup="dialog">공지사항</button>')+sb+'<button class="btn" id="out">로그아웃</button></div></div>'+linksHtml()+'</div>';
 h+='<section class="card reg"><div class="rgh"><h2>학생 현황</h2><p class="ald" id="ald" role="status"></p><label class="thr">VOKA 기준 <input id="athr" type="number" min="1" max="90" value="'+thr+'" title="마지막 VOKA 제출 뒤 이 일수가 지나면 빨간색으로 표시합니다"> 일</label>'
  +'<div class="rgb"><button type="button" class="btn sm" id="aaddgo">학생 추가</button><button type="button" class="btn sm" id="arf">새로 불러오기</button></div></div>'
  +'<div class="flt" id="aflt" role="tablist" aria-label="보기"></div><div id="atb"></div><p class="note" id="anote"></p>'
  +'<details class="fold hlp"><summary>표 보는 법'+DN+'</summary><ul>'
  +'<li>상태는 마지막 VOKA 제출일로 정합니다. 기준 일수가 지나면 빨간색이 됩니다. 휴강에서 돌아온 학생은 복귀일부터 셉니다.</li>'
  +weekHelp()
  +'<li>날짜는 마지막 제출일이고 옆의 수는 지금까지의 개수입니다. 시험 준비와 TRAINING은 등록일입니다.</li>'
  +'<li>「휴강중」을 누르면 표 맨 아래 「휴강 중」으로 옮기고 VOKA 경과 알림에서 뺍니다. 「휴강 중」은 접혀 있고 누르면 펼쳐집니다. 「휴강중」을 한 번 더 누르면 해제합니다.</li>'
  +'<li>레벨·반 변경, 시험 종류, 비밀번호, 개인 수업 자료 올리기, 학생 삭제는 줄 끝의 「관리」를 누르면 열립니다.</li>'
  +'<li>마지막 로그인은 학생이 학습 포탈에 로그인하거나, 저장된 로그인으로 포탈을 열거나, 열어 둔 포탈 화면으로 돌아온 시각입니다(같은 기기에서는 30분에 한 번 기록). SODA A2·B1·B2처럼 포탈 로그인 없이도 열리는 앱을 바로 연 것은 들어가지 않습니다.</li>'
  +'<li>마지막 말하기는 문법 과제, SODA A2·B1·B2 챕터, 모의고사의 말하기 연습을 모두 포함합니다.</li></ul></details></section>';
 function item(id,title,body,side){return '<details class="fold acd" id="'+id+'"><summary>'+title+(side||'')+DN+'</summary><div>'+body+'</div></details>';}
 h+='<section class="card mgt" id="aman"><h2>학생 관리</h2><div id="aout"></div>'
  +item('m-add','학생 추가','<p class="note">새 학생 파일을 만들고 명단에 넣습니다. 비밀번호는 비워 두면 20자리로 자동 생성합니다.</p>'
   +'<div class="aform"><div><label for="an">이름</label><input id="an" type="text" autocomplete="off"></div><div><label for="ai">아이디</label><input id="ai" type="text" autocomplete="off" placeholder="비우면 이름"></div>'
   +'<div><label for="al">레벨·반</label><select id="al">'+LEVELS.map(function(l){return '<option>'+l+'</option>';}).join('')+'</select></div>'
   +'<div id="aew" hidden><label for="ae">시험 종류</label><select id="ae"><option value="">선택 안 함</option>'+EXAMS.map(function(x){return '<option>'+x+'</option>';}).join('')+'</select></div>'
   +'<div><label for="ap">비밀번호</label><input id="ap" type="text" autocomplete="off" placeholder="비우면 자동 생성"></div>'
   +'<div><button type="button" class="btn main" id="aadd">추가</button></div></div>')
  +item('m-link','기존 학생 연결','<p class="note">이미 저장소에 있는 학생을 명단에 넣습니다. 아이디와 비밀번호가 맞아야 합니다.</p>'
   +'<div class="aform"><div><label for="li">아이디</label><input id="li" type="text" autocomplete="off"></div><div><label for="lp">비밀번호</label><input id="lp" type="password" autocomplete="off"></div><div><button type="button" class="btn main" id="alk">연결</button></div></div>')
  +item('m-reset','비밀번호 분실 시 새로 만들기','<p class="note">저장소에 파일은 있는데 비밀번호를 모르는 학생의 파일을 새 비밀번호로 다시 만듭니다. <b>그 학생의 기존 기록(시험 기록, 리포트, VOKA, GRAMMATIK)은 모두 사라지고 빈 파일이 됩니다.</b> 이전 파일은 비밀번호 없이는 열 수 없기 때문입니다. 아이디는 학생이 로그인할 때 쓰던 것과 같아야 합니다. 비밀번호는 비워 두면 20자리로 자동 생성합니다.</p>'
   +'<div class="aform"><div><label for="rn">이름</label><input id="rn" type="text" autocomplete="off"></div><div><label for="ri">아이디</label><input id="ri" type="text" autocomplete="off" placeholder="비우면 이름"></div>'
   +'<div><label for="rl">레벨·반</label><select id="rl">'+LEVELS.map(function(l){return '<option>'+l+'</option>';}).join('')+'</select></div>'
   +'<div><label for="rp">새 비밀번호</label><input id="rp" type="text" autocomplete="off" placeholder="비우면 자동 생성"></div>'
   +'<div><button type="button" class="btn dng" id="arst">새로 만들기</button></div></div>')
  +item('m-pw','챕터 비밀번호 등록','<p class="note">SODA A2 · B1 · B2 · C1의 챕터 비밀번호 파일(HTML)을 고르면 관리자 파일에 암호화해 저장하고, 수업 바로가기로 열 때 자동으로 입력합니다.</p>'
   +'<div class="aform"><div><button type="button" class="btn main" id="alpwb">파일 고르기</button><input type="file" id="alpwf" accept=".html,.htm,.txt" multiple hidden></div></div>','<small id="alpwn">'+esc(chSummary())+'</small>')
  +item('m-tok','GitHub 토큰','<p class="note">학생 추가·삭제와 비밀번호 저장에 필요합니다. GitHub의 Settings → Developer settings → Fine-grained tokens에서 SODA-LERNPORTAL 저장소 하나만 고르고 Contents 권한을 Read and write로 만든 토큰을 붙여 넣으십시오. 토큰은 저장소에 올라가지 않습니다.</p>'
   +'<div class="aform" style="grid-template-columns:1fr auto"><div><label for="atk">토큰</label><input id="atk" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="github_pat_..."></div><div style="display:flex;gap:6px"><button type="button" class="btn main" id="atks">사용</button><button type="button" class="btn" id="atkc">지우기</button></div></div>'
   +'<label class="chk" style="display:flex;align-items:center;gap:6px;margin:10px 0 4px;font-size:13.5px;color:var(--mute)"><input type="checkbox" id="atkr"> 이 브라우저에 기억합니다 (다음 로그인부터 다시 입력하지 않습니다. 여러 사람이 쓰는 컴퓨터에서는 끄십시오)</label><p class="note" id="atkn"></p>','<small id="atkst"></small>')
  +'</section>';
 var ss=H().session();
 h+=(ss&&ss.autoErr?'<p class="spst warn">자동 로그인: 이 브라우저가 로그인 정보를 저장하지 못해 켜지지 않았습니다. 사생활 보호 모드이면 끄고 다시 로그인해 주십시오.</p>':'')
  +'<p class="foot">'+(H().admAuto&&H().admAuto()?'이 브라우저에서 관리자 자동 로그인이 켜져 있습니다. 로그아웃을 누르거나 30일 동안 열지 않으면 꺼집니다. 이 기기를 쓰는 사람은 누구나 관리자 화면을 열 수 있으므로 화면 잠금을 해 두십시오.':'관리자 화면입니다. 다 본 뒤에는 로그아웃을 누르십시오.')+'</p><div class="toast" id="atmsg" role="status" title="누르면 닫습니다"></div>';
 app.innerHTML=h;
 $('.adm .who').insertAdjacentHTML('afterend','<button type="button" class="alast" id="alast" aria-haspopup="dialog"></button>'); $('#alast').addEventListener('click',openLog); renderLast();
 $('#out').addEventListener('click',H().leave);
 $('#stpb').addEventListener('click',function(){openStundenplan();});
 $('#anmb').addEventListener('click',function(){openAnmeldung();});
 $('#arf').addEventListener('click',function(){if(!working)loadAll();});
 $('#aaddgo').addEventListener('click',function(){openItem('m-add');});
 $('#atmsg').addEventListener('click',function(){if(!working) say('');});
 $('#athr').addEventListener('input',function(){var v=parseInt(this.value,10);if(v>=1&&v<=90){thr=v;renderTable();}});
 $('#aflt').addEventListener('click',function(e){var t=e.target.closest('[data-k]');if(!t)return;flt=t.dataset.k;renderTable();});
 $('#atb').addEventListener('click',onTable);
 $('#atb').addEventListener('pointerover',function(e){
  if(e.pointerType==='touch') return;
  var a=e.target.closest('a.nm'), f=a&&a.closest('tr').dataset.f; clearTimeout(hvT);
  if(f) hvT=setTimeout(function(){var s=A&&A.students.filter(function(x){return x.fid===f;})[0]; if(s) warm(s);},90);
 });
 $('#atb').addEventListener('change',function(e){
  var sel=e.target.closest('select.lvs'); if(!sel) return;
  var tr=sel.closest('tr'), fid=tr&&tr.dataset.f, s=A.students.filter(function(x){return x.fid===fid;})[0];
  if(/\bexs\b/.test(sel.className)){
   if(!s||working||(sel.value&&EXAMS.indexOf(sel.value)<0)){renderTable();return;}
   changeExam(s,sel.value); return;
  }
  if(!s||working||LEVELS.indexOf(sel.value)<0){renderTable();return;}
  changeLevel(s,sel.value);
 });
 $('#atks').addEventListener('click',useToken);
 $('#atkc').addEventListener('click',clearToken);
 $('#aadd').addEventListener('click',addStudent);
 $('#al').addEventListener('change',function(){$('#aew').hidden=!isZ(this.value);if(!isZ(this.value))$('#ae').value='';});
 $('#alk').addEventListener('click',function(){linkStudent($('#li').value.trim(),$('#lp').value);});
 $('#arst').addEventListener('click',resetStudent);
 $('#aout').addEventListener('click',function(e){
  var b=e.target.closest('[data-a="copy"]'); if(!b) return;
  try{navigator.clipboard.writeText(b.dataset.t);b.textContent='복사했습니다';}catch(x){b.textContent='복사하지 못했습니다';}
 });
 tokenNote(); probeLinks();
 if($('#alnav')){$('#alnav').addEventListener('click',onLinks); $('#alnav').addEventListener('click',onTeacherLinks);}
 $('#alpwb').addEventListener('click',function(){if(!working)$('#alpwf').click();});
 $('#alpwf').addEventListener('change',function(){var f=this.files;savePwFiles(Array.prototype.slice.call(f||[])).then(function(){$('#alpwf').value='';});});
 window.scrollTo(0,0);
 if(keep) renderTable(); else loadAll();
 setTimeout(anmCount,keep?0:1200);
}
/* 앞 로그인에서 메모리에 둔 것(파일, 키, 계산해 둔 현황)을 비웁니다 */
function forget(){CC=null; AF=null; keys={}; recent=[]; tokBad=null; dirNo++; dirCache={t:0,l:null}; dirP=null; PR={state:'load',seen:{},sp:{},at:0}; WK={state:'load',why:'',at:0,d:null}; WC={}; wkN++; LD={k:'',n:0,of:0,had:false,at:0};}
function close(){
 if(window.HAStundenplan) window.HAStundenplan.close();
 if(window.HAAnmeldung) window.HAAnmeldung.close();
 gen++; A=null; S=null; st={}; shown={}; pending={}; token=''; working=false; forget();
 NA={list:[],state:'idle',edit:null,msg:'',err:false,busy:false};
 var a=H()&&H().app; if(a) a.className='wrap';
}

function tokenNote(){
 var n=$('#atkn'); if(!n) return;
 n.textContent=(A&&A.token&&token===A.token)?'관리자 파일에 저장된 토큰을 쓰고 있습니다. 따로 입력하지 않아도 학생 추가·삭제·레벨 변경을 쓸 수 있습니다.':token?'토큰이 설정되어 있습니다. 학생 추가·삭제를 쓸 수 있고, 현황은 저장소에서 바로 읽습니다.':'토큰이 없습니다. 현황은 보이지만 학생 추가·삭제는 쓸 수 없습니다.';
 var k=$('#atk'); if(k&&token) k.placeholder='설정됨';
 var z=$('#atkst'); if(z) z.textContent=token?'설정됨':'없음 · 학생 추가와 저장에 필요합니다';
 var r=$('#atkr'); if(r){var sv=false;try{sv=!!localStorage.getItem(TKEY);}catch(e){} r.checked=token?sv:true;}
}
function useToken(){
 var v=$('#atk').value.trim();
 if(!v){say('토큰을 입력하십시오.',true);return;}
 token=v; tokBad=null; tokenChecked=false; $('#atk').value='';
 try{if($('#atkr').checked)localStorage.setItem(TKEY,token);else localStorage.removeItem(TKEY);}catch(e){}
 tokenNote();
 if(Object.keys(pending).length){flushPending().then(function(){if(A)loadAll();});}
 else{say('토큰을 설정했습니다. 현황을 다시 불러옵니다.'); loadAll();}
}
function clearToken(){
 if(A&&A.token){say('이 토큰은 관리자 파일에 저장되어 있어 여기서 지울 수 없습니다.',true);return;}
 token=''; tokBad=null; try{localStorage.removeItem(TKEY);}catch(e){}
 var k=$('#atk'); if(k){k.value='';k.placeholder='github_pat_...';}
 tokenNote(); say('토큰을 지웠습니다.');
}

function counts(){
 var c={all:A.students.length,late:0,norec:0,warn:0,ok:0,hold:0};
 A.students.forEach(function(s){var q=cls(s);if(q.k==='late')c.late++;if(q.k==='norec'||q.norec)c.norec++;if(q.k==='warn')c.warn++;if(q.k==='ok')c.ok++;if(q.k==='hold')c.hold++;});
 return c;
}
/* 마지막 로그인 · 마지막 말하기: 말하기 서버(/portal/status)에서 받습니다. 관리자 파일의 키로 관리자임을 확인합니다.
   로그인은 학습 포탈에 로그인하거나, 저장된 로그인으로 포탈을 열거나, 열어 둔 포탈 화면으로 돌아온 시각(같은 기기에서 30분에 한 번 기록, index.html의 portalSeen)입니다.
   말하기는 말하기 연습(SODA Sprechen)을 시작한 시각입니다. 말하기 계정은 학생 파일의 말하기 계정, 없으면 포탈 아이디와 같은 계정입니다. */
function presOf(j,at){ /* 서버 응답(또는 저장본)을 PR로. 말하기 계정에 적힌 이름으로도 찾을 수 있게 byName을 만듭니다 */
 var byName={}; Object.keys(j.sp||{}).forEach(function(k){var nm=spKey(j.sp[k].name); if(nm&&!byName[nm]) byName[nm]=j.sp[k];});
 return {state:'ok',seen:j.seen||{},sp:j.sp||{},byName:byName,at:at,adm:j.adm||null};
}
async function loadPresence(){
 var me=S, p;
 if(!me||!me.kb){PR={state:'off',seen:{},sp:{},at:0};return;}
 if(PR.state!=='ok') PR.state='load'; /* 이미 보이는 값은 새 값이 올 때까지 그대로 둡니다 */
 try{
  var r=await fetch(H().spApi+'/portal/status',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(Object.assign({sid:me.sid,k:H().b64e(me.kb)},await devInfo()))});
  if(!r.ok){var ej=await r.json().catch(function(){return null;}); p={state:(r.status===404&&ej&&ej.error==='not_found')?'old':'err',why:r.status+(ej&&ej.message?' · '+ej.message:''),seen:{},sp:{},at:0};}
  else p=presOf(await r.json(),Date.now());
 }catch(e){p={state:'err',why:'연결 실패'+(e&&e.message?' · '+e.message:''),seen:{},sp:{},at:0};}
 if(S!==me) return;
 PR=p; saveLocal(me); renderTable(); renderLast();
}
/* ===== 최근 7일 학습 =====
   학생이 로그인하면 첫 화면에서 보는 「최근 7일 학습」 게이지를 학생 목록에 작게 보여 줍니다. 계산(wgScan · wgCalc)은 index.html의 것을 함께 쓰므로 두 화면의 값이 같습니다.
   - 저장 서버(soda-sync의 /woche)에서 학생들의 기록 가운데 공부한 때가 든 것만 받습니다. 관리자 파일의 키로 관리자임을 확인합니다.
   - 받은 기록은 공부한 때만 뽑아 CC.w에 두고, 다음에는 그 뒤에 바뀐 것만 받습니다. wgScan을 고치면 weekVer()가 저절로 바뀌어 처음부터 다시 받습니다.
   - WK: {state, why, at 받은 때, d:{파일 id:{r [kv 번호, VOKALAB 번호], q {기록 이름: wgScan의 값}, z 시간대, o 9일보다 앞의 기록이 있으면 1, a 앞의 기록까지 모두 읽어 봤으면 1}}} */
var WK={state:'load',why:'',at:0,d:null}, WC={}, wkN=0;
function weekVer(){var W=H().week; return W?'1.'+fnv(String(W.scan)+String(window.HAAchRec&&window.HAAchRec._digest)):'';} /* 사이트를 고친 직후에는 index.html만 예전 것일 수 있어 W가 없으면 이 칸을 비워 둡니다 */
function weekCalc(w){return H().week.calc(Date.now(),Object.keys(w.q).map(function(k){return w.q[k];}),undefined,w.o,w.z||'Asia/Seoul');}
/* 이 학생의 셈(wgCalc의 값). 아직 모르면 null. 표를 자주 다시 그리므로 1분 동안은 셈한 것을 씁니다 */
function weekOf(s){
 var w=WK.d&&WK.d[s.fid], c=WC[s.fid], t=Math.floor(Date.now()/60000); if(!w) return null;
 if(!c||c.w!==w||c.t!==t) c=WC[s.fid]={w:w,t:t,g:weekCalc(w)};
 return c.g;
}
/* von(9일 전)보다 앞의 때는 그런 때가 있었다는 것(o)만 남기고 지웁니다. VOKALAB은 하루 5분부터 셉니다(wgCalc와 같음) */
function weekTrim(w,von){
 var c0=von/300000, d0=Math.floor(von/86400000), m={};
 function keep(l){return l.filter(function(c){if(c>=c0) return true; w.o=1; return false;});}
 Object.keys(w.q).forEach(function(k){
  var q=w.q[k]; q.a=keep(q.a); q.l=q.l.map(keep);
  Object.keys(q.m).forEach(function(d){if(+d<d0){m[d]=(m[d]||0)+q.m[d]; delete q.m[d];}});
  if(!q.a.length&&!q.l.some(function(l){return l.length;})&&!Object.keys(q.m).length) delete w.q[k];
 });
 if(Object.keys(m).some(function(d){return m[d]>=300000;})) w.o=1;
}
/* at의 학생마다 적힌 번호 뒤에 바뀐 기록을 끝까지 받아 하나씩 take에 넘깁니다 */
async function weekPull(me,von,at,tok,take){
 var ks=[me.kb].concat(AF&&AF.key!==me.kb?[AF.key]:[]), i=0, n=0, out=null, cur=null, j, b;
 while(n++<500){
  b=tok?{tok:tok,von:von,at:at}:{sid:me.sid,k:b64(ks[i]),von:von,at:at}; if(cur) b.cur=cur;
  try{j=await syncPost('/woche',b);}
  catch(e){if(tok||e.status!==401||++i>=ks.length) throw e; continue;} /* 로그인 뒤 관리자 파일이 새로 저장됐으면 새 파일의 키로 */
  if(!out) out={rev:j.rev,alt:j.alt,tok:j.tok};
  tok=j.tok; j.rows.forEach(take);
  if(!j.more) break; cur=j.cur;
 }
 return out;
}
async function loadWeek(){
 var me=S, my=++wkN, von=Date.now()-9*86400000, d={}, at={}, more={}, j, back;
 if(!me||!me.kb||!H().week||!A||!A.students.length){WK.state='off'; return;}
 if(WK.state!=='ok') WK.state='load';
 A.students.forEach(function(s){
  var o=WK.d&&WK.d[s.fid]; d[s.fid]=o?Object.assign({},o,{q:Object.assign({},o.q)}):{r:[0,0],q:{},z:'',o:0,a:0}; at[s.fid]=d[s.fid].r;
 });
 function take(x){ /* x: [학생 파일 id, 0 | 1, 기록 이름, 값(지웠으면 null), 번호] */
  var w=d[x[0]], q=w&&x[3]!==null?H().week.scan(x[2],x[3]):null; if(!w) return;
  if(x[2]==='soda-zone') w.z=x[3]||''; else if(q) w.q[x[2]]=q; else delete w.q[x[2]];
 }
 try{
  j=await weekPull(me,von,at,'',take); if(my!==wkN||S!==me) return;
  back=Object.keys(at).some(function(f){return j.rev[f][0]<at[f][0]||j.rev[f][1]<at[f][1];});
  if(back){WK.d=null; return loadWeek();} /* 서버의 번호가 받아 둔 번호보다 작음(데이터베이스를 새로 만든 경우): 처음부터 다시 받습니다 */
  Object.keys(d).forEach(function(f){
   var w=d[f]; w.r=j.rev[f]; weekTrim(w,von);
   if(!w.o&&!w.a&&j.alt.indexOf(f)>=0&&weekCalc(w).sum) more[f]=[0,0]; /* 9일 전보다 앞서 고친 기록이 있는데 공부한 때가 들었는지 모름: 처음 쓰는 학생이면 목표를 줄여야 하므로 그 기록까지 읽어 봅니다 */
  });
  if(Object.keys(more).length){
   await weekPull(me,0,more,j.tok,take); if(my!==wkN||S!==me) return;
   Object.keys(more).forEach(function(f){d[f].a=1; weekTrim(d[f],von);});
  }
  WK={state:'ok',why:'',at:Date.now(),d:d}; WC={};
  if(CC){CC.w={v:weekVer(),at:WK.at,d:d}; saveLocal(me);}
 }catch(e){
  if(my!==wkN||S!==me) return;
  WK.state=e&&e.status===404?'old':'err'; WK.why=e&&e.status?'저장 서버 응답: '+e.status:'연결 실패';
 }
 renderTable();
}
/* 학생 목록의 작은 게이지. 그림은 첫 화면의 게이지와 같은 반원입니다 */
function weekCell(s){
 var g=weekOf(s), v=g?g.v:0;
 if(!g) return '<td class="cw no">'+(WK.state==='load'?'…':'–')+'</td>';
 return '<td class="cw'+(g.sum?' '+H().week.say(g)[0]:' no')+'" title="'+esc(g.sum?weekFacts(g,'\n').join('\n'):'최근 7일 동안 학습 기록 없음')+'"><span class="wm"><svg viewBox="0 0 200 116" aria-hidden="true"><path class="bg" pathLength="100" d="M16 100A84 84 0 0 1 184 100"/>'
  +(v?'<path class="fg" pathLength="100" d="M16 100A84 84 0 0 1 184 100" stroke-dasharray="'+v+' 200"/>':'')+'</svg><b>'+v+'<small>%</small></b></span></td>';
}
/* 게이지에 마우스를 올렸을 때와 「관리」 칸에 적는 내용: [학습한 날과 시간, 무엇을 공부했는지] */
function weekFacts(g,br){
 var m=H().week.min;
 return ['학습한 날 '+g.tage+'일 / '+g.zt+'일'+br+'학습 시간 '+m(g.sum)+' / '+m(g.zm)+(g.n<7?br+'학습 앱을 쓴 지 '+g.n+'일째라 목표를 줄여 계산':''),
  ['수업 자료','단어 학습','LEHRWERK','눈치코치'].map(function(n,i){return g.a[i]?n+' '+m(g.a[i]):'';}).filter(Boolean).join(', ')];
}
function weekHelp(){
 var W=H().week, z=W&&W.ziel; if(!W) return '';
 return '<li>최근 7일은 학생이 로그인하면 첫 화면에서 보는 「최근 7일 학습」 게이지와 같은 값입니다. 하루 '+W.min(z.min)+'씩 일주일에 '+z.tage+'일을 목표로, 학습한 날과 학습 시간이 목표에 얼마나 가까운지를 평균합니다. '+z.gut[1]+'% 이상은 초록색, '+z.gut[2]+'% 이상은 주황색, 그 아래는 빨간색입니다. 학습한 날과 시간은 「관리」를 누르면 보입니다.</li>';
}
/* ===== 관리자 접속 기록 =====
   관리자 화면을 열거나 「새로 불러오기」를 누르면 말하기 서버(/portal/status)가 시각 · 기기 · 지역을 남기고 최근 기록(PR.adm)을 함께 돌려줍니다.
   처음 보는 기기이면 서버가 선생님께 메일을 보냅니다. 머리글에는 이번 접속 바로 앞의 접속 한 줄을, 누르면 최근 기록 전체를 보여 줍니다.
   - 기기는 이 브라우저에 만들어 둔 무작위 값(localStorage ha-admin-dev)으로 구별합니다. 이름이 ha-admin으로 시작하는 값은 학습 저장(sync.js)이
     서버에 올리지 않으므로, 이 브라우저에서 학생이 로그인해도 학생 기록에 섞이지 않습니다.
   - PR.adm: {id 이번 접속의 줄, devs 기기 수, rows:[{id, at 처음, last 마지막, n 연 횟수, d 기기, p 지역, neu 그 기기의 첫 접속, me 이 기기}]}. 서버가 예전 코드이거나 남기지 못했으면 null */
var DKEY='ha-admin-dev', WD=['일','월','화','수','목','금','토'];
function devId(){
 var v='';
 try{
  v=localStorage.getItem(DKEY)||'';
  if(!/^[0-9a-f]{32}$/.test(v)){v=Array.prototype.map.call(randBytes(16),function(x){return ('0'+x.toString(16)).slice(-2);}).join(''); localStorage.setItem(DKEY,v);}
 }catch(e){v='';}
 return v;
}
async function devInfo(){ /* 기종 이름은 안드로이드 브라우저만 알려 줍니다(예: SM-S928N) */
 var o={dev:devId(),touch:navigator.maxTouchPoints||0,model:''}, u=navigator.userAgentData;
 try{if(u&&u.getHighEntropyValues) o.model=String((await u.getHighEntropyValues(['model'])).model||'').slice(0,40);}catch(e){}
 return o;
}
function accWhen(ms){var n=daysAgo(dayOf(ms)); return (n===0?'오늘 ':n===1?'어제 ':fmtS(dayOf(ms))+' ')+hm(ms);}
function renderLast(){
 var b=$('#alast'), a=PR.adm, r; if(!b) return;
 b.hidden=!a&&PR.state!=='load'&&!PR.old; b.disabled=!a; /* 받는 동안 자리를 잡아 두고, 받지 못하면 감춥니다 */
 if(!a){b.innerHTML='<span class="k">지난 접속</span><span class="v">확인하고 있습니다</span>'; return;}
 r=a.rows.filter(function(x){return x.id!==a.id;})[0];
 function w(t){var i=t.lastIndexOf(' · '); return i<0?esc(t):esc(t.slice(0,i))+'<i class="w">'+esc(t.slice(i))+'</i>';} /* 핸드폰에서는 브라우저와 통신사를 뺍니다 */
 b.innerHTML='<span class="k">지난 접속</span><span class="v">'+(r?accWhen(r.last)+' · '+w(r.d)+' · '+w(r.p):'없음')+'</span>'+(r&&r.neu&&!r.me?'<em>처음 보는 기기</em>':'')+DN;
}
function openLog(){
 if(!PR.adm||!NT()) return;
 NT().show({title:'관리자 접속 기록',wide:true,mode:'log',render:function(bd){
  var a=PR.adm, day='', h='<p class="note nt-an">관리자 화면을 연 기록입니다. 최근 180일 동안 쓴 기기는 <b>'+a.devs+'대</b>입니다. 지역은 인터넷 회선으로 짐작한 곳이라 실제 위치와 다를 수 있고, 처음 보는 기기에서 열리면 메일로도 알립니다.'+(a.rows.some(function(r){return / #\d/.test(r.d);})?' # 뒤의 숫자는 이름이 같은 기기를 구별하는 번호입니다.':'')+'</p>';
  a.rows.forEach(function(r){
   var d=dayOf(r.last), k=ymd(d), t0=hm(r.at), t1=hm(r.last), one=ymd(dayOf(r.at))===k;
   if(k!==day){h+=(day?'</ul>':'')+'<h3 class="nt-lh">'+(d.getFullYear()===new Date().getFullYear()?'':d.getFullYear()+'년 ')+(d.getMonth()+1)+'월 '+d.getDate()+'일 '+WD[d.getDay()]+'요일</h3><ul class="alog">'; day=k;}
   h+='<li><b>'+(one&&t0!==t1?t0+'–'+t1:t1)+'</b><span>'+esc(r.d)+(r.id===a.id?'<em>지금</em>':r.me?'<em>이 기기</em>':'')+(r.neu?'<em class="nw">처음 보는 기기</em>':'')+'</span><i>'+esc(r.p)+'</i></li>';
  });
  bd.innerHTML=h+(day?'</ul>':'')+'<p class="note nt-an al">모르는 기기가 있으면 다른 사람이 관리 비밀번호를 알고 있는 것이므로 관리 비밀번호를 바꿔야 합니다. 시크릿 창을 쓰거나 인터넷 사용 기록을 지우면 쓰시던 기기도 처음 보는 기기로 나옵니다.</p>';
 }});
}
function spKey(v){return String(v==null?'':v).normalize('NFC').trim().toLowerCase();}
function exLabel(ex,teil){
 var m=/^ueb-(a1|a2|b1|b2)-(\d+)$/.exec(ex||''), n;
 if(m) return m[1]==='a1'?'GRAMMATIK Lektion '+m[2]:'SODA '+m[1].toUpperCase()+' Kapitel '+m[2];
 m=/^(goethe|telc)-(a2|b1|b2)(?:-(\d+))?$/.exec(ex||'');
 if(m) return (m[1]==='goethe'?'Goethe ':'telc ')+m[2].toUpperCase()+'-'+(m[3]||'1')+(teil?' · Teil '+teil:'');
 return String(ex||'')+(teil?' · Teil '+teil:'');
}
/* 표에 쓰는 짧은 날짜: 열한 달 안이면 「12.24」, 더 오래됐으면 「25.12.24」 */
function fmtS(d){return (daysAgo(d)<330?'':String(d.getFullYear()).slice(2)+'.')+(d.getMonth()+1)+'.'+d.getDate();}
/* 제출일 칸의 날짜. 열한 달이 지나 연도가 붙는 날짜(25.12.24)는 학생마다 두 줄인 폭(1179px 이하)에서 옆 칸과 겹치므로, 그 폭에서는 연도를 날짜 위에 작게 적습니다(「25년」, CSS의 .yn) */
function cdDate(d){
 var t=fmtS(d), m=/^(\d+)\.(\d+\.\d+)$/.exec(t);
 return m?'<span class="od"><span class="yw">'+m[1]+'.</span><span class="yn">'+m[1]+'년</span>'+m[2]+'</span>':t;
}
function dayOf(ms){var d=new Date(ms);return new Date(d.getFullYear(),d.getMonth(),d.getDate());}
function relHtml(ms){var n=daysAgo(dayOf(ms));return n===0?'오늘 <i>'+hm(ms)+'</i>':n+'일 전 <i class="w'+(n<330?'':' o')+'">'+fmtS(dayOf(ms))+'</i>';} /* o: 연도가 붙는 날짜. 로그인 칸에서는 자리를 넘겨 빼고 「관리」에만 적습니다 */
function fullWhen(ms){return fmtD(dayOf(ms))+' '+hm(ms)+' ('+agoText(daysAgo(dayOf(ms)))+')';}
/* 학생의 마지막 로그인(lg)과 마지막 말하기(sp). 말하기 계정 찾기: 학생 파일의 말하기 계정 → 포탈 아이디 → 이름(띄어쓰기 없이) → 말하기 계정에 적힌 이름 */
function presFor(s,m){
 if(PR.state!=='ok') return {no:PR.state==='load'?'…':'확인 불가'};
 var lg=PR.seen[s.fid], sp=null, cand=[m&&m.sp, s.id, s.name, m&&m.name], i;
 for(i=0;i<cand.length&&!sp;i++){ if(!cand[i]) continue; var k=spKey(cand[i]); sp=PR.sp[k]||PR.sp[k.replace(/\s+/g,'')]||null; }
 for(i=0;i<cand.length&&!sp;i++){ if(cand[i]) sp=(PR.byName||{})[spKey(cand[i])]||null; }
 return {lg:lg&&lg.at||0,sp:sp};
}
function presCells(p){
 if(p.no) return '<td class="cl no">'+p.no+'</td><td class="cp no">'+p.no+'</td>';
 return '<td class="cl'+(p.lg?'':' no')+'">'+(p.lg?relHtml(p.lg):'없음')+'</td><td class="cp'+(p.sp&&p.sp.last?'':' no')+'"'+(p.sp&&p.sp.last?' title="'+esc(exLabel(p.sp.exam,p.sp.teil))+'"':'')+'>'+(!p.sp?'계정 없음':!p.sp.last?'기록 없음':relHtml(p.sp.last).replace(/<i.*<\/i>/,'<i>'+p.sp.n+'회</i>'))+'</td>';
}
var HB_OFF='<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="2.5" y="2.5" width="11" height="11" rx="2.5" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>',
 HB_ON='<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="2.5" y="2.5" width="11" height="11" rx="2.5" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M5.2 8.1l2 2 3.7-4.2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
var KINDS=[['vk','VOKA','VOKA'],['ha','과제 첨삭','첨삭'],['gm','GRAMMATIK','문법'],['rs','시험 준비','시험'],['tr','TRAINING','훈련']]; /* 표의 날짜 칸: 키, 이름, 핸드폰에서 쓰는 짧은 이름 */
function holdBtn(s,c){return '<button type="button" class="btn sm hb'+(c||'')+(s.hold?' on':'')+'" data-a="hold" aria-pressed="'+(s.hold?'true':'false')+'" title="'+(s.hold?'누르면 휴강을 해제합니다':'누르면 휴강 중으로 분류합니다')+'">'+(s.hold?HB_ON:HB_OFF)+'휴강중</button>';}
function lvOfS(s){var x=st[s.fid]; return (x&&x.state==='ok'&&x.sum&&x.sum.level)||s.level||'';}
function needPw(s){var x=st[s.fid]; return !!x&&(x.state==='nopw'||x.state==='badpw');}
/* 학생 한 줄. lv: 묶음의 첫 줄이면 왼쪽 「레벨·반」 칸(rowspan) */
function rowHtml(s,c,lv,inHold){
 var x=st[s.fid]||{state:'load'}, m=x.state==='ok'?x.sum:null, name=m?m.name:s.name, lvl=lvOfS(s), ex=(m&&m.exam)||s.exam||'', on=openF===s.fid||needPw(s);
 var bk=parseD(s.back), hs=parseD(s.hold), back=bk&&m&&m.vk&&m.vk.last&&bk>m.vk.last, t='', tag=(s.id&&s.id!==name?[s.id]:[]).concat(inHold&&lvl?[lvl]:[],isZ(lvl)?[ex||'시험 미정']:[]);
 if(x.re) t='새로 읽는 중'; else if(c.k==='hold') t=c.why||(hs?fmtS(hs)+'부터':''); else if((c.k==='ok'||c.k==='late')&&back) t='복귀 '+fmtS(bk)+'부터'; else if(c.k==='ok') t=agoText(c.n);
 var h='<tr class="'+(lv?'g1 ':'')+(c.k==='late'?'late':c.k==='hold'?'hold':'')+'" data-f="'+esc(s.fid)+'">'+(lv||'')
  +'<td class="cn">'+(x.state==='ok'?'<a href="#" class="nm" data-a="view">'+esc(name)+'</a>':'<b>'+esc(name)+'</b>')+tag.map(function(q){return ' <i>'+esc(q)+'</i>';}).join('')+'</td>'+weekCell(s)
  +'<td class="cs"><span class="badge '+c.k+'">'+esc(c.label)+'</span>'+(t?' <i>'+esc(t)+'</i>':'')+tag.map(function(q){return ' <i class="ph">'+esc(q)+'</i>';}).join('')+'</td>';
 KINDS.forEach(function(k){
  var q=m&&m[k[0]];
  h+=q&&q.last?'<td class="cd">'+cdDate(q.last)+' <i>'+q.n+'개</i></td>':'<td class="cd no">'+(k[0]==='gm'&&m&&m.gr?'<i>0개</i>':'–')+'</td>'; /* GRAMMATIK 탭은 있고 리포트가 없으면 0개 */
 });
 var p=presFor(s,m);
 h+=presCells(p)+'<td class="ca"><div class="acts">'+holdBtn(s)+'<button type="button" class="btn sm mg" data-a="more" aria-expanded="'+on+'" aria-label="'+esc(name)+' 관리"><span>관리</span>'+DN+'</button></div></td></tr>';
 return h+(on?'<tr class="det" data-f="'+esc(s.fid)+'"><td colspan="11">'+panelHtml(s,m,name,lvl,ex,p,hs)+'</td></tr>':'');
}
/* 「관리」를 누르면 줄 아래에 열리는 칸 */
function panelHtml(s,m,name,lvl,ex,p,hs){
 var opts=LEVELS.slice(), h='<div class="pn">'; if(lvl&&opts.indexOf(lvl)<0) opts.unshift(lvl); if(!lvl) opts.unshift('-');
 if(needPw(s)) h+='<div class="lnk"><input type="password" class="rp" placeholder="비밀번호" autocomplete="off" aria-label="'+esc(name)+' 비밀번호"><button type="button" class="btn sm" data-a="link">연결</button></div>';
 h+='<label>레벨·반 <select class="lvs">'+opts.map(function(l){return '<option'+(l===(lvl||'-')?' selected':'')+'>'+esc(l)+'</option>';}).join('')+'</select></label>';
 if(isZ(lvl)) h+='<label>시험 종류 <select class="lvs exs"><option value="">미정</option>'+EXAMS.map(function(q){return '<option'+(q===ex?' selected':'')+'>'+q+'</option>';}).join('')+'</select></label>';
 if(s.password) h+='<span class="pwv"><button type="button" class="btn sm" data-a="pw">비밀번호 '+(shown[s.fid]?'숨기기':'보기')+'</button>'+(shown[s.fid]?'<b class="mono">'+esc(s.password)+'</b>':'')+'</span>';
 if(s.password) h+='<button type="button" class="btn sm" data-a="einzel" aria-haspopup="dialog">개인 수업 자료</button>';
 h+=holdBtn(s,' ph')+'<button type="button" class="btn sm dng" data-a="del">학생 삭제</button>';
 var a=[], wg=weekOf(s), wt=wg&&wg.sum?weekFacts(wg,', '):null; if(wg) a.push('최근 7일 학습 '+(wt?wg.v+'% ('+wt[0]+')':'기록 없음')); if(wt) a.push(wt[1]); if(hs) a.push('휴강 시작 '+fmtD(hs)+' ('+agoText(daysAgo(hs))+')');
 if(!p.no){a.push('마지막 로그인 '+(p.lg?fullWhen(p.lg):'없음')); a.push('마지막 말하기 '+(!p.sp?'계정 없음':!p.sp.last?'기록 없음':fullWhen(p.sp.last)+', '+exLabel(p.sp.exam,p.sp.teil)+', 총 '+p.sp.n+'회'));}
 if(a.length) h+='<p>'+a.map(esc).join('<br>')+'</p>';
 if(m) h+='<p class="ph">'+KINDS.map(function(k){return esc(k[1])+' '+((m[k[0]]||{}).n||0)+'개';}).join(', ')+'</p>'; /* 핸드폰에서는 표에 개수를 쓰지 않으므로 여기에 */
 return h+'</div>';
}
/* 레벨·반 이름. ZERTIFIKAT은 작게 따로 적습니다 */
function lvLabel(l){var m=/^(ZERTIFIKAT) (.+)$/.exec(l); return m?'<small class="z">'+m[1]+'</small><b>'+esc(m[2])+'</b>':'<b'+(l.length>4||/[가-힣]/.test(l)?' class="lg"':'')+'>'+esc(l)+'</b>';}
/* 표 맨 아래 「휴강 중」 묶음의 제목 줄. 누르면 펼치고 접습니다. 접혀 있어도 파일을 읽지 못한 학생이 있으면 몇 명인지 적습니다 */
function foldRow(l){
 var w=l.filter(function(r){return r.c.why;}).length;
 return '<tr class="lvh hf g1"><td colspan="12"><button type="button" data-a="fold" aria-expanded="'+holdOpen+'"><b>휴강 중</b><small>'+l.length+'명</small>'+(w?'<em class="badge warn">확인 필요 '+w+'명</em>':'')+'<span>'+(holdOpen?'접기':'펼치기')+DN+'</span></button></td></tr>';
}
function foldHold(){ /* 접을 때는 그 안에서 열어 둔 「관리」도 닫고 보이던 비밀번호를 다시 가립니다 */
 holdOpen=!holdOpen;
 if(!holdOpen&&A.students.some(function(s){return s.hold&&s.fid===openF;})){openF=''; shown={};}
 renderTable();
}
var KO=new Intl.Collator('ko');
function renderTable(){
 if(rT){clearTimeout(rT);rT=0;}
 if(!A||!$('#atb')) return;
 var ld=$('#ald'), lt=ldText(); if(ld&&ld.textContent!==lt){ld.textContent=lt; ld.className='ald'+(LD.k==='err'?' err':'');}
 var keep={}; document.querySelectorAll('#atb .rp').forEach(function(i){if(i.value)keep[i.closest('tr').dataset.f]=i.value;});
 var ae=document.activeElement, fk=ae&&ae.closest&&ae.closest('#atb')&&ae.dataset.a?[ae.closest('tr').dataset.f,ae.dataset.a]:null; /* 다시 그린 뒤 키보드 위치를 되돌립니다 */
 var c=counts(), F=[['all','전체',c.all],['late','VOKA '+thr+'일 경과',c.late],['norec','VOKA 제출 없음',c.norec],['ok','정상',c.ok],['warn','확인 필요',c.warn],['hold','휴강 중',c.hold]];
 $('#aflt').innerHTML=F.map(function(f){return '<button type="button" role="tab" class="'+f[0]+(f[2]?'':' n0')+'" data-k="'+f[0]+'" aria-selected="'+(flt===f[0])+'"><b>'+f[2]+'</b><span>'+f[1]+'</span></button>';}).join('');
 var rows=A.students.map(function(s){return {s:s,c:cls(s)};}).filter(function(r){return inFilter(r.c,flt);});
 var LORD=['A1'].concat(LEVELS);
 function lvRank(r){var i=LORD.indexOf(lvOfS(r.s)); return i<0?LORD.length:i;}
 function nmOf(r){var x=st[r.s.fid]; return String((x&&x.state==='ok'&&x.sum&&x.sum.name)?x.sum.name:(r.s.name||''));}
 function hd(r){return r.c.k==='hold'?1:0;} /* 휴강 중인 학생은 표 아래쪽에 따로 모아 접어 둡니다. 보기 칸에서 「휴강 중」을 고르면 접지 않습니다 */
 rows.sort(function(p,q){return (hd(p)-hd(q))||(lvRank(p)-lvRank(q))||(lvRank(p)===LORD.length?KO.compare(lvOfS(p.s),lvOfS(q.s)):0)||KO.compare(nmOf(p),nmOf(q));});
 if(!A.students.length) $('#atb').innerHTML='<div class="empty">명단에 학생이 없습니다. 「학생 추가」로 학생을 넣거나 아래 「기존 학생 연결」을 쓰십시오.</div>';
 else if(!rows.length) $('#atb').innerHTML='<div class="empty">'+(flt==='hold'?'휴강 중인 학생이 없습니다. 학생 줄의 「휴강중」 버튼으로 분류합니다.':'이 보기에 해당하는 학생이 없습니다.')+'</div>';
 else{
  var gs=[]; rows.forEach(function(r){var k=hd(r)?'휴강 중':lvOfS(r.s)||'-', g=gs[gs.length-1]; if(!g||g.k!==k) gs.push(g={k:k,hold:hd(r),r:[]}); g.r.push(r);});
  $('#atb').innerHTML='<table class="at"><thead><tr><th class="cv">레벨·반</th><th class="cn">이름</th><th class="cw" title="학생이 로그인하면 첫 화면에서 보는 「최근 7일 학습」 게이지와 같은 값입니다">최근 7일</th><th class="cs">상태</th>'+KINDS.map(function(k){return '<th class="cd"><span>'+k[1]+'</span><abbr title="'+k[1]+'">'+k[2]+'</abbr></th>';}).join('')+'<th class="cl">마지막 로그인</th><th class="cp">마지막 말하기</th><th class="ca"></th></tr></thead>'
   +gs.map(function(g){
    var n=g.r.length, f=g.hold&&flt!=='hold', span=n+g.r.filter(function(r){return openF===r.s.fid||needPw(r.s);}).length;
    return '<tbody>'+(f?foldRow(g.r):'<tr class="lvh"><td>'+esc(g.k)+' <small>'+n+'명</small></td></tr>')
     +(f&&!holdOpen?'':g.r.map(function(r,i){return rowHtml(r.s,r.c,i?'':'<td class="cv" rowspan="'+span+'">'+(f?'':'<div>'+lvLabel(g.k)+' <small>'+n+'명</small></div>')+'</td>',g.hold);}).join(''))+'</tbody>';
   }).join('')+'</table>';
 }
 Object.keys(keep).forEach(function(f){var i=document.querySelector('#atb tr[data-f="'+f+'"] .rp');if(i)i.value=keep[f];});
 if(fk){ae=document.querySelector(fk[1]==='fold'?'#atb [data-a="fold"]':'#atb tr[data-f="'+fk[0]+'"] [data-a="'+fk[1]+'"]'); if(ae) ae.focus({preventScroll:true});}
 var n=[];
 if(lastErr) n.push('불러오기 오류: '+lastErr);
 if(PR.state==='old') n.push('마지막 로그인·말하기: 말하기 서버(Worker)를 새 코드로 배포하면 보입니다.');
 else if(PR.state==='err') n.push('마지막 로그인·말하기를 불러오지 못했습니다(말하기 서버 응답: '+(PR.why||'알 수 없음')+'). "새로 불러오기"를 누르십시오.');
 if(WK.state==='old') n.push('최근 7일 학습: 저장 서버(Worker soda-sync)를 새 코드로 배포하면 보입니다.');
 else if(WK.state==='err') n.push('최근 7일 학습을 새로 받지 못했습니다('+WK.why+').'+(WK.d?' 지금 보이는 값은 '+accWhen(WK.at)+'에 받은 기록으로 셈한 것입니다.':' "새로 불러오기"를 누르십시오.'));
 $('#anote').textContent=n.join(' ');
 if(working) busy(true);
}
function onTable(e){
 var b=e.target.closest('[data-a]'); if(!b) return; if(b.tagName==='A') e.preventDefault();
 if(b.dataset.a==='fold'){foldHold(); return;}
 var tr=b.closest('tr'), fid=tr&&tr.dataset.f, s=A.students.filter(function(x){return x.fid===fid;})[0]; if(!s) return;
 var a=b.dataset.a;
 if(a==='more'){openF=openF===fid?'':fid; shown={}; renderTable(); return;} /* 한 번에 한 명만 열고, 보이던 비밀번호는 다시 가립니다 */
 if(working) return;
 if(a==='pw'){shown[fid]=!shown[fid];renderTable();}
 else if(a==='einzel') openEinzel(s);
 else if(a==='hold') toggleHold(s);
 else if(a==='del') removeStudent(s);
 else if(a==='link') linkStudent(s.id,tr.querySelector('.rp').value);
 else if(a==='view') viewStudent(s);
}

/* 현황 불러오기: 계산해 둔 현황을 먼저 보여 주고, 파일 목록의 sha와 맞춰 바뀐 학생 파일만 읽습니다 */
var LD={k:'',n:0,of:0,had:false,at:0}, rT=0;
function hm(t){var d=new Date(t);return pad2(d.getHours())+':'+pad2(d.getMinutes());}
function ldText(){
 if(LD.k==='check') return LD.had?'지난번에 저장해 둔 현황입니다. 바뀐 내용이 있는지 확인하고 있습니다.':'학생 파일 목록을 확인하고 있습니다.';
 if(LD.k==='read') return LD.had?'바뀐 학생 파일을 읽고 있습니다 ('+LD.n+'/'+LD.of+')':'학생 파일을 읽고 있습니다 ('+LD.n+'/'+LD.of+'). 다음부터는 바뀐 파일만 읽습니다.';
 if(LD.k==='ok') return '최신 현황입니다 · '+hm(LD.at)+' 확인';
 if(LD.k==='copy') return '사이트에 올라간 사본으로 읽은 현황입니다 · '+hm(LD.at)+' 확인';
 if(LD.k==='err') return '읽지 못한 학생 파일이 '+LD.of+'개 있습니다 · '+hm(LD.at)+' 확인';
 return '';
}
function renderSoon(){if(!rT) rT=setTimeout(renderTable,120);} /* 여러 학생이 잇따라 들어올 때 표를 한 번에 그립니다 */
function waits(s){var x=st[s.fid]; return !!x&&(x.state==='load'||!!x.re);}
/* 학생마다 계산해 둔 현황이 지금 파일의 것인지 보고, 읽어야 할 학생을 돌려줍니다. list가 없으면(목록을 받지 못함) 모두 다시 읽습니다 */
function plan(list){
 var by={}, need=[]; (list||[]).forEach(function(f){by[f.name]=f;});
 A.students.forEach(function(s){
  var f=by[s.fid+'.bin'], c=hit(s), x=st[s.fid];
  if(!s.password){st[s.fid]={state:'nopw'};return;}
  if(list&&!f){st[s.fid]={state:'missing'};return;}
  if(list&&c&&c.h===f.sha){st[s.fid]={state:'ok',sum:dIn(c.m)};return;}
  st[s.fid]=c?{state:'ok',sum:dIn(c.m),re:1}:x&&x.state==='ok'?{state:'ok',sum:x.sum,re:1}:{state:'load'}; /* re: 예전 값을 보이며 새 내용을 읽는 중 */
  need.push({s:s,sha:f?f.sha:'',size:f?f.size:0});
 });
 return need.sort(function(p,q){return p.size-q.size;}); /* 작은 파일부터 읽어 표를 빨리 채웁니다 */
}
function keepSum(s,f,sum){ /* 새로 계산한 현황을 남깁니다 */
 CC.s[s.fid]={h:f.sha,t:tagOf(s),a:b64(new Uint8Array(f.buf).slice(0,16)),m:dOut(sum)}; CC.u=0;
}
async function loadOne(j,g){
 var s=j.s, x0=st[s.fid], r, f, c;
 try{
  f=j.sha?await getFile(s.fid,j.sha):await pagesFile(s.fid);
  c=hit(s,f.sha); if(c) r={state:'ok',sum:dIn(c.m)};
  else{r={state:'ok',sum:summarize(await openFile(s.fid,s.password,f.buf))}; if(g===gen) keepSum(s,f,r.sum);}
 }catch(e){
  if(e&&e.status===404) r={state:'missing'};
  else if(e&&e.name==='OperationError') r={state:'badpw'};
  else{r={state:'err'}; if(g===gen) lastErr=msgOf(e);}
 }
 if(g!==gen||st[s.fid]!==x0) return; /* 읽는 동안 이 화면에서 바꾼 학생(레벨 변경 등)은 바꾼 값을 그대로 둡니다 */
 st[s.fid]=r; LD.n++; renderSoon();
 if(LD.n%12===0) saveLocal(S); /* 많이 읽을 때는 중간에도 저장해, 도중에 닫아도 다음에 이어서 읽습니다 */
}
var tokenChecked=false;
async function checkToken(){ /* 토큰으로 쓰기가 되는지 빈 데이터 하나를 올려 미리 확인합니다(저장소에는 보이지 않습니다) */
 if(!token||tokenChecked||!A) return; tokenChecked=true;
 try{await gh('git/blobs',{method:'POST',body:{content:'',encoding:'utf-8'}});}
 catch(e){tokenChecked=false;say(msgOf(e),true);}
}
async function loadAll(){
 var g=++gen, me=S, lp, list, need, a0, fr, i=0, done, all;
 lastErr=''; tokBad=null; LD={k:'check',n:0,of:0,had:A.students.some(function(s){return (st[s.fid]||{}).state==='ok';}),at:0};
 A.students.forEach(function(s){if(!s.password) st[s.fid]={state:'nopw'}; else if((st[s.fid]||{}).state!=='ok') st[s.fid]={state:'load'};});
 renderTable(); loadPresence();
 lp=dirList(true).catch(function(e){lastErr='파일 목록을 받지 못해 사이트에 올라간 사본으로 읽었습니다. 몇 분 전 내용일 수 있습니다('+msgOf(e)+')';return null;});
 /* 1. 이 기기에 계산해 둔 현황을 먼저 보여 줍니다 */
 if(!CC){
  a0=await readLocal(me); if(g!==gen) return;
  if(!a0) readServer(me); /* 처음 쓰는 기기: 다른 기기가 저장 서버에 올려 둔 것을 목록과 함께 받습니다 */
  CC=a0||{v:SUMV,u:0,s:{},k:{},p:null,w:null};
  A.students.forEach(function(s){var c=waits(s)&&hit(s); if(c){st[s.fid]={state:'ok',sum:dIn(c.m)};LD.had=true;}});
  if(CC.p&&PR.state==='load'){PR=presOf(CC.p,CC.p.at);PR.old=1;}
  if(CC.w&&weekVer()&&CC.w.v===weekVer()&&!WK.d){WK.d=CC.w.d;WK.at=CC.w.at;}
  renderTable();
 }
 /* 2. 파일 목록. 관리자 파일이 로그인 때 읽은 것과 다르면 명단도 새로 읽습니다(GitHub Pages 사본은 몇 분 늦을 수 있음) */
 list=await lp; if(g!==gen) return;
 if(tokBad) lastErr=msgOf(tokBad);
 if(list){
  a0=A;
  try{
   if(!AF&&me.raw) AF={sha:await gitSha(me.raw),buf:me.raw,key:me.kb};
   if(!AF||AF.sha!==(fileIn(list,me.sid)||{}).sha){fr=await adminFrom(list); if(g===gen&&A===a0){mergePending(fr);A=fr;refreshLinks();}}
  }catch(e){if(g===gen) lastErr=msgOf(e);}
  if(g!==gen) return;
 }
 loadWeek();
 /* 3. 바뀐 학생 파일만 여덟 개씩 함께 읽습니다. 이 기기에 없는 것이 많으면 저장 서버에 있는 것부터 채웁니다(최대 2초 기다리고, 늦게 오면 온 뒤에 채움) */
 need=plan(list); renderTable();
 all=new Promise(function(ok){done=ok;});
 function check(){if(g!==gen||!need.some(function(j){return waits(j.s);})) done();}
 function fill(o){
  if(!o||g!==gen) return;
  need.forEach(function(j){var c=o.s[j.s.fid]; if(waits(j.s)&&c&&c.h===j.sha&&c.t===tagOf(j.s)){CC.s[j.s.fid]=c; st[j.s.fid]={state:'ok',sum:dIn(c.m)}; LD.n++;}});
  renderSoon(); check();
 }
 async function worker(){while(i<need.length&&g===gen){var j=need[i++]; if(waits(j.s)) await loadOne(j,g); check();}}
 if(list&&need.length>6){await Promise.race([readServer(me).then(fill),pause(2000)]); if(g!==gen) return; need=need.filter(function(j){return waits(j.s);});}
 if(need.length){LD={k:'read',n:0,of:need.length,had:need.length<=A.students.length/2,at:0}; renderTable();}
 for(var w=0;w<8;w++) worker();
 check();
 await all; if(g!==gen) return;
 a0=A.students.filter(function(s){return (st[s.fid]||{}).state==='err';}).length;
 LD={k:a0?'err':list?'ok':'copy',n:0,of:a0,had:true,at:Date.now()}; renderTable();
 checkToken();
 /* 4. 다음에 쓰도록 저장합니다. 명단에서 빠진 학생과 저장소에서 바뀐 예전 파일은 지웁니다 */
 if(list){
  ['s','k'].forEach(function(n){var o={}; A.students.forEach(function(s){if(CC[n][s.fid]) o[s.fid]=CC[n][s.fid];}); CC[n]=o;});
  await saveLocal(me); dbPrune(list);
  if(S===me&&!CC.u) try{await saveServer(me); await saveLocal(me);}catch(e){} /* 다음에 불러올 때 다시 올립니다 */
 }
}

/* 학생 추가·연결·삭제 */
async function addStudent(){
 if(working||!needToken()) return;
 var name=$('#an').value.trim(), idv=$('#ai').value.trim()||name, lv=$('#al').value, gr=(lv==='GRAMMATIK'), pw=$('#ap').value.trim(), ex=isZ(lv)?$('#ae').value:'';
 if(!name){say('이름을 입력하십시오.',true);return;}
 if(pw&&pw.length!==20){say('비밀번호는 20자리여야 합니다. 비워 두면 자동으로 만듭니다.',true);return;}
 pw=pw||genPw();
 busy(true); $('#aout').innerHTML='';
 try{
  var fid=await H().deriveId(idv);
  if(A.students.some(function(s){return s.fid===fid;})) throw new Error('이미 명단에 있는 아이디입니다. 같은 이름이 두 명이면 아이디를 다르게 입력하십시오(예: '+idv+'2).');
  say('저장소 상태를 확인하고 있습니다.');
  var files=await listData(), names={};
  files.forEach(function(f){names[f.name]=1;});
  var fresh=await adminFresh();
  var reuse=!!names[fid+'.bin']&&fresh.decoys.indexOf(fid)>=0; /* 삭제한 학생의 파일 자리는 가짜 파일로 남아 있어 다시 쓸 수 있습니다 */
  if(names[fid+'.bin']&&!reuse) throw new Error('같은 아이디의 파일이 저장소에 이미 있습니다. 아래 "기존 학생 연결"을 쓰십시오.');
  var b={name:name,level:lv,exams:[],reports:[],voka:[]}; if(gr) b.grammatik=[]; if(ex) b.exam=ex;
  say('학생 파일을 암호화하고 있습니다.');
  var sbytes=await encryptBundle(withPad(b),pw,fid);
  fresh=await adminFresh();
  if(fresh.students.some(function(s){return s.fid===fid;})) throw new Error('이미 명단에 있는 아이디입니다.');
  var ns={id:idv,fid:fid,name:name,level:lv,password:pw,added:ymd(new Date())}; if(ex) ns.exam=ex;
  fresh.students.push(ns);
  var changes=[{path:'data/'+fid+'.bin',bytes:sbytes}], count=files.length+(reuse?0:1), k, d;
  if(reuse) fresh.decoys=fresh.decoys.filter(function(x){return x!==fid;});
  else for(k=0;k<fresh.decoys.length;k++){ /* 기록된 가짜 파일이 있으면 하나를 지워 파일 수를 유지합니다 */
   if(names[fresh.decoys[k]+'.bin']){changes.push({path:'data/'+fresh.decoys[k]+'.bin',bytes:null,del:true});fresh.decoys.splice(k,1);count--;break;}
  }
  while(count%20!==0){d=hex10();changes.push({path:'data/'+d+'.bin',bytes:randBytes(decoySize())});fresh.decoys.push(d);count++;}
  changes.push({path:'data/'+S.sid+'.bin',bytes:await encryptBundle(withPad(fresh),S.pw,S.sid)});
  await commitChanges(changes,'데이터 갱신');
  A=fresh; st[fid]={state:'ok',sum:summarize(b)};
  $('#an').value='';$('#ai').value='';$('#ap').value='';$('#ae').value='';
  var cp='아이디: '+idv+'\n비밀번호: '+pw;
  $('#aout').innerHTML='<div class="cred"><b>'+esc(name)+' 학생을 추가했습니다.</b><div>아이디 <span class="mono">'+esc(idv)+'</span></div><div>비밀번호 <span class="mono">'+esc(pw)+'</span> <button type="button" class="btn sm" data-a="copy" data-t="'+esc(cp)+'">복사</button></div><p class="note">GitHub Pages에 반영되기까지 1~2분 걸립니다. 반영된 뒤에 학생이 로그인할 수 있습니다. 비밀번호는 위 학생 현황의 「관리」에서 다시 볼 수 있습니다.</p></div>'; $('#aout').scrollIntoView({block:'center',behavior:'smooth'});
  say('');
 }catch(e){say(msgOf(e),true);}
 finally{busy(false);renderTable();}
}
/* 비밀번호를 잃어버린 학생의 파일을 새 비밀번호로 다시 만듭니다. 기존 기록은 열 수 없으므로 빈 파일로 바뀝니다 */
async function resetStudent(){
 if(working||!needToken()) return;
 var name=$('#rn').value.trim(), idv=$('#ri').value.trim()||name, lv=$('#rl').value, pw=$('#rp').value.trim();
 if(!name){say('이름을 입력하십시오.',true);return;}
 if(pw&&pw.length!==20){say('비밀번호는 20자리여야 합니다. 비워 두면 자동으로 만듭니다.',true);return;}
 if(!window.confirm(name+' 학생(아이디 '+idv+')의 파일을 새로 만듭니다.\n기존 기록(시험 기록, 리포트, VOKA, GRAMMATIK)은 모두 사라지고 빈 파일이 됩니다. 되돌릴 수 없습니다.\n계속하시겠습니까?')) return;
 pw=pw||genPw();
 busy(true); $('#aout').innerHTML='';
 try{
  var fid=await H().deriveId(idv);
  say('저장소 상태를 확인하고 있습니다.');
  var files=await listData();
  if(!files.some(function(f){return f.name===fid+'.bin';})) throw new Error('이 아이디의 파일이 저장소에 없습니다. 아이디를 확인하거나 위 "학생 추가"를 쓰십시오.');
  var fresh=await adminFresh(); mergePending(fresh);
  if(fresh.decoys.indexOf(fid)>=0) throw new Error('이 아이디의 파일은 삭제한 학생의 빈 자리입니다. 위 "학생 추가"를 쓰십시오.');
  var b={name:name,level:lv,exams:[],reports:[],voka:[]}; if(lv==='GRAMMATIK') b.grammatik=[];
  var pv=A.students.filter(function(s){return s.fid===fid;})[0]; if(pv&&pv.exam&&isZ(lv)) b.exam=pv.exam;
  say('학생 파일을 암호화하고 있습니다.');
  var sbytes=await encryptBundle(withPad(b),pw,fid);
  fresh=await adminFresh(); mergePending(fresh);
  var cur=fresh.students.filter(function(s){return s.fid===fid;})[0];
  if(cur){cur.id=idv;cur.name=name;cur.level=lv;cur.password=pw;if(b.exam)cur.exam=b.exam;else delete cur.exam;}
  else fresh.students.push({id:idv,fid:fid,name:name,level:lv,password:pw,added:ymd(new Date())});
  await commitChanges([{path:'data/'+fid+'.bin',bytes:sbytes},{path:'data/'+S.sid+'.bin',bytes:await encryptBundle(withPad(fresh),S.pw,S.sid)}],'데이터 갱신');
  A=fresh; pending={}; st[fid]={state:'ok',sum:summarize(b)}; delete shown[fid];
  $('#rn').value='';$('#ri').value='';$('#rp').value='';
  var cp='아이디: '+idv+'\n비밀번호: '+pw;
  $('#aout').innerHTML='<div class="cred"><b>'+esc(name)+' 학생의 파일을 새로 만들었습니다.</b><div>아이디 <span class="mono">'+esc(idv)+'</span></div><div>비밀번호 <span class="mono">'+esc(pw)+'</span> <button type="button" class="btn sm" data-a="copy" data-t="'+esc(cp)+'">복사</button></div><p class="note">GitHub Pages에 반영되기까지 1~2분 걸립니다. 반영된 뒤에 학생이 새 비밀번호로 로그인할 수 있습니다. 비밀번호는 위 학생 현황의 「관리」에서 다시 볼 수 있습니다.</p></div>'; $('#aout').scrollIntoView({block:'center',behavior:'smooth'});
  say('');
 }catch(e){say(msgOf(e),true);}
 finally{busy(false);renderTable();}
}
async function commitChanges(changes,msg){
 await ghCommit(changes,msg,function(i,n){say('저장소에 올리고 있습니다. ('+i+'/'+n+')');});
}
async function linkStudent(idv,pw){
 if(working) return;
 if(!idv||!pw){say('아이디와 비밀번호를 입력하십시오.',true);return;}
 busy(true);
 try{
  var fid=await H().deriveId(idv), buf;
  say('학생 파일을 확인하고 있습니다.');
  try{buf=await fetchFile(fid);}catch(e){if(e&&e.status===404) throw new Error('이 아이디의 파일이 저장소에 없습니다.');throw e;}
  var b;
  try{b=await openFile(fid,pw,buf);}catch(e){throw new Error('비밀번호가 맞지 않습니다.');}
  if(!token){ /* 토큰이 없으면 이 화면에만 반영하고, 토큰을 입력할 때 저장합니다 */
   var c0=A.students.filter(function(s){return s.fid===fid;})[0];
   if(c0){c0.password=pw;c0.name=b.name;c0.level=b.level;if(b.exam)c0.exam=b.exam;else delete c0.exam;if(!c0.id)c0.id=idv;}
   else A.students.push({id:idv,fid:fid,name:b.name,level:b.level,exam:b.exam||undefined,password:pw,added:ymd(new Date())});
   pending[fid]={id:idv,pw:pw,name:b.name,level:b.level};
   st[fid]={state:'ok',sum:summarize(b)};
   $('#li').value='';$('#lp').value='';
   say(b.name+' 학생의 비밀번호가 맞습니다. 현황에는 반영했지만 아직 저장하지는 않았습니다. 아래 "GitHub 토큰"을 입력하면 저장합니다. 저장하지 않고 로그아웃하면 사라집니다.');
   return;
  }
  var fresh=await adminFresh(); mergePending(fresh);
  var cur=fresh.students.filter(function(s){return s.fid===fid;})[0];
  if(cur){cur.password=pw;cur.name=b.name;cur.level=b.level;if(b.exam)cur.exam=b.exam;else delete cur.exam;if(!cur.id)cur.id=idv;}
  else fresh.students.push({id:idv,fid:fid,name:b.name,level:b.level,exam:b.exam||undefined,password:pw,added:ymd(new Date())});
  await commitChanges([{path:'data/'+S.sid+'.bin',bytes:await encryptBundle(withPad(fresh),S.pw,S.sid)}],'데이터 갱신');
  A=fresh; pending={}; st[fid]={state:'ok',sum:summarize(b)};
  $('#li').value='';$('#lp').value='';
  say(b.name+' 학생을 명단에 반영했습니다.');
 }catch(e){say(msgOf(e),true);}
 finally{busy(false);renderTable();}
}
/* 학생 파일을 엽니다. 파일 목록을 새로 확인하는 동안 지난번 목록의 파일을 미리 열어 두고, 바뀌지 않았으면 그대로 씁니다 */
async function openAt(s,sha){
 var c=hit(s,sha); if(c) keyFor(s.fid,s.password,new Uint8Array(b64dec(c.a))); /* 받는 동안 키를 함께 준비합니다 */
 var f=await getFile(s.fid,sha,true), b=await openFile(s.fid,s.password,f.buf);
 if(CC&&!hit(s,f.sha)&&(st[s.fid]||{}).state==='ok'){var m=summarize(b); st[s.fid]={state:'ok',sum:m}; keepSum(s,f,m);} /* 현황을 불러온 뒤에 바뀐 파일이면 표에도 반영합니다 */
 return b;
}
async function openStudent(s){
 var h=fileIn(dirCache.l,s.fid), p=h?openAt(s,h.sha):null, l=null, n;
 if(p) p.catch(function(){});
 try{l=await dirList();}catch(e){}
 if(!l) return p?await p:await openFile(s.fid,s.password,await fetchFile(s.fid));
 n=fileIn(l,s.fid); if(!n) throw err404();
 return (p&&n.sha===h.sha)?await p:await openAt(s,n.sha);
}
function warm(s){ /* 이름에 마우스를 올리면 목록을 확인하고 파일과 키를 미리 준비합니다 */
 var h=fileIn(dirCache.l,s.fid); if(!h||working) return;
 function ready(sha){return getFile(s.fid,sha,true).then(function(f){return keyFor(s.fid,s.password,new Uint8Array(f.buf).slice(0,16));}).catch(function(){});}
 ready(h.sha); dirList().then(function(l){var n=fileIn(l,s.fid); if(n&&n.sha!==h.sha) ready(n.sha);},function(){});
}
/* 방금 연 학생 파일의 키. 학생 화면의 성취 평가가 이 키로 그 학생의 학습 앱 기록을 저장 서버에서 읽습니다(achieve-rec.js) */
async function viewKey(s){var k=keys[s.fid]; try{return k?{sid:s.fid,k:b64(await k.p)}:null;}catch(e){return null;}}
/* 이 기기에 받아 둔 학생은 바로 엽니다. 파일 목록은 그 뒤에 확인하고, 그사이 새로 올라온 내용이 있으면 열어 둔 화면을 새 내용으로 바꿉니다 */
async function viewStudent(s){
 if(working||!s.password) return;
 var me=S, h=fileIn(dirCache.l,s.fid), n, b, c, k;
 busy(true); var wt=setTimeout(function(){if(S===me) say('학생 화면을 불러오고 있습니다.');},400); /* 바로 열리면 알리지 않습니다 */
 try{
  if(h&&(Date.now()-dirCache.t<15000||!(await isHere(h.sha)))) h=null; /* 방금 확인한 목록이 있거나 받아야 하는 파일이면 목록부터 맞춥니다(openStudent) */
  b=h?await openAt(s,h.sha):await openStudent(s);
  clearTimeout(wt); if(S!==me) return;
  k=await viewKey(s); if(S!==me) return;
  saveLocal(me); say(''); busy(false); H().preview(b,null,k);
 }catch(e){clearTimeout(wt); if(S===me){say(msgOf(e),true); busy(false);} return;}
 if(!h) return;
 try{
  n=fileIn(await dirList(),s.fid);
  if(n&&n.sha!==h.sha){c=await openAt(s,n.sha); k=await viewKey(s); if(S===me){H().preview(c,b,k); renderSoon();}} /* 벌써 관리자 화면으로 돌아왔으면 표만 고칩니다 */
 }catch(e){}
}
async function changeLevel(s,lv){
 if(working) return;
 if(!needToken()){renderTable();return;}
 busy(true);
 try{
  say('저장소 상태를 확인하고 있습니다.');
  var fresh=await adminFresh(), cur=fresh.students.filter(function(x){return x.fid===s.fid;})[0];
  if(!cur) throw new Error('명단에서 이미 빠져 있습니다. 새로 불러오기를 눌러 확인하십시오.');
  var changes=[], nm=cur.name, b=null, msg;
  if(lv==='GRAMMATIK'&&!cur.password) throw new Error('GRAMMATIK 탭은 학생 파일 안에 있어 비밀번호가 필요합니다. 먼저 이 학생의 비밀번호를 연결하십시오.');
  if(cur.password){ /* 학생 파일 안의 기본 레벨과 GRAMMATIK 탭도 함께 바꿉니다 */
   var buf=await fetchFile(s.fid);
   try{b=await openFile(s.fid,cur.password,buf);}catch(e){throw new Error('저장된 비밀번호로 학생 파일을 열지 못했습니다. 비밀번호를 다시 연결하십시오.');}
   nm=b.name;
   if(lv==='GRAMMATIK'){ /* 다른 레벨만 있어도 GRAMMATIK 탭을 만듭니다. 기존 레벨은 그대로 둡니다 */
    if(Array.isArray(b.grammatik)){say(nm+' 학생에게는 이미 GRAMMATIK 탭이 있습니다.');return;}
    b.grammatik=[];
    if(!b.level||b.level==='-') b.level='GRAMMATIK';
    msg=nm+' 학생에게 GRAMMATIK 탭을 만들었습니다. 레벨은 '+b.level+' 그대로입니다. 반영까지 1~2분 걸립니다.';
   }else{ /* 레벨만 바꾸고 GRAMMATIK 탭과 리포트는 그대로 둡니다 */
    b.level=lv;
    msg=nm+' 학생의 레벨을 '+lv+'(으)로 바꿨습니다.'+(Array.isArray(b.grammatik)?' GRAMMATIK 탭은 그대로 있습니다.':'')+' 반영까지 1~2분 걸립니다.';
   }
   cur.level=b.level; if(!isZ(b.level)){delete cur.exam;delete b.exam;}
   changes.push({path:'data/'+s.fid+'.bin',bytes:await encryptBundle(withPad(b),cur.password,s.fid)});
  }else{
   cur.level=lv; if(!isZ(lv)) delete cur.exam; msg=nm+' 학생의 레벨을 '+lv+'(으)로 바꿨습니다. 반영까지 1~2분 걸립니다.';
  }
  changes.push({path:'data/'+S.sid+'.bin',bytes:await encryptBundle(withPad(fresh),S.pw,S.sid)});
  await commitChanges(changes,'데이터 갱신');
  A=fresh; if(b) st[s.fid]={state:'ok',sum:summarize(b)};
  say(msg);
 }catch(e){say(msgOf(e),true);}
 finally{busy(false);renderTable();}
}
async function changeExam(s,ex){
 if(working) return;
 if(!needToken()){renderTable();return;}
 busy(true);
 try{
  say('저장소 상태를 확인하고 있습니다.');
  var fresh=await adminFresh(), cur=fresh.students.filter(function(x){return x.fid===s.fid;})[0];
  if(!cur) throw new Error('명단에서 이미 빠져 있습니다. 새로 불러오기를 눌러 확인하십시오.');
  var changes=[], nm=cur.name, b=null;
  if(ex) cur.exam=ex; else delete cur.exam;
  if(cur.password){ /* 학생 파일에도 시험 종류를 기록합니다 */
   var buf=await fetchFile(s.fid);
   try{b=await openFile(s.fid,cur.password,buf);}catch(e){throw new Error('저장된 비밀번호로 학생 파일을 열지 못했습니다. 비밀번호를 다시 연결하십시오.');}
   nm=b.name; if(ex) b.exam=ex; else delete b.exam;
   changes.push({path:'data/'+s.fid+'.bin',bytes:await encryptBundle(withPad(b),cur.password,s.fid)});
  }
  changes.push({path:'data/'+S.sid+'.bin',bytes:await encryptBundle(withPad(fresh),S.pw,S.sid)});
  await commitChanges(changes,'데이터 갱신');
  A=fresh; if(b) st[s.fid]={state:'ok',sum:summarize(b)};
  say(nm+' 학생의 시험 종류를 '+(ex||'미정')+'(으)로 바꿨습니다. 반영까지 1~2분 걸립니다.');
 }catch(e){say(msgOf(e),true);}
 finally{busy(false);renderTable();}
}
/* ===== 개인 수업 자료 (2027-01-01 선생님 요청) =====
   1:1 수업 학생에게 만든 자료(HTML 문서 하나)를 그 학생에게만 보여 줍니다. 「관리 → 개인 수업 자료」에서 올리면
     1. 자료를 무작위 열쇠로 잠가 einzel/{id}.bin으로 커밋하고(iv 12바이트 + AES-256-GCM 암호문, 인증 데이터는 id)
     2. 열쇠와 설명을 그 학생의 학습 저장 기록 soda-einzel에 적습니다(저장 서버 soda-sync의 /kv. 학생 파일의 키로 그 학생의 저장 토큰을 받습니다).
   학생의 기기는 이 기록을 학습 저장으로 받아 「내 수업」 맨 위에 「개인 수업」을 보입니다. 학생 파일은 바꾸지 않으므로 학생은 다시 로그인하지 않아도 됩니다.
   기록의 꼴은 index.html의 「개인 수업 자료」에, 자료를 여는 화면은 einzel/index.html에 있습니다. 같은 이름의 파일을 다시 올리면 그 자료를 바꿉니다.
   이름이나 제목에 「선생님용」이 있는 파일은 받지 않습니다(정답이 든 파일을 잘못 올리지 않게). */
var EZ=null, EZK='soda-einzel', EZMAX=3000000; /* EZ: 열어 둔 창 {s 학생, nm 이름, l 올린 자료(null이면 읽는 중), f 고른 파일, tok 학생의 저장 토큰, msg · err 안내} */
function ezName(n){return String(n||'').normalize('NFC').replace(/\.html?$/i,'').replace(/\s*\(\d+\)$/,'').trim();} /* 다시 내려받아 이름에 (1)이 붙어도 같은 자료로 봅니다 */
function ezKb(n){return n<1000000?Math.max(1,Math.round(n/1000))+'KB':(n/1000000).toFixed(1)+'MB';}
function ezDraw(){
 var z=EZ, f=z&&z.f, dis=working?' disabled':'', h, d;
 if(!z) return;
 if(NT().mode()!=='einzel'){if(z.msg) say(z.msg,z.err); return;} /* 창을 닫은 뒤에 끝났으면 화면 아래쪽 알림으로 */
 h='<p class="note nt-an">올린 자료는 <b>이 학생에게만</b> 보입니다. 학생이 「학습 진행하기」를 누르면 「내 수업」 맨 위에 「개인 수업」으로 나오고, 누르면 사이트 화면으로 열립니다.</p>';
 if(!z.l) h+=z.err?'':'<div class="nt-empty" role="status">학생의 기록을 읽고 있습니다.</div>';
 else{
  h+=z.l.length?'<ul class="ezl">'+z.l.slice().reverse().map(function(x){d=parseD(x.t); return '<li><span><b>'+esc(x.d||x.n||'개인 수업')+'</b>'+(d?'<i>'+fmtD(d)+'에 올림</i>':'')+'</span><a class="btn sm" href="einzel/?n='+esc(x.i)+'#'+esc(x.k)+'" target="_blank" rel="noopener">화면 보기</a><button type="button" class="btn sm dng" data-e="del" data-i="'+esc(x.i)+'"'+dis+'>내리기</button></li>';}).join('')+'</ul>'
   :'<div class="nt-empty" style="margin-bottom:12px">올린 자료가 없습니다.</div>';
  if(f) h+='<div class="nt-form"><h3>'+esc(f.name)+'</h3><p class="note">'+ezKb(f.n)+(z.l.some(function(x){return x.n===f.name;})?' · 이미 올린 같은 이름의 자료를 이 파일로 바꿉니다.':'')+'</p>'
   +'<label class="fl" for="ezd">버튼 아래에 나올 설명</label><input type="text" id="ezd" maxlength="80" autocomplete="off" value="'+esc(f.d)+'"'+dis+'>'
   +'<div class="nt-fb"><button type="button" class="btn main" data-e="up"'+dis+'>올리기</button><button type="button" class="btn" data-e="no"'+dis+'>취소</button></div></div>';
  else h+='<button type="button" class="btn main nt-new" data-e="pick"'+dis+'>자료 올리기</button><input type="file" id="ezf" accept=".html,.htm" hidden>';
 }
 if(z.msg) h+='<p class="ezm'+(z.err?' err':'')+'" role="status">'+esc(z.msg)+'</p>';
 z.bd.innerHTML=h;
}
function ezSay(z,m,err){z.msg=m||''; z.err=!!err; if(EZ===z) ezDraw();}
/* 그 학생의 학습 저장 기록 하나를 주고받습니다(관리자 자료의 syncItem과 같은 방법) */
async function ezKv(z,item){
 for(var i=0;;i++){
  if(!z.tok){
   await openStudent(z.s);
   try{z.tok=(await syncPost('/token',await viewKey(z.s))).tok;}
   catch(e){throw e&&e.status===401?new Error('이 학생의 파일이 방금 바뀌어 아직 확인되지 않습니다. 1~2분 뒤에 다시 하십시오.'):ezErr(e);}
  }
  try{return await syncPost('/kv',{tok:z.tok,now:Date.now(),since:2000000000,items:[item]});}
  catch(e){if(!e||e.status!==401||i) throw ezErr(e); z.tok='';}
 }
}
function ezErr(e){return e&&e.status?new Error('학습 저장 서버가 답하지 않습니다('+e.status+'). 잠시 뒤 다시 하십시오.'):e;}
async function ezRead(z){ /* 아주 오래된 시각(1)으로 보낸 빈 값은 서버가 받아들이지 않고 가지고 있는 값을 rej로 돌려줍니다 */
 var x=((await ezKv(z,{k:EZK,v:null,t:1})).rej||[]).filter(function(i){return i.k===EZK&&i.v;})[0], o=null;
 try{o=x&&JSON.parse(x.v);}catch(e){}
 return o&&Array.isArray(o.l)?o.l.filter(function(y){return y&&y.i&&y.k;}):[];
}
function ezWrite(z,l){return ezKv(z,{k:EZK,v:l.length?JSON.stringify({v:1,l:l}):null,t:Date.now()});}
async function ezFiles(){ /* 저장소의 einzel/ 폴더에 있는 파일 이름. 없는 파일을 지우려고 하면 커밋이 되지 않습니다 */
 return ((await ghRead('git/trees/'+GH.branch+':einzel')).tree||[]).map(function(x){return x.path;});
}
async function ezLock(html,key,id){
 var iv=randBytes(12), enc=new TextEncoder(), k=await crypto.subtle.importKey('raw',key,{name:'AES-GCM'},false,['encrypt']);
 var ct=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv:iv,additionalData:enc.encode(id)},k,enc.encode(html))), out=new Uint8Array(12+ct.length);
 out.set(iv,0); out.set(ct,12); return out;
}
async function openEinzel(s){
 if(working||!s.password||!NT()) return;
 var x=st[s.fid], z=EZ={s:s,nm:(x&&x.sum&&x.sum.name)||s.name,l:null,f:null,tok:'',msg:'',err:false,bd:null};
 NT().show({title:z.nm+' · 개인 수업 자료',mode:'einzel',render:function(bd){z.bd=bd; bd.onclick=onEinzel; bd.onchange=function(e){if(e.target.id==='ezf') ezPick(e.target.files[0]);}; bd.oninput=function(e){if(e.target.id==='ezd'&&z.f) z.f.d=e.target.value;}; ezDraw();}});
 try{z.l=await ezRead(z); ezSay(z);}catch(e){ezSay(z,msgOf(e),true);}
}
function onEinzel(e){
 var b=e.target.closest('[data-e]'), z=EZ, a=b&&b.dataset.e; if(!b||!z||working) return;
 if(a==='pick') $('#ezf').click();
 else if(a==='no'){z.f=null; ezSay(z);}
 else if(a==='up') ezSave(z,z.f,'');
 else if(a==='del'&&window.confirm(z.nm+' 학생의 「개인 수업」에서 이 자료를 내립니다.\n계속하시겠습니까?')) ezSave(z,null,b.dataset.i);
}
async function ezPick(f){
 var z=EZ, t, x, m, n; if(!f||!z) return;
 try{
  n=ezName(f.name);
  if(f.size>EZMAX) throw new Error('파일이 너무 큽니다('+ezKb(f.size)+'). 3MB까지만 올립니다.');
  t=await f.text(); x=new DOMParser().parseFromString(t,'text/html'); m=x.querySelector('meta[name="description"]');
  if(!/<(!doctype html|html|head|body)[\s>]/i.test(t)) throw new Error('HTML 파일이 아닙니다.');
  if(/선생님용/.test(n+' '+x.title)) throw new Error('선생님용 파일입니다. 정답이 들어 있으므로 학생에게 올리지 않습니다.');
  z.f={name:n,n:f.size,html:t,d:((m&&m.content)||x.title||n).trim().slice(0,80)}; ezSay(z);
 }catch(e){z.f=null; ezSay(z,msgOf(e),true);}
}
/* f: 올릴 파일(없으면 i 자료를 내림). 올릴 때는 파일을 먼저 커밋하고 기록을 고치고, 내릴 때는 기록을 먼저 고치고 파일을 지웁니다 */
async function ezSave(z,f,i){
 var l, raus, files, id, key;
 if(!token){ezSay(z,'GitHub 토큰이 필요합니다. 이 창을 닫고 관리자 화면 아래 「학생 관리 → GitHub 토큰」에 입력하십시오.',true); return;}
 busy(true); ezSay(z,'저장소 상태를 확인하고 있습니다.');
 try{
  l=await ezRead(z); files=await ezFiles();
  raus=l.filter(function(x){return f?x.n===f.name:x.i===i;}); l=l.filter(function(x){return raus.indexOf(x)<0;});
  raus=raus.map(function(x){return x.i+'.bin';}).filter(function(n){return files.indexOf(n)>=0;}).map(function(n){return {path:'einzel/'+n,del:true};});
  ezSay(z,f?'저장소에 올리고 있습니다.':'내리고 있습니다.');
  if(f){
   id=hex10(); key=randBytes(32);
   await ghCommit([{path:'einzel/'+id+'.bin',bytes:await ezLock(f.html,key,id)}].concat(raus),'데이터 갱신');
   l.push({i:id,k:b64(key).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,''),d:f.d.trim(),t:ymd(new Date()),n:f.name});
   await ezWrite(z,l);
  }else{
   await ezWrite(z,l); if(raus.length) await ghCommit(raus,'데이터 갱신');
  }
  z.l=l; z.f=null; z.err=false; z.msg=f?'올렸습니다. 1~2분 뒤부터 학생의 「내 수업」에서 열립니다. 학생이 다시 로그인하지 않아도 됩니다.':'자료를 내렸습니다.';
 }catch(e){z.msg=msgOf(e); z.err=true;}
 finally{busy(false); ezSay(z,z.msg,z.err);}
}
/* 휴강: 관리자 파일의 명단에만 적습니다(hold 휴강 시작일, 풀면 back 복귀일). 학생 파일은 바꾸지 않으므로 학생의 로그인과 화면은 그대로입니다 */
async function toggleHold(s){
 if(working) return;
 if(!needToken()){renderTable();return;}
 var on=!s.hold; /* 누른 버튼이 보여 준 상태의 반대로 바꿉니다 */
 busy(true);
 try{
  say('저장소 상태를 확인하고 있습니다.');
  var fresh=await adminFresh(); mergePending(fresh);
  var cur=fresh.students.filter(function(x){return x.fid===s.fid;})[0];
  if(!cur) throw new Error('명단에서 이미 빠져 있습니다. 새로 불러오기를 눌러 확인하십시오.');
  var nm=(st[s.fid]&&st[s.fid].sum&&st[s.fid].sum.name)||cur.name, d=ymd(new Date()), chg=false, same=false;
  if(on&&!cur.hold){cur.hold=d; chg=true;}
  else if(!on&&cur.hold){ /* 휴강을 정한 날 바로 풀면 잘못 누른 것으로 보고 복귀일을 남기지 않습니다(휴강 전 상태 그대로) */
   same=String(cur.hold)>=d; if(!same) cur.back=d;
   delete cur.hold; chg=true;
  }
  var save=chg||Object.keys(pending).length>0; /* 다른 기기에서 이미 같은 상태로 바꿨으면 올리지 않습니다 */
  if(save) await commitChanges([{path:'data/'+S.sid+'.bin',bytes:await encryptBundle(withPad(fresh),S.pw,S.sid)}],'데이터 갱신');
  A=fresh; if(save) pending={};
  say(!chg?nm+' 학생은 이미 '+(on?'휴강 중입니다.':'휴강 중이 아닙니다.'):on?nm+' 학생을 표 맨 아래 「휴강 중」으로 옮겼습니다.':nm+' 학생의 휴강을 해제했습니다. '+(same?'오늘 정한 휴강이라 VOKA 경과일은 휴강 전과 같게 셉니다.':'VOKA 경과일은 오늘부터 다시 셉니다.'));
 }catch(e){say(msgOf(e),true);}
 finally{busy(false);renderTable();}
}
async function removeStudent(s){
 if(working||!needToken()) return;
 var nm=(st[s.fid]&&st[s.fid].sum&&st[s.fid].sum.name)||s.name;
 if(!window.confirm(nm+' 학생을 뺍니다.\n학생 파일이 지워져 이 학생은 더 이상 로그인할 수 없고, 리포트는 이 화면에서 볼 수 없게 됩니다(GitHub 이력에는 암호화된 채로 남습니다).\n계속하시겠습니까?')) return;
 busy(true); $('#aout').innerHTML='';
 try{
  say('저장소 상태를 확인하고 있습니다.');
  var files=await listData(), has=files.some(function(f){return f.name===s.fid+'.bin';});
  var fresh=await adminFresh(), pos=-1, i;
  for(i=0;i<fresh.students.length;i++) if(fresh.students[i].fid===s.fid) pos=i;
  if(pos<0) throw new Error('명단에서 이미 빠져 있습니다. 새로 불러오기를 눌러 확인하십시오.');
  fresh.students.splice(pos,1);
  var changes=[];
  if(has){changes.push({path:'data/'+s.fid+'.bin',bytes:randBytes(decoySize())});fresh.decoys.push(s.fid);}
  changes.push({path:'data/'+S.sid+'.bin',bytes:await encryptBundle(withPad(fresh),S.pw,S.sid)});
  await commitChanges(changes,'데이터 갱신');
  A=fresh; delete st[s.fid]; delete shown[s.fid];
  say(nm+' 학생을 뺐습니다. 반영까지 1~2분 걸립니다.');
 }catch(e){say(msgOf(e),true);}
 finally{busy(false);renderTable();}
}

window.HAAdmin={open:open,close:close,notices:openNotices,
 busy:function(){if(working) say('저장하고 있습니다. 끝난 뒤에 다시 누르십시오.',true); return working;}}; /* 머리글의 「○○ 화면」: 저장하는 중에는 화면을 옮기지 않습니다 */
})();
