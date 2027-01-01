/* SODA-LERNPORTAL(학습 포탈) 수강 신청 화면(선생님용). 관리자 화면의 「수강 신청」 버튼을 누르면 admin.js가 이 파일을 받아 HAAnmeldung.open()을 부릅니다.

   하는 일
   - 학원 홈페이지의 수강 신청 페이지(https://www.sophiadeutsch.com/anmeldung.html)로 들어온 신청서(처음 신청 · 재등록)를 보고 관리합니다.
     상태와 메모, 내용 고치기, 직접 추가, 지우기, CSV, 시간표 집계와 학생 추가로 보내기
   - 전에 Microsoft Forms로 받은 신청 내역을 엑셀 파일(.xlsx)로 가져옵니다. 파일은 이 화면에서 읽고, 이미 넣은 응답은 다시 넣지 않습니다.
   - 신청 통계와 재등록 통계를 보여 줍니다. 서버가 준 목록으로 이 화면에서 계산합니다. 연도와 달은 처음 신청 · 재등록 모두 신청한 날이 아니라 수강할 달(mon)로 나눕니다.
   - 홈페이지에서 낸 가능 시간은 신청이 들어올 때 서버가 시간표 집계에 바로 올립니다(worker.js의 plans). 여기 있는 보내기 버튼은 그 밖의 신청과, 고친 뒤 다시 올릴 때 씁니다.

   자료와 관리자 확인
   - 자료는 수강 신청 서버(Cloudflare Worker soda-anmeldung, 코드는 anmeldung-server/worker.js)에 저장합니다. 이 저장소에는 신청자의 정보를 올리지 않습니다.
   - 관리자 파일(data/{sid}.bin)의 키를 서버의 /admin/token에 보내면 서버가 그 파일이 열리고 관리자 파일인지 확인한 뒤 13시간짜리 토큰을 줍니다(시간표 집계와 같은 방법).
   - 토큰과 자료는 이 화면의 메모리에만 두고 브라우저에 저장하지 않습니다.

   신청 한 건: {id, typ: neu 처음 신청 · wieder 재등록, at 신청 시각, mon 시작할 달 · 수강할 달, src: web 홈페이지 · forms Microsoft Forms · hand 직접 추가, name, d 적은 내용, st 상태, memo, anon 개인정보를 지운 시각, pl 1이면 서버가 가능 시간을 시간표 집계에 올림}
   d의 칸 이름과 고르는 값은 홈페이지(anmeldung.html)와 서버(worker.js의 SPEC)와 같게 씁니다. 고치면 세 곳을 함께 고칩니다. */
(function(root){
'use strict';
var W=typeof window==='undefined'?{}:window;
var API=String(W.SODA_ANM_API||'https://soda-anmeldung.windschlaf.workers.dev').replace(/\/+$/,'');
var DAYS=['월','화','수','목','금','토','일'], SPD=26, TOTAL=182, T0=540, DAY=86400000, KST=9*3600000, POLL=60000, KEEP_M=6;
var STS={neu:[['new','새 신청'],['talk','상담 중'],['wait','대기'],['done','등록'],['no','등록 안 함'],['cancel','등록 후 취소'],['','미분류']],
 wieder:[['new','확인 전'],['done','확인함'],['cancel','취소'],['','미분류']]};
var KURS=['문법 과정','정규 A2','정규 B1','정규 B2','정규 C1','정규','자격증 A2','자격증 B1','자격증 B2','자격증 C1','서울대 그룹','개인 2회','개인 4회','개인 8회','아비투어 8회','학업 코칭','TestDaF 대비반','DTZ 대비반','생활 회화반'];
/* 홈페이지 신청서에 보이는 이름이 저장한 값과 다른 과정. 화면에는 이 이름으로 보입니다 */
var KNAME={'정규':'정규(A2–C1)','정규 A2':'SODA A2','정규 B1':'SODA B1','정규 B2':'SODA B2','정규 C1':'SODA C1','자격증 C1':'telc C1 Hochschule','학업 코칭':'서울대 학습 코칭'};
function kurKo(k){return KNAME[k]||k;}
/* 강사가 온라인으로 하는 수업. 시간표 집계에서 저마다 한 반입니다 */
var TEACH=['TestDaF 대비반','DTZ 대비반','생활 회화반'];
/* 전에 받은 신청서에만 있는 과정. 새로 고르는 칸에는 넣지 않고, 그 신청을 볼 때와 찾을 때만 나옵니다. 여기에도 없는 이름(FUN 과정 등)은 적힌 그대로 둡니다 */
var OLDK=['그룹 주 2회','그룹 주 1회','그룹','주 2회','주 1회','개인 1회','개인 6회','개인','서울대 개인','특강'];
var LEVEL=['처음','A1','A2','B1','B2','C1','C2','모르겠음'], MODUS=['온라인','오프라인','병행','무관'], WEITER=['계속 수강','일시 휴학','종료'];
var ORDER={level:LEVEL,ziel:['A1','A2','B1','B2','C1','C2'],dauer:['처음','1–3개월','3–6개월','6–9개월','9–12개월','12–15개월','15–18개월','18–21개월','21–24개월','24개월 이상'],
 std:['1시간 미만','1–2시간','2–3시간','3–4시간','5시간 이상'],plan:['1개월','2개월','3개월','4개월','5개월','6개월 이상','최종 목표까지','모르겠음'],modus:MODUS};
/* 화면에 보이는 순서와 이름. 목록의 펼친 내용, CSV, 고치기에 함께 씁니다 */
var LABEL={tel:'휴대전화',kakao:'카카오톡 아이디',land:'사는 나라',fach:'전공',level:'지금 레벨',dauer:'공부한 기간',weg:'공부한 방법',wegT:'그 밖의 방법',buch:'공부한 방법과 교재',europ:'다른 유럽 언어 1년 이상',
 zweck:'공부하는 목적',zweckT:'그 밖의 목적',ziel:'목표 레벨',zert:'준비하는 자격증',zertT:'자격증 레벨과 취득 시기',weiter:'계속 수강 여부',kurs:'희망 과정',modus:'수강 방식',plan:'예상 수강 기간',std:'하루 평균 공부 시간',quelle:'학원을 알게 된 경로',quelleT:'그 밖의 경로',note:'전할 말'};
var SHOW={neu:['tel','kakao','land','fach','kurs','modus','level','dauer','weg','wegT','buch','europ','zweck','zweckT','ziel','zert','zertT','plan','std','quelle','quelleT','note'],
 wieder:['weiter','kurs','level','modus','tel','kakao','note']};

/* ---------- 작은 도구 ---------- */
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
function pad(n){return (n<10?'0':'')+n;}
function hm(m){return pad(Math.floor(m/60))+':'+pad(m%60);}
function nk(s){return String(s==null?'':s).normalize('NFC').replace(/\s+/g,'').toLowerCase();}       /* 이름 견주기: 띄어쓰기를 없앰 */
/* 한 신청에 두 사람을 함께 적은 이름(부부 등)은 사람마다 나눕니다. '김하나, 이두리' → ['김하나', '이두리'] */
function nks(s){var t=String(s==null?'':s).normalize('NFC').trim(), l=t.split(/\s*[,，·\/&]\s*|\s+/).filter(Boolean); return l.length>1&&l.every(function(x){return /^[가-힣]{2,4}[a-z0-9]?$/i.test(x)&&(x.length>2||l.length===2&&/[,，·\/&]/.test(t));})?l.map(nk):[nk(t)].filter(Boolean);}
function heads(l){return l.reduce(function(n,r){return n+(r.anon?r.d.np||1:Math.max(1,nks(r.name).length));},0);}
function digits(s){return String(s||'').replace(/\D/g,'').replace(/^82/,'0');}
function kst(t){return new Date(t+KST);}
function ymOf(t,add){var d=kst(t);return new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+(add||0),1)).toISOString().slice(0,7);}
function monAdd(m,n){return new Date(Date.UTC(+m.slice(0,4),+m.slice(5)-1+n,1)).toISOString().slice(0,7);}
/* 여러 해의 신청을 함께 보므로 날짜에는 늘 연도를 붙입니다 */
function monKo(m){return m.slice(0,4)+'년 '+(+m.slice(5))+'월';}
function dayKo(t){var d=kst(t);return d.getUTCFullYear()+'.'+(d.getUTCMonth()+1)+'.'+d.getUTCDate();}
function timeKo(t){var d=kst(t);return d.getUTCFullYear()+'년 '+(d.getUTCMonth()+1)+'월 '+d.getUTCDate()+'일 '+pad(d.getUTCHours())+':'+pad(d.getUTCMinutes());}
function fromHex(h){var b=new Uint8Array(TOTAL),i,j,v;h=String(h||'');if(h.length!==46) return b;for(i=0;i<46;i++){v=parseInt(h[i],16)||0;for(j=0;j<4;j++) if((v&(1<<j))&&i*4+j<TOTAL) b[i*4+j]=1;}return b;}
function toHex(b){var h='',i,j,v;for(i=0;i<TOTAL;i+=4){v=0;for(j=0;j<4;j++) if(b[i+j]) v|=1<<j;h+=v.toString(16);}return h;}
function cells(h){var b=fromHex(h),n=0,i;for(i=0;i<TOTAL;i++) n+=b[i];return n;}
function hoursKo(n){return (n%2?(n/2).toFixed(1):n/2)+'시간';}
function slotText(h){
 var b=fromHex(h);
 return DAYS.map(function(d,x){var out=[],s=-1,k,on;for(k=0;k<=SPD;k++){on=k<SPD&&b[x*SPD+k];if(on&&s<0)s=k;if(!on&&s>=0){out.push(hm(T0+30*s)+'–'+hm(T0+30*k));s=-1;}}return out.length?d+' '+out.join(', '):'';}).filter(Boolean).join(' · ');
}
/* 시간표 제출 코드(SP2-…, 예전 SP1-…) → {name, level, month, slots, mode, place, note}. 읽지 못하면 null (stundenplan.js의 decode와 같은 규칙) */
function spRead(code){
 try{
  var s=code.slice(4).replace(/-/g,'+').replace(/_/g,'/'); while(s.length%4) s+='=';
  var bin=atob(s), u=new Uint8Array(bin.length), i, b, o, q; for(i=0;i<bin.length;i++) u[i]=bin.charCodeAt(i);
  var p=new TextDecoder('utf-8',{fatal:true}).decode(u).split('\u001f'), v2=code.indexOf('SP2-')===0, hex=p[4]||'';
  if(p.length<5||!/^\d{4}-(0[1-9]|1[0-2])$/.test(p[2])||!/^[0-9a-f]+$/.test(hex)) return null;
  if(v2?hex.length!==46:hex.length!==23&&hex.length!==20) return null;
  if(v2) b=fromHex(hex);
  else{o=new Uint8Array(TOTAL); for(i=0;i<hex.length;i++) for(q=0;q<4;q++) if(parseInt(hex[i],16)&(1<<q)) o[i*4+q]=1; b=new Uint8Array(TOTAL); for(i=0;i<91;i++) if(o[i]){q=Math.floor(i/13)*SPD+(i%13)*2; b[q]=1; b[q+1]=1;}}
  hex=toHex(b); if(!cells(hex)) return null;
  return {name:p[0].trim(),level:p[1].trim(),month:p[2],note:String(p[3]||'').trim(),slots:hex,mode:p[5]||'그룹',place:p[6]||'무관'};
 }catch(e){return null;}
}
function spCode(x){
 var u=new TextEncoder().encode([x.name,x.level,x.month,String(x.note||'').replace(/[\r\n\u001f]+/g,' '),x.slots,x.mode,x.place].join('\u001f')), s='', i;
 for(i=0;i<u.length;i++) s+=String.fromCharCode(u[i]);
 return 'SP2-'+btoa(s).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
}
/* 신청 한 건 → 시간표 집계에 넣을 자료(서버 worker.js의 plansOf와 같은 규칙). 반마다 하나씩, 수업이 없는 학업 코칭은 뺍니다. 시간표 집계는 이름 · 반 · 달이 같으면 한 건으로 보므로,
   같은 반의 그룹 수업과 개인 수업을 함께 골랐으면 그룹 하나로 넣고 개인 수업은 전달 사항에 적습니다 */
function plansOf(r){
 var d=r.d||{}, lv={'처음':'문법','A1':'문법','모르겠음':'문법','C2':'C1'}[d.level]||(/^(A2|B1|B2|C1)$/.test(d.level||'')?d.level:'문법'), out={}, place=d.modus==='온라인'||d.modus==='오프라인'?d.modus:'무관';
 if(!d.slots||!cells(d.slots)||!r.name) return [];
 (d.kurs&&d.kurs.length?d.kurs:['정규']).forEach(function(k){
  var one=/^(개인|아비투어)|개인$/.test(k), own=TEACH.indexOf(k)>=0, l=k==='학업 코칭'?'':own?k:/^문법/.test(k)?'문법':/^정규 /.test(k)?k.slice(3).replace('C2','C1'):/^자격증 /.test(k)?k:lv, note=[];
  if(!l) return;
  if(k==='서울대 그룹'||one) note.push(k);
  if(out[l]){if(!one) out[l].mode='그룹'; out[l].ks=out[l].ks.concat(note); return;}
  out[l]={name:r.name,level:l,month:r.mon,ks:note,slots:d.slots,mode:one?'개인':'그룹',place:own?'온라인':place};
 });
 return Object.keys(out).map(function(k){var x=out[k]; x.note=x.ks.concat(d.modus==='병행'&&TEACH.indexOf(k)<0?['온라인 · 오프라인 병행']:[],d.note?[d.note]:[]).join(' · ').slice(0,400); delete x.ks; return x;});
}
/* 신청한 과정 → 학습 포탈의 레벨 · 반 */
function portalLevel(r){
 var k=(r.d.kurs||[])[0]||'', m=/^(정규|자격증) (A2|B1|B2|C1)$/.exec(k);
 if(m) return m[1]==='정규'?m[2]:'ZERTIFIKAT '+m[2]+(m[2]==='C1'?' HS':'');
 return /^서울대/.test(k)||k==='학업 코칭'?'SNU':/^(A2|B1|B2|C1)$/.test(r.d.level||'')&&!/^문법/.test(k)?r.d.level:'GRAMMATIK';
}

/* ---------- Microsoft Forms 엑셀 읽기 ---------- */
async function inflate(u){return new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());}
async function unzip(buf,want){
 var v=new DataView(buf), n=buf.byteLength, e=n-22, out={}, i, p, cnt, dec=new TextDecoder();
 while(e>=0&&v.getUint32(e,true)!==0x06054b50) e--; if(e<0) throw new Error('zip');
 cnt=v.getUint16(e+10,true); p=v.getUint32(e+16,true);
 for(i=0;i<cnt;i++){
  if(v.getUint32(p,true)!==0x02014b50) throw new Error('zip');
  var how=v.getUint16(p+10,true), size=v.getUint32(p+20,true), nl=v.getUint16(p+28,true), xl=v.getUint16(p+30,true), cl=v.getUint16(p+32,true), off=v.getUint32(p+42,true), name=dec.decode(new Uint8Array(buf,p+46,nl)), at, raw;
  if(want.test(name)){at=off+30+v.getUint16(off+26,true)+v.getUint16(off+28,true); raw=new Uint8Array(buf,at,size); out[name]=dec.decode(how===0?raw:await inflate(raw));}
  p+=46+nl+xl+cl;
 }
 return out;
}
function xmlText(s){return s.replace(/_x000D_/g,'').replace(/&#(x?)([0-9a-fA-F]+);/g,function(m,x,c){return String.fromCodePoint(parseInt(c,x?16:10));}).replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&apos;/g,"'").replace(/&amp;/g,'&');}
/* Forms가 만든 파일은 태그마다 앞에 x: 를 붙이고(<x:row>), Excel이 다시 저장한 파일은 붙이지 않습니다. 둘 다 읽도록 앞의 이름을 뗍니다 */
function bare(x){return x.replace(/<(\/?)[A-Za-z_][\w.-]*:/g,'<$1');}
function runs(x){var o='', m, re=/<t\b[^>]*?(?:\/>|>([\s\S]*?)<\/t>)/g; x=x.replace(/<rPh\b[\s\S]*?<\/rPh>/g,''); while((m=re.exec(x))) o+=m[1]||''; return xmlText(o);}
/* 엑셀 파일 → 줄의 목록(칸마다 글, 숫자는 수) */
async function sheetRows(buf){
 var f=await unzip(buf,/^xl\/(sharedStrings\.xml|worksheets\/sheet\d+\.xml)$/), ss=[], m, re=/<si\b[^>]*?(?:\/>|>([\s\S]*?)<\/si>)/g, x=bare(f['xl/sharedStrings.xml']||'');
 while((m=re.exec(x))) ss.push(runs(m[1]||''));
 var names=Object.keys(f).filter(function(k){return /sheet\d+\.xml$/.test(k);}).sort(function(a,b){return +/(\d+)\.xml/.exec(a)[1]-+/(\d+)\.xml/.exec(b)[1];}), rows=[], rr, cr, c;
 if(!names.length) throw new Error('sheet');
 x=bare(f[names[0]]); rr=/<row\b[^>]*?(?:\/>|>([\s\S]*?)<\/row>)/g;
 while((m=rr.exec(x))){
  var row=[], at=0; cr=/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g;
  while((c=cr.exec(m[1]||''))){
   var ref=/\br="([A-Z]+)\d+"/.exec(c[1]), t=(/\bt="(\w+)"/.exec(c[1])||[])[1], b=c[2]||'', val=(/<v\b[^>]*>([\s\S]*?)<\/v>/.exec(b)||[])[1], col=at, i;
   if(ref){col=0; for(i=0;i<ref[1].length;i++) col=col*26+ref[1].charCodeAt(i)-64; col--;}
   row[col]=t==='s'?ss[+val]||'':t==='inlineStr'?runs(b):t==='str'||t==='d'||t==='e'?xmlText(val||''):val===undefined?'':+val; at=col+1;
  }
  for(i=0;i<row.length;i++) if(row[i]===undefined) row[i]='';
  rows.push(row);
 }
 return rows;
}
/* 엑셀의 날짜(숫자 또는 글) → 그 시계의 'YYYY-MM-DDTHH:MM:SS' */
function wall(v){
 var m;
 if(typeof v==='number'&&v>30000) return new Date(Math.round((v-25569)*86400)*1000).toISOString().slice(0,19);
 v=String(v||'').trim();
 if((m=/^(\d{4})[-.\/ ]+(\d{1,2})[-.\/ ]+(\d{1,2})[T .]*(오전|오후|AM|PM)?\s*(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?/i.exec(v))) return iso(m[1],m[2],m[3],m[5],m[6],m[7],m[4]||m[8]);
 if((m=/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})[ ,]+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?/i.exec(v))) return iso(m[3].length===2?'20'+m[3]:m[3],m[1],m[2],m[4],m[5],m[6],m[7]);
 return '';
 function iso(y,mo,d,h,mi,s,ap){h=+h; if(/오후|PM/i.test(ap||'')&&h<12) h+=12; if(/오전|AM/i.test(ap||'')&&h===12) h=0; return y+'-'+pad(+mo)+'-'+pad(+d)+'T'+pad(h)+':'+mi+':'+(s||'00');}
}
/* 질문 제목 → 칸. 위에서부터 처음 맞는 것을 씁니다. 2022년부터 쓴 신청서와 재등록 신청서의 질문을 모두 읽습니다.
   kl 과정의 레벨(글), art 그룹 · 개인과 횟수, _로 시작하는 칸은 옮기지 않습니다 */
var HEADS=[[/^(id|아이디)$/i,'_id'],[/^(시작 시간|start time)/i,'_s'],[/^(완료 시간|completion time)/i,'_e'],[/^(전자 메일|이메일|email|마지막 수정|last modified|총점|퀴즈|total points|quiz|언어|language)/i,'_'],[/^(이름|name)$/i,'_n'],
 [/성함|이름/,'name'],[/수강 의사/,'_'],[/코드|시간표|수강 가능 시간|수강할 수 있는 시간/,'code'],[/카톡 아이디|카카오톡? ?아이디|카카오톡/,'kakao'],[/핸드폰|휴대|전화|연락처/,'tel'],[/거주/,'land'],[/자격증.*(레벨|일자|시기)/,'zertT'],[/자격증/,'zert'],
 [/계속 수강|재수강|재등록/,'weiter'],[/목적/,'zweck'],[/유럽어/,'europ'],[/과정의 레벨/,'kl'],[/목표/,'ziel'],[/경로|알게/,'quelle'],[/예상 수강 기간|수강 기간/,'plan'],[/하루/,'std'],[/교재/,'buch'],[/학습 방식|공부 방식|학습 방법/,'weg'],[/학습하신 기간|학습 기간|공부.*기간/,'dauer'],
 [/현재.*레벨|지금.*레벨|독일어 레벨|독일어 실력/,'level'],[/시작 시기|시작.*(언제|월)|등록 희망하는 월/,'start'],[/희망하시는 수강 방식/,'art'],[/희망.*강의|수강 유형|희망.*과정|수강 과정|강의/,'kurs'],[/수강 방식|수업 방식/,'modus'],[/전공/,'fach'],[/변경|건의|전달|하고 싶은 말|문의|요청/,'note']];
function one1(s){return String(s||'').replace(/[\s\u00a0]+/g,' ').trim();}
function headOf(t){t=one1(t); for(var i=0;i<HEADS.length;i++) if(HEADS[i][0].test(t)) return HEADS[i][1]; return '';}
function multi(s){return String(s||'').split(';').map(function(x){return x.trim();}).filter(Boolean);}
/* 여러 개를 고른 답(끝에 ;가 붙음)은 쉼표로 잇습니다 */
function plain(s){s=String(s||'').trim();return /;$/.test(s)?multi(s).join(', '):s;}
/* 고른 과정 하나(글) → {k: 과정 이름, ex: 글의 뜻을 다 옮겼는지}. per: 따로 물은 횟수('주 2회') */
function kursOne(x,per){
 var l=/(A1|A2|B1|B2|C1|C2)/.exec(x), rg=/(A1|A2|B1|B2|C1|C2)\s*[-–~]\s*(A1|A2|B1|B2|C1|C2)/.exec(x), one=/개인|1\s*:\s*1/.test(x), y=x+' '+(per||''), tot=/총\s*(\d+)\s*회/.exec(x), mo=/월\s*(\d+)\s*회/.exec(y), wk=/주\s*(\d+)\s*회/.exec(y), n=tot?+tot[1]:mo?+mo[1]:wk?wk[1]*4:0;
 function o(k,ex){return {k:k,ex:!!ex};}
 if(/코칭/.test(x)) return o('학업 코칭',1);
 if(/abitur|아비투어/i.test(x)) return o('아비투어 '+(n||8)+'회',1);
 if(/서울대|SNU/i.test(x)) return one?o('서울대 개인'):o('서울대 그룹',1);
 if(one) return o('개인'+(n?' '+n+'회':''),(n||x==='개인')&&!l);
 if(/자격증|시험 대비|Zertifikat/i.test(x)) return o('자격증'+(l?' '+l[1]:''),l);
 if(/문법|Grammatik/i.test(x)) return o('문법 과정',1);
 if(/TEST/.test(x)) return o('TEST 과정',x==='TEST 과정');
 if(rg) return rg[1]==='A1'?o('정규 A2'):o('정규',rg[1]==='A2'&&/B2|C/.test(rg[2]));
 if(l) return o('정규 '+l[1],!wk||wk[1]!=='1');
 if(/80분\s*\+\s*50분/.test(x)||/초급.*고급/.test(x)) return o('정규',!wk||wk[1]!=='1');
 if(/그룹/.test(x)) return o('그룹'+(wk?' 주 '+wk[1]+'회':''),wk||x==='그룹');
 return /^SODA/.test(x)?o('SODA 과정',x==='SODA 과정'):o(x,1);
}
/* 과정(s), 그룹 · 개인과 횟수를 따로 물은 답(art), 횟수만 따로 물은 답(per) → {l: 과정 이름들, ex} */
function kursOf(s,art,per){
 var out=[], ex=true, K=multi(s).filter(function(x){return !/^(온라인|오프라인)/.test(x);}), A=multi(art), O=A.filter(function(x){return /개인/.test(x);}), G=A.filter(function(x){return !/개인/.test(x);}), snu=K.some(function(x){return /서울대|SNU/i.test(x);});
 function add(o){if(!o.ex) ex=false; if(out.indexOf(o.k)<0) out.push(o.k);}
 if(!A.length||G.length) (K.length?K:G).forEach(function(x){add(kursOne(x,per));}); else if(K.length) ex=false;   /* 개인 수업만 골랐으면 과정은 글로 남깁니다 */
 O.forEach(function(x){add(kursOne((snu&&!/서울대/.test(x)?'서울대 ':'')+x,per));});
 return {l:out,ex:ex};
}
/* 레벨. 고르지 않고 직접 적은 답은 처음 나오는 레벨로 셉니다 → {v, ex} */
function levelOf(s){
 s=one1(s); var m=/^(처음|모르겠음|A1|A2|B1|B2|C1|C2)(?:\s*[-–]\s*[가-힣].*)?$/i.exec(s); if(m) return {v:m[1].toUpperCase(),ex:true};
 m=/(A1|A2|B1|B2|C1|C2)/i.exec(s); return {v:m?m[1].toUpperCase():/처음|입문/.test(s)?'처음':'모르겠음',ex:false};
}
var DASH=function(s){return String(s).replace(/\s*[~〜∼-]\s*/g,'–');};
var VAL={
 land:function(s){return /독일/.test(s)?'독일·스위스·오스트리아':/기타 유럽/.test(s)?'그 밖의 유럽':/기타 아시아/.test(s)?'그 밖의 아시아':s;},
 dauer:function(s){return DASH(s).replace(/개월–/,'–');}, plan:function(s){return s.replace(/(\d)\s+개월/,'$1개월');},
 std:function(s){var m=/^(?:(\d+)\s*시간|(30)\s*분|(\d+)\s*[~–-])/.exec(s), h=!m?-1:m[2]?0:+(m[1]||m[3]); return h<0?s:h<1?'1시간 미만':h<2?'1–2시간':h<3?'2–3시간':h<5?'3–4시간':'5시간 이상';},
 modus:function(s){var on=/온라인/.test(s), off=/오프라인/.test(s); return /무관|상관/.test(s)?'무관':/병행|\+/.test(s)?'병행':on&&off?'무관':on?'온라인':off?'오프라인':s;},
 quelle:function(s){return /지도/.test(s)?'네이버 지도':/검색/.test(s)?'네이버·구글 검색':/thread|스레드|쓰레드/i.test(s)?'스레드':/lehrwerk/i.test(s)?'SODA Lehrwerk':/인스타/.test(s)?'인스타그램':/지인|소개/.test(s)?'지인 소개':/블로그/.test(s)?'블로그':/홈페이지/.test(s)?'홈페이지':s;},
 weiter:function(s){return /휴학|쉬/.test(s)?'일시 휴학':/^(예|네|yes)/i.test(s)||/계속/.test(s)?'계속 수강':/아니|no/i.test(s)?'종료':s;}
};
/* 여러 개를 고르는 질문의 답(띄어쓰기를 뺀 글) → 지금 쓰는 이름. 예전 이름도 함께 넣었습니다 */
var ZW={'유학':'유학','어학자격증':'어학 자격증','자격증':'어학 자격증','학업(국내)':'학업(국내)','학업':'학업(국내)','교환학생':'교환학생','워킹홀리데이':'워킹홀리데이','이민':'이민','업무':'업무','취미':'취미'},
 WG={'독학':'독학','과외':'과외','국내어학원':'국내 어학원','학원':'국내 어학원','온라인녹화강의':'온라인 녹화 강의','온라인':'온라인 녹화 강의','학교':'학교','독일어권국가거주및현지어학원':'독일어권 거주·현지 어학원'},
 ZT={'dsh':'DSH','goethezertifikat':'Goethe-Zertifikat','telc':'telc','testdaf':'TestDaF','dtz':'DTZ','flex':'FLEX','snult':'SNULT'};
/* v → [지금 쓰는 이름들, 직접 적은 글들] */
function pick(v,map){
 var a=[], b=[]; multi(v).forEach(function(x){var k=map[x.toLowerCase().replace(/[\s-]/g,'')]; if(k){if(a.indexOf(k)<0) a.push(k);} else if(x!=='기타'&&!/^(없음|없습니다|[.\-]+)$/.test(x)) b.push(x); else if(x==='기타') a.push('기타');});
 if(b.length&&a.indexOf('기타')<0&&!(b.length===1&&/^모르겠/.test(b[0]))) a.push('기타'); return [a,b.join(', ')];
}
var ACK=/^(네|넵|넹|예|확인|확인 ?(했|하였)습니다|알겠습니다|네,? ?알겠습니다|감사합니다)[\s.!~^]*$/, SPC=/SP[12]-[A-Za-z0-9_-]+/g, QL=['네이버·구글 검색','네이버 지도','인스타그램','스레드','SODA Lehrwerk','지인 소개','블로그','홈페이지'];
/* 엑셀 한 파일 → {typ, mon, rows, unknown}. name: 파일 이름(어느 달의 재등록인지 제목에서도 찾습니다), off: 파일의 시각에 더할 시간(한국 시각이면 0, 세계 표준시면 9) */
function readForms(rows,name,off){
 var hd=(rows[0]||[]).map(one1), map=hd.map(headOf), has=function(k){return map.indexOf(k)>=0;}, typ=has('weiter')&&!has('ziel')?'wieder':has('kurs')||has('ziel')||has('kakao')||has('tel')?'neu':'', out=[], m0='', unknown=[];
 if(!typ||!has('_e')&&!has('_s')) throw new Error('form');
 if(typ==='wieder'){var hh=/(\d{1,2})\s*월/.exec(hd[map.indexOf('weiter')])||/(\d{1,2})\s*월/.exec(String(name||'').normalize('NFC')); m0=hh?pad(+hh[1]):'';}
 rows.slice(1).forEach(function(r){
  var w=wall(r[map.indexOf('_e')])||wall(r[map.indexOf('_s')]), d={}, q=[], raw={}, at, mon, id=r[map.indexOf('_id')], nm='', start='', codes=[], o;
  if(!w) return; if(off) w=new Date(Date.parse(w+'Z')+off*3600000).toISOString().slice(0,19); at=Date.parse(w+'Z')-KST;
  hd.forEach(function(h,i){
   var k=map[i], v=String(r[i]===undefined||r[i]===null?'':r[i]).replace(/\r/g,'').trim(), l; if(!v||k[0]==='_') return;
   if(!k){if(ACK.test(v)) return; q.push([h,plain(v)]); if(unknown.indexOf(h)<0) unknown.push(h); return;}
   if(k==='name'){nm=nm||one1(v);return;} if(k==='start'){start=v;return;}
   if(k==='code'||k==='note'){v=v.replace(SPC,function(c){codes.push(c);return '';}).trim(); if(!v||k==='code'&&(ACK.test(v)||/^[.\-]+$/.test(v))) return; if(k==='note') d.note=v; else q.push(['수강 가능 시간에 적은 답',v]); return;}
   if(k==='tel'){d.tel=/^\d{9,10}$/.test(v)?'0'+v:v;return;}                       /* 엑셀이 숫자로 바꿔 앞의 0이 빠진 번호 */
   if(k==='modus'&&/^주\s*\d+\s*회$/.test(v)) k='per';
   if(k==='kurs'||k==='art'||k==='per'){raw[k]=[h,v]; if(k==='kurs'){l=multi(v).filter(function(x){return /^(온라인|오프라인)/.test(x);}); if(l.length) d.modus=VAL.modus(l.join(';'));} return;}
   if(k==='kl'){q.push([h,v]);return;}
   if(k==='level'||k==='ziel'){o=levelOf(v); d[k]=o.v; if(!o.ex) q.push([h,v]); return;}
   if(k==='zweck'||k==='weg'){l=pick(v,k==='zweck'?ZW:WG); if(l[0].length) d[k]=l[0]; if(l[1]) d[k+'T']=l[1]; return;}
   if(k==='zert'){l=pick(v,ZT); if(l[0].length) d.zert=l[0]; if(l[1]) d.zertT=l[1]+(d.zertT?' · '+d.zertT:''); return;}
   if(k==='zertT'){d.zertT=(d.zertT?d.zertT+' · ':'')+v;return;}
   d[k]=VAL[k]?VAL[k](v):v;
  });
  o=kursOf((raw.kurs||[])[1],(raw.art||[])[1],(raw.per||[])[1]); if(o.l.length) d.kurs=o.l; if(!o.ex) q.unshift(raw.kurs?[raw.kurs[0],plain(raw.kurs[1])]:[raw.art[0],plain(raw.art[1])]); if(raw.per&&!o.l.length) d.kurs=[one1(raw.per[1]).replace(/주\s*(\d+)\s*회/,'주 $1회')];   /* 2023년 12월~2024년 7월의 재등록 신청서는 횟수만 물었습니다 */
  if(!nm) nm=one1(r[map.indexOf('_n')]); if(!nm||/^anonymous$/i.test(nm)) nm='이름 없음';
  if(d.quelle&&QL.indexOf(d.quelle)<0){d.quelleT=d.quelle;d.quelle='기타';}
  codes.forEach(function(c){var x=spRead(c); if(x&&!d.slots){d.slots=x.slots; if(typ==='wieder'&&!d.level&&/^(A2|B1|B2|C1)$/.test(x.level)) d.level=x.level;} if(!x) q.push(['읽지 못한 시간표 코드',c]);});
  mon=ymOf(at);
  if(typ==='wieder'&&m0){mon=mon.slice(0,4)+'-'+m0; if(mon<ymOf(at,-3)) mon=(+mon.slice(0,4)+1)+'-'+m0; else if(mon>ymOf(at,6)) mon=(+mon.slice(0,4)-1)+'-'+m0;}
  else if(typ==='wieder'||/다음/.test(start)) mon=ymOf(at,1);
  if(q.length) d.q=q;
  id=String(id===undefined?'':id);
  out.push({typ:typ,at:at,mon:mon,src:'forms',ref:'forms:'+typ+':'+(typ==='wieder'?mon:'')+':'+id+':'+w,no:id,name:nm.slice(0,40),st:typ==='wieder'?'done':'',d:d});
 });
 return {typ:typ,mon:typ==='wieder'&&out.length?out[0].mon:'',rows:out,unknown:unknown};
}
/* 파일 하나를 읽고 이미 넣은 응답을 가려냅니다. old: 이미 있는 신청.
   엑셀 파일의 시각은 파일을 만든 방법에 따라 한국 시각이거나 9시간 늦은 세계 표준시입니다. 응답 번호가 같은 신청이 이미 있으면 그 시각과 견주어 어느 쪽인지 정하고, 없으면 한국 시각으로 봅니다.
   이름은 견주지 않습니다(개인정보를 지운 신청도 알아보기 위해). 처음 신청은 양식마다 번호가 겹치지만 시각까지 같을 수는 없습니다 */
function readNew(rows,name,old){
 var x=readForms(rows,name), by={}, n0=0, n9=0, H9=9*3600000;
 function near(r,d){return (by[r.typ+r.no]||[]).some(function(t){return Math.abs(t-r.at-d)<3000;});}
 function put(typ,no,at){(by[typ+no]=by[typ+no]||[]).push(at);}
 old.forEach(function(r){var m=/^forms:(neu|wieder):[^:]*:(\d+):/.exec(r.ref||''); if(m) put(m[1],m[2],r.at);});
 x.rows.forEach(function(r){if(near(r,0)) n0++; if(near(r,H9)) n9++;});
 if(n9>n0) x=readForms(rows,name,9);
 x.fresh=x.rows.filter(function(r){if(near(r,0)) return false; put(r.typ,r.no,r.at); return true;});
 return x;
}

/* ---------- 통계 셈 ---------- */
function who(r){var t=digits(r.d.tel);return t.length>=9?'t'+t.slice(-8):'n'+nk(r.name);}
/* 같은 사람이 60일 안에 다시 낸 처음 신청은 마지막 것만 셉니다. 돌려주는 값: 다시 내서 빼는 신청의 id 표 */
function repeats(list){
 var by={}, out={};
 list.filter(function(r){return r.typ==='neu'&&!r.anon;}).sort(function(a,b){return a.at-b.at;}).forEach(function(r){var k=who(r), p=by[k]; if(p&&r.at-p.at<60*DAY) out[p.id]=r.id; by[k]=r;});
 /* 같은 달의 재등록을 두 번 낸 학생도 마지막 것만 셉니다 */
 by={}; list.filter(function(r){return r.typ==='wieder'&&!r.anon;}).sort(function(a,b){return a.at-b.at;}).forEach(function(r){var k=r.mon+'|'+nks(r.name).sort().join('+'); if(by[k]) out[by[k].id]=r.id; by[k]=r;});
 return out;
}
function tally(list,key){
 var by={}, n=0;
 list.forEach(function(r){var v=r.d[key], l=Array.isArray(v)?v:v?[v]:[]; if(l.length) n++; l.forEach(function(x){var o=by[x]||(by[x]={k:x,n:0,done:0}); o.n++; if(r.st==='done') o.done++;});});
 var L=Object.keys(by).map(function(k){return by[k];}), od=ORDER[key];
 L.sort(function(a,b){if(od){var i=od.indexOf(a.k),j=od.indexOf(b.k);return (i<0?99:i)-(j<0?99:j);} var e=function(x){return /^(기타|없음|그 밖)/.test(x.k)?1:0;}; return e(a)-e(b)||b.n-a.n||(a.k<b.k?-1:1);});
 return {list:L,n:n};
}
function monthsBetween(a,z){var out=[],m=a,i=0;while(m<=z&&i++<120){out.push(m);m=monAdd(m,1);}return out;}

var LOGIC={spRead:spRead,spCode:spCode,plansOf:plansOf,portalLevel:portalLevel,sheetRows:sheetRows,readForms:readForms,readNew:readNew,headOf:headOf,kursOf:kursOf,nks:nks,heads:heads,wall:wall,repeats:repeats,tally:tally,cells:cells,slotText:slotText,toHex:toHex,fromHex:fromHex,monthsBetween:monthsBetween,monAdd:monAdd,ymOf:ymOf};
if(typeof document==='undefined'){if(typeof module!=='undefined') module.exports=LOGIC; else root.HAAnmeldungLogic=LOGIC; return;}
if(window.HAAnmeldung) return;                                                   /* 파일을 두 번 받아도 먼저 연 화면을 그대로 씁니다 */
/* ---------- 화면의 상태 ---------- */
var C=null, R={}, rev=-1, tok='', loaded=false, ST={k:'load',at:0}, V=null, shownOn=false, pushed=false, openNo=0, styled=false, timer=0, fails=0, busyN=0, wait=false;
var REP={}, WN={}, RO={};                                                        /* 다시 낸 신청, 재등록 신청서의 이름 → 마지막 달, 학습 포탈 명단의 이름 */
/* yr: 처음 신청에서 고른 연도(시작할 해), wm: 재등록에서 고른 달(2026-12) 또는 한 해(2026), range: 통계에서 고른 연도나 기간 */
function freshView(){return {tab:'neu',yr:'전체',q:'',st:'전체',mon:'전체',kurs:'전체',wm:'',wf:'전체',open:{},edit:'',n:60,range:'all',heat:'neu',imp:null,old:false};}
function H(){return window.HA;}
function $(s){var a=H().app;return a?a.querySelector(s):null;}
function list(typ){return Object.keys(R).map(function(k){return R[k];}).filter(function(r){return r.typ===typ;}).sort(function(a,b){return b.at-a.at||(a.id<b.id?1:-1);});}
function stKo(r){var l=STS[r.typ],i;for(i=0;i<l.length;i++) if(l[i][0]===r.st) return l[i][1];return '미분류';}
function isReg(r){return r.st==='done'||r.st==='cancel';}
function prep(){ /* 자료가 바뀔 때마다 한 번 */
 REP=repeats(Object.keys(R).map(function(k){return R[k];})); WN={}; RO={};
 list('wieder').forEach(function(r){nks(r.name).forEach(function(n){if(!WN[n]||WN[n]<r.mon) WN[n]=r.mon;});});
 (C&&C.students?C.students():[]).forEach(function(s){RO[nk(s.name)]=s;});
}
/* 등록한 학생으로 보이는 까닭. 같은 이름만 보므로 제안으로만 씁니다 */
function known(r){var l=nks(r.name); return l.some(function(n){return WN[n]&&WN[n]>=r.mon;})?'재등록 신청서에 같은 이름이 있음':l.some(function(n){return RO[n];})?'학습 포탈 명단에 같은 이름이 있음':'';}
/* 보관 기간(개인정보 처리방침): 등록하지 않으면 신청일부터 6개월, 등록하면 수강이 끝난 날부터 6개월 */
function expired(r){
 if(r.anon) return false;
 var l=nks(r.name), now=Date.now(), last; if(l.some(function(n){return RO[n];})) return false;
 if(r.typ==='neu'&&!isReg(r)&&!known(r)) return monEnd(ymOf(r.at,KEEP_M),r.at)<now;
 last=l.map(function(n){return WN[n]||'';}).concat(r.mon).sort().pop(); return monEnd(monAdd(last,KEEP_M+1))<now;
}
function monEnd(m,at){return at?Date.UTC(+m.slice(0,4),+m.slice(5)-1,kst(at).getUTCDate())-KST:Date.UTC(+m.slice(0,4),+m.slice(5)-1,1)-KST;}

/* ---------- 서버 ---------- */
function b64(u){var s='',i;for(i=0;i<u.length;i++) s+=String.fromCharCode(u[i]);return btoa(s);}
async function post(path,body){
 var ctl=window.AbortController?new AbortController():null, to=setTimeout(function(){if(ctl) ctl.abort();},25000), r, j=null;
 try{
  r=await fetch(API+path,{method:'POST',headers:{'Content-Type':'text/plain'},body:JSON.stringify(body),credentials:'omit',cache:'no-store',signal:ctl?ctl.signal:undefined});
  try{j=await r.json();}catch(e){}
  return {st:r.status,j:j};
 }finally{clearTimeout(to);}
}
/* 지금 게시된 관리자 파일의 키(stundenplan.js의 currentKey와 같음): 로그인한 뒤 관리자 파일이 새로 저장되면 로그인 때의 키로는 열리지 않습니다 */
async function currentKey(me){
 var r=await fetch('data/'+me.sid+'.bin?v='+Date.now().toString(36),{cache:'no-store'}); if(!r.ok) throw new Error('file'+r.status);
 var salt=new Uint8Array(await r.arrayBuffer()).slice(0,16), km=await crypto.subtle.importKey('raw',new TextEncoder().encode(me.pw.trim().normalize('NFKC')),'PBKDF2',false,['deriveBits']);
 return new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',salt:salt,iterations:600000,hash:'SHA-256'},km,256));
}
async function getTok(me){
 var r=await post('/admin/token',{sid:me.sid,k:b64(me.kb)}), e;
 if(r.st===401){me.kb=await currentKey(me); r=await post('/admin/token',{sid:me.sid,k:b64(me.kb)});}
 if(r.st===200&&r.j&&r.j.tok){tok=r.j.tok;return;}
 e=new Error('token'+r.st); e.auth=r.st===401||r.st===403||r.st===404; throw e;
}
async function call(me,path,body){
 var i,r,e;
 for(i=0;i<2;i++){
  if(!tok) await getTok(me);
  r=await post(path,Object.assign({tok:tok},body));
  if(r.st!==401) break; tok='';
 }
 if(r.st===200&&r.j&&r.j.ok) return r.j;
 e=new Error('anm'+r.st); e.st=r.st; e.code=r.j&&r.j.error; throw e;
}
async function count(o){try{return (await call({sid:o.sid,pw:o.pw,kb:o.kb},'/admin/count',{})).n;}catch(e){return null;}} /* 관리자 화면 버튼의 숫자 */
function put(x){if(typeof x.d==='string') try{x.d=JSON.parse(x.d)||{};}catch(e){x.d={};} R[x.id]=x;} /* 서버는 적은 내용을 JSON 글로 줍니다 */
function later(ms){clearTimeout(timer); timer=setTimeout(pull,ms);}
async function pull(){
 clearTimeout(timer); var me=C, r, all, r0; if(!me) return;
 if(busyN){later(1500);return;}
 try{
  r=await call(me,'/admin/list',loaded?{rev:rev}:{}); if(C!==me) return;
  if(!r.same){
   all=r.rows; r0=r.rev;
   while(r.more){r=await call(me,'/admin/list',{off:all.length}); if(C!==me) return; all=all.concat(r.rows);}
   if(busyN){later(500);return;}
   R={}; all.forEach(put); rev=r0;
  }
  var first=!loaded; loaded=true; fails=0; ST={k:'ok',at:Date.now()};
  if(!r.same||first){prep(); draw();} else drawState();
  if(shownOn&&document.visibilityState!=='hidden') later(POLL);
 }catch(e){
  if(C!==me) return; fails++; ST={k:e&&e.auth?'auth':'net',at:ST.at}; drawState(); later(Math.min(60000,2500*Math.pow(2,Math.min(fails,5))));
 }
}
/* 바꾸기 한 번. 끝나면 서버가 돌려준 줄로 바꾸고 다시 그립니다. quiet: 그리지 않음(메모) */
async function change(path,body,quiet){
 var me=C, r; busyN++; ST.k='save'; drawState();
 try{
  r=await call(me,path,body); if(C!==me) return null;
  (r.rows||[]).forEach(put); (r.ids||[]).forEach(function(id){delete R[id];});
  if(r.rev===rev+1) rev=r.rev; ST={k:'ok',at:Date.now()}; prep();                /* 그사이 다른 변경이 있었으면 다음 확인 때 다시 받습니다 */
  if(quiet) drawState(); else draw();
  return r;
 }catch(e){
  if(C===me){ST={k:e&&e.auth?'auth':'net',at:ST.at}; if(quiet) drawState(); else draw(); toast(e&&e.st===400?'서버가 받지 않는 값입니다. 적은 내용을 확인하십시오.':'저장하지 못했습니다. 인터넷 연결을 확인하고 다시 하십시오.');}
  return null;
 }finally{busyN--; if(C===me&&shownOn) later(POLL);}
}

/* ---------- 바꾸기 ---------- */
var tt=0;
function toast(msg,back,label){ /* back: 되돌리는 함수 */
 var t=document.getElementById('anm-t'); if(t) t.remove();
 t=document.createElement('div'); t.id='anm-t'; t.className='anm-t'; t.setAttribute('role','status'); t.innerHTML='<span>'+esc(msg)+'</span>'+(back?'<button type="button">'+(label||'되돌리기')+'</button>':'');
 if(back) t.querySelector('button').addEventListener('click',function(){t.remove(); back();});
 document.body.appendChild(t); clearTimeout(tt); tt=setTimeout(function(){t.remove();},back?9000:3500);
}
async function setSt(ids,st,msg){
 var old={}, r; ids=ids.filter(function(i){return R[i]&&R[i].st!==st;}); if(!ids.length) return;
 ids.forEach(function(i){(old[R[i].st]=old[R[i].st]||[]).push(i); R[i].st=st;}); prep(); draw();
 for(var i=0;i<ids.length;i+=400){r=await change('/admin/set',{ids:ids.slice(i,i+400),set:{st:st}}); if(!r){Object.keys(old).forEach(function(s){old[s].forEach(function(id){if(R[id]) R[id].st=s;});}); prep(); draw(); return;}}
 toast(msg||(ids.length===1?(R[ids[0]].name||'이 신청')+'의 상태를 「'+stKo(R[ids[0]])+'」으로 바꿨습니다.':ids.length+'건의 상태를 바꿨습니다.').replace(/「(.*?)」으로/,function(m,x){return '「'+x+'」'+ro(x);}),async function(){
  for(var s in old) await change('/admin/set',{ids:old[s],set:{st:s}}); toast('되돌렸습니다.');
 });
}
function ro(w){var c=w.charCodeAt(w.length-1)-0xac00, j=c>=0&&c<11172?c%28:0;return j&&j!==8?'으로':'로';}   /* 조사: 받침이 있으면 「으로」 */
async function drop(ids){
 var old=[], n=0, r, part;
 for(;n<ids.length;n+=400){part=ids.slice(n,n+400); r=part.map(function(i){return JSON.parse(JSON.stringify(R[i]));}); if(!(await change('/admin/del',{ids:part}))) break; old=old.concat(r);}
 if(!old.length) return;
 toast(old.length===1?(old[0].name||'신청')+' 신청을 지웠습니다.':old.length+'건을 지웠습니다.',async function(){for(var i=0;i<old.length;i+=50) await change('/admin/add',{rows:old.slice(i,i+50)}); toast('되돌렸습니다.');});
}
/* 달마다 「계속 수강」으로 답한 학생의 이름 */
function staysOf(){var o={}; list('wieder').forEach(function(r){if(!REP[r.id]&&r.d.weiter==='계속 수강') nks(r.name).forEach(function(n){(o[r.mon]=o[r.mon]||{})[n]=1;});}); return o;}
/* 개인정보를 지웁니다. 이름으로 세는 통계(사람 수, 다음 달에도 계속 수강한 비율)가 달라지지 않게 신청마다 수 두 개를 세어 함께 보냅니다(서버의 nums).
   같은 사람이 다시 내서 통계에 세지 않는 신청은 남길 것이 없어 통째로 지웁니다 */
async function strip(L){
 var on=staysOf(), num={}, two=L.filter(function(r){return REP[r.id];}).map(function(r){return r.id;}), ids=[], i, p, part;
 L.forEach(function(r){
  if(REP[r.id]) return; var P=nks(r.name), m=on[r.mon]||{}, x=on[monAdd(r.mon,1)]||{}; ids.push(r.id);
  if(r.typ==='neu') P=r.st==='done'?P.filter(function(n){return !m[n];}):[]; /* 그달 재등록 신청서에도 이름이 있으면 그쪽에서 셉니다 */
  num[r.id]=[r.typ==='neu'?P.length:Math.max(1,P.length),r.typ==='neu'||r.d.weiter==='계속 수강'?P.filter(function(n){return x[n];}).length:0];
 });
 for(i=0;i<ids.length;i+=200){part=ids.slice(i,i+200); p={}; part.forEach(function(k){p[k]=num[k];}); if(!(await change('/admin/anon',{ids:part,num:p}))) return;}
 if(two.length&&!(await change('/admin/del',{ids:two}))) return;
 toast(L.length+'건에서 개인정보를 지웠습니다. 통계에는 그대로 셉니다.');
}
var mt=0, mId='';
function memoLater(t){clearTimeout(mt); mId=t.dataset.memo; mt=setTimeout(function(){memoSave(t);},900);}
async function memoSave(t){
 clearTimeout(mt); mt=0; var id=t.dataset.memo, r=R[id], v=t.value.trim(); if(!r||r.memo===v) return;
 r.memo=v; var ok=await change('/admin/set',{ids:[id],set:{memo:v}},true), s=t.parentNode.querySelector('small'); if(s) s.textContent=ok?'저장했습니다':'저장하지 못했습니다';
}

/* ---------- 목록 ---------- */
function yM(r){return r.mon.slice(0,4);}                                        /* 신청을 넣는 연도: 신청한 날이 아니라 수강을 시작할 달 */
function inYr(r){return V.yr==='전체'||yM(r)===V.yr;}
function neuList(any){ /* any: 고른 연도와 상관없이 */
 var q=nk(V.q), qd=digits(V.q), g=V.yr==='전체'?4:7;                          /* 전체는 시작할 해, 한 해는 시작할 달이 늦은 것부터, 그 안에서는 나중에 낸 것부터 */
 return list('neu').sort(function(a,b){var x=a.mon.slice(0,g), y=b.mon.slice(0,g); return x<y?1:x>y?-1:b.at-a.at;}).filter(function(r){
  var d=r.d;
  if(!any&&!inYr(r)) return false; if(V.st!=='전체'&&r.st!==V.st) return false; if(V.mon!=='전체'&&r.mon!==V.mon) return false; if(V.kurs!=='전체'&&(d.kurs||[]).indexOf(V.kurs)<0) return false;
  if(q&&nk([r.name,d.kakao,d.fach,d.buch,d.note,r.memo].join(' ')).indexOf(q)<0&&!(qd.length>=3&&digits(d.tel).indexOf(qd)>=0)) return false;
  return true;
 });
}
function wMonths(){var cur=ymOf(Date.now()), o={}; o[cur]=1; o[monAdd(cur,1)]=1; list('wieder').forEach(function(r){o[r.mon]=1;}); return Object.keys(o).sort();}
function wYear(){return V.wm.length===4;}
function wmKo(){return wYear()?V.wm+'년':monKo(V.wm);}
function wList(all){
 var l=list('wieder').filter(function(r){return (wYear()?r.mon.slice(0,4)===V.wm:r.mon===V.wm)&&(all||V.wf==='전체'||(V.wf==='new'?r.st==='new':r.d.weiter===V.wf));});
 return wYear()?l.sort(function(a,b){return a.mon<b.mon?1:a.mon>b.mon?-1:b.at-a.at;}):l;
}
/* 화면 위쪽의 고르는 줄. 연도는 처음 신청 · 재등록 · 통계에서 같은 자리에 둡니다. l: [[값, 이름, 수]…] */
function line(t,h){return '<div class="anm-fl"><span>'+t+'</span>'+h+'</div>';}
function btns(cls,attr,l,cur,name){return '<div class="'+cls+'" role="group" aria-label="'+name+'">'+l.map(function(x){return '<button type="button" data-'+attr+'="'+x[0]+'" aria-pressed="'+(x[0]===cur)+'">'+x[1]+(x[2]?'<small>'+x[2]+'</small>':'')+'</button>';}).join('')+'</div>';}
function yearLine(attr,l,cur){return line('연도',btns('anm-yr',attr,l,cur,'연도'));}
/* 목록을 연도나 달로 나누는 제목. key: 신청 → 묶음(2026 또는 2026-12), sub: 묶음의 신청들 → 제목 옆의 수, suf: 제목 뒤에 붙이는 말 */
function heading(L,key,sub,suf){
 var by={}, last=''; L.forEach(function(r){var k=key(r); (by[k]=by[k]||[]).push(r);});
 return function(r){var k=key(r); if(k===last) return ''; last=k; return '<h2 class="anm-y">'+(k.length===4?k+'년':monKo(k))+(suf||'')+'<small>'+sub(by[k])+'</small></h2>';};
}
function chip(attr,v,txt,n,on){return '<button type="button" class="anm-c" data-'+attr+'="'+esc(v)+'" aria-pressed="'+!!on+'">'+esc(txt)+(n===undefined?'':'<small>'+n+'</small>')+'</button>';}
function opt(l,cur){return l.map(function(x){var v=Array.isArray(x)?x[0]:x, t=Array.isArray(x)?x[1]:x;return '<option value="'+esc(v)+'"'+(v===cur?' selected':'')+'>'+esc(t)+'</option>';}).join('');}
function stSelect(r){
 if(r.anon) return '<span class="anm-an">개인정보 지움</span>';
 var l=STS[r.typ].filter(function(x){return x[0]||!r.st;});
 return '<select class="anm-s s-'+(r.st||'x')+'" data-st="'+r.id+'" aria-label="'+esc(r.name)+' 상태">'+opt(l,r.st)+'</select>';
}
function kursKo(r){var k=r.d.kurs||[];return k.map(kurKo).join(', ');}
function rowHtml(r){
 var d=r.d, o=!!V.open[r.id], n=cells(d.slots), w=r.typ==='wieder', rp=REP[r.id], h, sub=[dayKo(r.at)];
 if(rp) sub.push('다시 냄'); if(r.src==='hand') sub.push('직접 추가');
 h='<div class="anm-r'+(w?' w':'')+(r.st==='new'?' nw':'')+(rp?' rp':'')+'" data-id="'+r.id+'"><button type="button" class="nm" data-a="open" aria-expanded="'+o+'"><b>'+esc(r.name||'(이름 지움)')+'</b><small>'+esc(sub.join(' · '))+'</small></button>';
 if(w) h+='<span class="wt '+({'계속 수강':'y','일시 휴학':'p','종료':'e'}[d.weiter]||'')+'">'+esc(d.weiter||'')+'</span><span class="ku">'+esc(kursKo(r))+'</span><span class="mo">'+esc(d.modus||'')+'</span><span class="hr">'+(n?hoursKo(n):'')+'</span><span class="no">'+esc((r.memo?'메모: '+r.memo:d.note||'').replace(/\s+/g,' '))+'</span>';
 else h+='<span class="ku">'+esc(kursKo(r))+'</span><span class="lv">'+esc([d.level,d.ziel].filter(Boolean).join(' → '))+'</span><span class="mn">'+esc(monKo(r.mon).replace(/^20/,''))+'</span><span class="mo">'+esc(d.modus||'')+'</span><span class="hr">'+(n?hoursKo(n):'')+'</span>';
 h+='<span class="ss">'+stSelect(r)+'</span><button type="button" class="ch" data-a="open" aria-label="'+esc(r.name)+' 내용 '+(o?'닫기':'보기')+'" aria-expanded="'+o+'"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button></div>';
 return h+(o?(V.edit===r.id?formHtml(r):moreHtml(r)):'');
}
function gridHtml(hex){
 var b=fromHex(hex), h='<div class="anm-g" role="img" aria-label="수강 가능 시간: '+esc(slotText(hex))+'"><i></i>', k, d;
 for(k=0;k<SPD;k+=2) h+='<span>'+(9+k/2)+'</span>';
 for(d=0;d<7;d++){h+='<b>'+DAYS[d]+'</b>'; for(k=0;k<SPD;k++) h+='<i class="'+(b[d*SPD+k]?'on':'')+(k%2?'':' o')+'"></i>';}
 return h+'</div>';
}
function moreHtml(r){
 var d=r.d, h='<div class="anm-x" data-x="'+r.id+'">', kn=!r.anon&&r.typ==='neu'&&!isReg(r)?known(r):'', oth, tel=digits(d.tel);
 function row(l,v){return v?'<div><dt>'+esc(l)+'</dt><dd>'+esc(v)+'</dd></div>':'';}
 if(REP[r.id]&&R[REP[r.id]]) h+='<p class="anm-n">같은 사람이 '+dayKo(R[REP[r.id]].at)+'에 다시 냈습니다. 통계에서는 나중 것만 셉니다.</p>';
 if(kn) h+='<p class="anm-n">'+esc(kn)+' <button type="button" class="btn sm" data-a="reg">「등록」으로 바꾸기</button></p>';
 if(!r.anon&&(d.tel||d.kakao)) h+='<div class="anm-ct">'+(d.tel?'<div><span>휴대전화 <b>'+esc(d.tel)+'</b></span><button type="button" class="btn sm" data-a="cp" data-t="'+esc(d.tel)+'">복사</button>'+(tel?'<a class="btn sm ph" href="tel:'+esc(/^\+/.test(d.tel.trim())?'+'+d.tel.replace(/\D/g,''):tel)+'">전화</a><a class="btn sm ph" href="sms:'+esc(tel)+'">문자</a>':'')+'</div>':'')
  +(d.kakao?'<div><span>카카오톡 <b>'+esc(d.kakao)+'</b></span><button type="button" class="btn sm" data-a="cp" data-t="'+esc(d.kakao)+'">복사</button></div>':'')+'</div>';
 h+='<dl>'+row(r.typ==='neu'?'시작할 달':'수강할 달',monKo(r.mon))+SHOW[r.typ].filter(function(k){return k!=='tel'&&k!=='kakao';}).map(function(k){var v=d[k];return row(k==='kurs'&&r.typ==='wieder'?'수강 과정':k==='buch'&&d.weg?'공부한 교재':LABEL[k],Array.isArray(v)?(k==='kurs'?kursKo(r):v.join(', ')):v);}).join('')
  +(d.q||[]).map(function(x){return row(x[0],x[1]);}).join('')+row('신청 시각',timeKo(r.at)+(r.src==='forms'?' · Microsoft Forms':r.src==='web'?' · 홈페이지':' · 직접 추가'))+'</dl>';
 if(d.slots) h+='<h3>수강 가능 시간 <small>일주일에 '+hoursKo(cells(d.slots))+'</small></h3>'+gridHtml(d.slots)+'<p class="anm-st">'+esc(slotText(d.slots))+'</p>'+(r.pl===1?'<p class="anm-n">시간표 집계에 자동으로 올렸습니다.</p>':'');
 if(!r.anon){
  h+='<label class="anm-me">메모 <small></small><textarea data-memo="'+r.id+'" maxlength="3000" rows="2" placeholder="상담 내용이나 할 일을 적습니다. 저절로 저장됩니다">'+esc(r.memo)+'</textarea></label>';
  oth=plansOf(r).length;
  h+='<div class="anm-ac">'+(oth?'<button type="button" class="btn sm" data-a="plan">시간표 집계로 '+(r.pl===1?'다시 ':'')+'보내기</button>':'')+(r.typ==='neu'&&!nks(r.name).some(function(n){return RO[n];})?'<button type="button" class="btn sm" data-a="stu">학습 포탈 학생으로 추가</button>':'')
   +'<button type="button" class="btn sm" data-a="edit">내용 고치기</button><button type="button" class="btn sm dng" data-a="del">지우기</button></div>';
 }
 return h+'</div>';
}
/* 고치기와 직접 추가에 함께 쓰는 칸 */
function formHtml(r){
 var add=!r.id, d=r.d, w=r.typ==='wieder', cur=ymOf(Date.now()), ms=monthsBetween(monAdd([r.mon,cur].sort()[0],0),monAdd([r.mon,cur].sort()[1],4));
 function f(l,x,c){return '<div'+(c?' class="'+c+'"':'')+'><label>'+l+x+'</label></div>';}
 return '<form class="anm-x anm-fm" data-x="'+(r.id||'')+'" novalidate>'+(add?'<h3>신청 직접 추가</h3><div class="anm-rw">'+chip('ft','neu','처음 신청',undefined,!w)+chip('ft','wieder','재등록',undefined,w)+'</div>':'')
  +'<div class="fg">'+f('이름','<input name="name" type="text" maxlength="40" autocomplete="off" value="'+esc(r.name)+'">')+f(w?'수강할 달':'시작할 달','<select name="mon">'+opt(ms.map(function(m){return [m,monKo(m)];}),r.mon)+'</select>')
  +(w?f('계속 수강 여부','<select name="weiter">'+opt(WEITER,d.weiter||'계속 수강')+'</select>'):'')
  +f('휴대전화','<input name="tel" type="text" maxlength="40" autocomplete="off" value="'+esc(d.tel)+'">')+f('카카오톡 아이디','<input name="kakao" type="text" maxlength="60" autocomplete="off" value="'+esc(d.kakao)+'">')
  +f('지금 레벨','<select name="level">'+opt([['','선택 안 함']].concat(LEVEL),d.level||'')+'</select>')+f('수강 방식','<select name="modus">'+opt([['','선택 안 함']].concat(MODUS),d.modus||'')+'</select>')
  +(w?'':f('학원을 알게 된 경로','<select name="quelle">'+opt([['','선택 안 함'],'네이버·구글 검색','네이버 지도','인스타그램','스레드','SODA Lehrwerk','지인 소개','블로그','홈페이지','기타'],d.quelle||'')+'</select>'))
  +'<fieldset class="w"><legend>'+(w?'수강 과정':'희망 과정')+'</legend><div class="anm-rw">'+KURS.filter(function(k){return k!=='정규'||(d.kurs||[]).indexOf('정규')>=0;}).concat((d.kurs||[]).filter(function(k){return KURS.indexOf(k)<0;})).map(function(k){return '<label class="kc"><input type="checkbox" name="kurs" value="'+esc(k)+'"'+((d.kurs||[]).indexOf(k)>=0?' checked':'')+'><span>'+esc(kurKo(k))+'</span></label>';}).join('')+'</div></fieldset>'
  +f('전할 말','<textarea name="note" rows="2" maxlength="1000">'+esc(d.note)+'</textarea>','w')+'</div>'
  +'<div class="anm-ac"><button type="submit" class="btn sm main">'+(add?'추가':'저장')+'</button><button type="button" class="btn sm" data-a="nof">취소</button></div></form>';
}
async function formSave(fm){
 var v=function(n){var e=fm.elements[n];return e?e.value.trim():undefined;}, id=fm.dataset.x, d={}, r, name=v('name');
 if(!name){toast('이름을 입력하십시오.'); fm.elements.name.focus(); return;}
 ['tel','kakao','level','modus','weiter','quelle','note'].forEach(function(k){if(fm.elements[k]) d[k]=v(k);});
 d.kurs=Array.prototype.filter.call(fm.querySelectorAll('[name=kurs]'),function(x){return x.checked;}).map(function(x){return x.value;});
 if(id){V.edit=''; r=await change('/admin/set',{ids:[id],set:{name:name,mon:v('mon'),d:d}}); if(!r){V.edit=id;return;} toast(name+' 신청을 고쳤습니다.'); return;}
 r=await change('/admin/add',{rows:[{typ:V.add.typ,at:Date.now()-1000,mon:v('mon'),src:'hand',name:name,st:'new',d:d}]}); if(!r||!r.rows.length) return;
 V.add=null; V.tab=r.rows[0].typ; V.yr='전체'; V.st='전체'; V.mon='전체'; V.kurs='전체'; V.q=''; V.wf='전체'; if(V.tab==='wieder') V.wm=r.rows[0].mon; V.open[r.rows[0].id]=1; draw(); toast(name+' 신청을 추가했습니다.');
}

/* ---------- 그리기 ---------- */
function drawState(){
 var s=$('#anm-st'), w=$('#anm-w'), t; if(!s) return; t=kst(ST.at);
 s.textContent=ST.k==='ok'?pad(t.getUTCHours())+':'+pad(t.getUTCMinutes())+'에 확인함':ST.k==='save'?'저장하고 있습니다':ST.k==='load'?'서버에서 불러오고 있습니다':'서버에 연결하지 못했습니다';
 w.textContent=ST.k==='net'?'수강 신청 서버에 연결하지 못했습니다. 연결되면 저절로 다시 불러옵니다.':ST.k==='auth'?'서버가 관리자 로그인을 확인하지 못했습니다. 방금 관리자 화면에서 학생 정보를 저장했다면 1~2분 뒤 저절로 다시 확인합니다. 계속되면 로그아웃한 뒤 다시 로그인하십시오.':'';
}
function draw(){
 if(!shownOn||!V) return; drawState(); if(!loaded) return;
 var ae=document.activeElement, box=$('#anm'); if(ae&&box&&box.contains(ae)&&/^(TEXTAREA|INPUT)$/.test(ae.tagName)&&ae.type!=='checkbox'&&ae.id!=='anm-q'){wait=true;return;} /* 글을 쓰는 중이면 다 쓴 뒤에 다시 그립니다 */
 wait=false; var nw={neu:0,wieder:0}; Object.keys(R).forEach(function(k){if(R[k].st==='new') nw[R[k].typ]++;});
 if(!V.wm){var ms=list('wieder').map(function(r){return r.mon;}).sort(), nx=monAdd(ymOf(Date.now()),1); V.wm=ms.length?ms.pop():nx;}
 $('#anm-tb').innerHTML=[['neu','처음 신청'],['wieder','재등록'],['stat','통계']].map(function(x){return '<button type="button" role="tab" data-tab="'+x[0]+'" aria-selected="'+(V.tab===x[0])+'">'+x[1]+(nw[x[0]]?'<b aria-label="새 신청 '+nw[x[0]]+'건">'+nw[x[0]]+'</b>':'')+'</button>';}).join('');
 $('#anm-ld').hidden=true;
 $('#anm-i').innerHTML=(V.imp?impHtml():'')+(V.add?'<section class="card">'+formHtml(V.add)+'</section>':'');
 if(V.tab==='neu') drawNeu(); else if(V.tab==='wieder') drawWieder(); else drawStat();
}
function drawNeu(){
 var all=list('neu'), yc={}, n={}, ms={}, ks={}, h, L, x, kn;
 all.forEach(function(r){var y=yM(r); yc[y]=(yc[y]||0)+1;}); if(!yc[V.yr]) V.yr='전체';
 L=all.filter(inYr); x=L.filter(function(r){return !r.st&&!r.anon;}); kn=x.filter(function(r){return known(r);});
 L.forEach(function(r){n[r.st]=(n[r.st]||0)+1; ms[r.mon]=1; (r.d.kurs||[]).forEach(function(k){ks[k]=1;});});
 if(!ms[V.mon]) V.mon='전체'; if(!ks[V.kurs]) V.kurs='전체';
 h='<section class="card anm-f">'+(all.length?yearLine('yr',[['전체','전체',all.length+'건']].concat(Object.keys(yc).sort().reverse().map(function(y){return [y,y+'년',yc[y]+'건'];})),V.yr):'')
  +line('상태','<div class="anm-rw" role="group" aria-label="상태">'+chip('fst','전체','전체',L.length,V.st==='전체')+STS.neu.filter(function(s){return n[s[0]]||s[0]===V.st||s[0]==='new'||s[0]==='done';}).map(function(s){return chip('fst',s[0]||'-',s[1],n[s[0]]||0,V.st===s[0]);}).join('')+'</div>')
  +'<div class="anm-fr"><input type="search" id="anm-q" placeholder="이름, 전화번호, 카카오톡 아이디, 메모 찾기" aria-label="신청 찾기" value="'+esc(V.q)+'"><label>시작할 달 <select data-f="mon"><option>전체</option>'+opt(Object.keys(ms).sort().reverse().map(function(m){return [m,monKo(m)];}),V.mon)+'</select></label>'
  +'<label>과정 <select data-f="kurs"><option>전체</option>'+opt(KURS.concat(OLDK).filter(function(k){return ks[k];}).concat(Object.keys(ks).filter(function(k){return KURS.concat(OLDK).indexOf(k)<0;}).sort()).map(function(k){return [k,kurKo(k)];}),V.kurs)+'</select></label></div>'
  +(kn.length?'<p class="anm-n">'+(V.yr==='전체'?'':V.yr+'년 ')+'미분류 '+x.length+'건 가운데 '+kn.length+'건은 재등록 신청서나 학습 포탈 명단에 같은 이름이 있습니다. <button type="button" class="btn sm" data-a="regall">'+kn.length+'건을 「등록」으로 바꾸기</button></p>':'')+'</section>';
 $('#anm-b').innerHTML=h+'<section class="card anm-l" id="anm-l"></section>'+oldHtml(); drawRows();
}
function drawRows(){
 var el=$('#anm-l'), L=neuList(), all=list('neu').length, hd, oth; if(!el) return;
 /* 전체를 볼 때는 시작할 해로, 한 해를 볼 때는 시작할 달로 나눕니다 */
 hd=heading(L,V.yr==='전체'?yM:function(r){return r.mon;},function(l){var g=l.filter(isReg).length;return l.length+'건'+(g?' · 등록 '+g+'건':'');},' 시작');
 oth=L.length||V.yr==='전체'?0:neuList(true).length;
 el.innerHTML=L.length?'<div class="anm-r hd" aria-hidden="true"><span>이름 · 신청일</span><span>희망 과정</span><span>지금 → 목표</span><span>시작</span><span>방식</span><span>가능 시간</span><span>상태</span><span></span></div>'+L.slice(0,V.n).map(function(r){return hd(r)+rowHtml(r);}).join('')
   +(L.length>V.n?'<button type="button" class="btn full anm-mo" data-a="more">'+(L.length-V.n)+'건 더 보기</button>':'')
   +'<div class="anm-ft"><span>'+L.length+'건</span><button type="button" class="btn sm" data-a="csv">CSV 내려받기</button><label class="bk">보이는 '+L.length+'건의 상태를 <select data-bulk><option value="?">고르기</option>'+opt(STS.neu.map(function(s){return [s[0]||'-',s[1]];}),'?')+'</select></label></div>'
  :'<div class="anm-e">'+(oth?V.yr+'년에는 이 조건에 맞는 신청이 없습니다. 다른 해에 '+oth+'건이 있습니다.<br><button type="button" class="btn sm" data-yr="전체">전체 연도에서 보기</button>':all?'이 조건에 맞는 신청이 없습니다.':'아직 받은 신청이 없습니다.<br>홈페이지 「수강 신청」 페이지로 신청서가 들어오면 여기에 나옵니다. 전에 Microsoft Forms로 받은 신청은 위의 「엑셀 가져오기」로 넣습니다.')+'</div>';
}
function drawWieder(){
 var L=wList(true), S=wList(), by={}, yn={}, cnt={}, h, cur=ymOf(Date.now()), y=V.wm.slice(0,4), one=!wYear(), M=wMonths(), My=M.filter(function(m){return m.slice(0,4)===y;}), nw=L.filter(function(r){return r.st==='new';}), pl=one?L.filter(function(r){return r.d.weiter==='계속 수강'&&!REP[r.id]&&r.pl!==1&&plansOf(r).length;}):[], miss=[], an={}, nw0={}, hd, sum=0;
 list('wieder').forEach(function(r){var v=r.mon.slice(0,4); yn[v]=(yn[v]||0)+1; if(!REP[r.id]) by[r.mon]=(by[r.mon]||0)+heads([r]);});
 L.forEach(function(r){var n=one?REP[r.id]?0:heads([r]):1; cnt[r.d.weiter]=(cnt[r.d.weiter]||0)+n; sum+=n; nks(r.name).forEach(function(x){an[x]=1;});}); /* 한 달을 볼 때는 사람 수, 한 해를 볼 때는 신청 수 */
 if(one&&V.wm>=cur&&C.students){
  list('neu').forEach(function(r){if(r.mon===V.wm) nks(r.name).forEach(function(n){nw0[n]=1;});});
  miss=C.students().filter(function(s){return !s.hold&&!an[nk(s.name)]&&!nw0[nk(s.name)];});
 }
 h='<section class="card anm-f">'+yearLine('wy',Object.keys(M.reduce(function(o,m){o[m.slice(0,4)]=1;return o;},{})).sort().reverse().map(function(v){return [v,v+'년',(yn[v]||0)+'건'];}),y)
  +line('달',btns('anm-mon','wm',(My.length>1?[[y,'전체',(yn[y]||0)+'건']]:[]).concat(My.map(function(m){return [m,(+m.slice(5))+'월',(by[m]||0)+'명'];})),V.wm,'수강할 달'))
  +line('답','<div class="anm-rw" role="group" aria-label="답">'+chip('wf','전체','전체',sum,V.wf==='전체')+WEITER.map(function(w){return chip('wf',w,w,cnt[w]||0,V.wf===w);}).join('')+(nw.length?chip('wf','new','확인 전',nw.length,V.wf==='new'):'')+'</div>')
  +(pl.length||nw.length?'<div class="anm-rw">'+(pl.length?'<button type="button" class="btn sm" data-a="planall">'+pl.length+'명의 가능 시간을 시간표 집계로 보내기</button>':'')+(nw.length?'<button type="button" class="btn sm" data-a="seen">'+nw.length+'건을 모두 「확인함」으로 바꾸기</button>':'')+'</div>':'')+'</section>';
 if(miss.length) h+='<section class="card anm-ms"><h2>'+monKo(V.wm)+' 재등록에 아직 답하지 않은 학생 '+miss.length+'명</h2><p>'+miss.map(function(s){return '<span>'+esc(s.name)+(s.level?' <small>'+esc(lvKo(s.level))+'</small>':'')+'</span>';}).join('')+'</p><p class="note">학습 포탈 학생 명단에서 휴강 중인 학생과 '+monKo(V.wm)+'에 답한 학생을 뺀 것입니다. 신청서에 적은 이름이 명단과 다르면 답했어도 여기에 나옵니다.</p><button type="button" class="btn sm" data-a="miss">이름 복사</button></section>';
 /* 한 해를 볼 때는 수강할 달로 나눕니다 */
 hd=one?function(){return '';}:heading(S,function(r){return r.mon;},function(l){
  l=l.filter(function(r){return !REP[r.id];}); return heads(l)+'명'+(V.wf==='전체'?WEITER.map(function(w){var n=heads(l.filter(function(r){return r.d.weiter===w;}));return n?' · '+w+' '+n+'명':'';}).join(''):'');});
 h+='<section class="card anm-l" id="anm-l">'+(S.length?'<div class="anm-r w hd" aria-hidden="true"><span>이름 · 답한 날</span><span>답</span><span>과정</span><span>방식</span><span>가능 시간</span><span>전할 말 · 메모</span><span>상태</span><span></span></div>'+S.map(function(r){return hd(r)+rowHtml(r);}).join('')+'<div class="anm-ft"><span>'+S.length+'건</span><button type="button" class="btn sm" data-a="csv">CSV 내려받기</button></div>':'<div class="anm-e">'+(L.length?'이 조건에 맞는 재등록 신청이 없습니다.':wmKo()+' 재등록 신청이 아직 없습니다.')+'</div>')+'</section>';
 V.miss=miss; $('#anm-b').innerHTML=h+oldHtml();
}
function lvKo(l){return ({GRAMMATIK:'문법',SNU:'서울대'})[l]||String(l||'').replace('ZERTIFIKAT','자격증').replace(' HS','');}
/* 처음 신청과 재등록을 함께 다룹니다. 한쪽만 지우면 이름으로 견줄 수 없어 통계가 달라집니다 */
function oldList(){return list('neu').concat(list('wieder')).filter(expired);}
function oldN(L){var n=L.filter(function(r){return r.typ==='neu';}).length, w=L.length-n; return L.length+'건'+(n&&w?'(처음 신청 '+n+'건, 재등록 '+w+'건)':'');}
function oldHtml(){
 var L=oldList(); if(!L.length) return '';
 return '<section class="card anm-old"><h2>보관 기간이 지난 신청 '+oldN(L)+'</h2><p>개인정보 처리방침에 적은 보관 기간(등록하지 않으면 신청일부터, 등록하면 수강이 끝난 날부터 6개월)이 지났습니다. 「개인정보만 지우기」는 이름, 연락처, 적은 글, 가능 시간, 메모를 지우고 과정과 경로처럼 통계에 쓰는 답만 남깁니다.</p>'
  +(V.old?'<p class="ls">'+L.map(function(r){return '<span>'+esc(r.name)+' <small>'+(r.typ==='neu'?dayKo(r.at)+(r.st?' · '+stKo(r):''):monKo(r.mon)+' 재등록')+'</small></span>';}).join('')+'</p>':'')
  +'<div class="anm-ac"><button type="button" class="btn sm" data-a="old">'+(V.old?'명단 닫기':'명단 보기')+'</button><button type="button" class="btn sm" data-a="strip">개인정보만 지우기</button><button type="button" class="btn sm dng" data-a="dropold">신청 지우기</button></div></section>';
}

/* ---------- 엑셀 가져오기 ---------- */
async function readFiles(files){
 var out=[], i, f, x, old=Object.keys(R).map(function(k){return R[k];});
 V.imp={busy:'파일을 읽고 있습니다.',files:[]}; draw();
 for(i=0;i<files.length;i++){
  f=files[i];
  try{
   if(!/\.xlsx$/i.test(f.name)) throw new Error('ext');
   x=readNew(await sheetRows(await f.arrayBuffer()),f.name,old); x.name=f.name; old=old.concat(x.fresh); out.push(x);
  }catch(e){out.push({name:f.name,err:e&&e.message==='ext'?'엑셀 파일(.xlsx)이 아닙니다.':e&&e.message==='form'?'수강신청서나 재등록 신청서의 질문을 찾지 못했습니다.':'파일을 읽지 못했습니다.',rows:[],fresh:[]});}
 }
 if(V){V.imp={files:out}; draw();}
}
function at1(f){return Math.max.apply(null,f.rows.map(function(r){return r.at;}));}
function hhmm(t){var d=kst(t);return pad(d.getUTCHours())+':'+pad(d.getUTCMinutes());}
function impHtml(){
 var I=V.imp, n=0; if(I.busy) return '<section class="card anm-im"><h2>Microsoft Forms 엑셀 가져오기</h2><p role="status">'+esc(I.busy)+'</p></section>';
 I.files.forEach(function(f){n+=f.fresh.length;});
 return '<section class="card anm-im"><h2>Microsoft Forms 엑셀 가져오기</h2>'+(I.files.length?'<table><thead><tr><th>파일</th><th>종류</th><th>응답</th><th>새로 넣을 것</th></tr></thead><tbody>'+I.files.map(function(f){
   return '<tr><td>'+esc(f.name.normalize('NFC'))+(f.unknown&&f.unknown.length?'<small>모르는 질문 '+f.unknown.length+'개는 신청 내용에 질문과 답을 그대로 넣습니다: '+esc(f.unknown.join(' / '))+'</small>':'')+'</td>'+(f.err?'<td colspan="3" class="bad">'+esc(f.err)+'</td>':'<td>'+(f.typ==='neu'?'처음 신청':monKo(f.mon||ymOf(Date.now()))+' 재등록')+'</td><td>'+f.rows.length+'건'+(f.rows.length?'<small>마지막 응답 '+esc(dayKo(at1(f))+' '+hhmm(at1(f)))+'</small>':'')+'</td><td>'+f.fresh.length+'건'+(f.rows.length>f.fresh.length?'<small>이미 있는 응답 '+(f.rows.length-f.fresh.length)+'건</small>':'')+'</td>')+'</tr>';}).join('')+'</tbody></table>'
  :'<p>Microsoft Forms에서 양식의 「응답 보기」를 열고 「Excel에서 결과 열기」 옆의 화살표를 눌러 「복사본 다운로드」로 받은 파일을 고르십시오. 여러 달의 파일을 한꺼번에 골라도 됩니다. 이미 넣은 응답은 다시 넣지 않습니다.</p>')
  +'<div class="anm-ac">'+(n?'<button type="button" class="btn sm main" data-a="impgo">'+n+'건 가져오기</button>':'')+'<button type="button" class="btn sm" data-a="pick">'+(I.files.length?'다른 파일 고르기':'파일 고르기')+'</button><button type="button" class="btn sm" data-a="impno">닫기</button></div></section>';
}
async function impGo(){
 var rows=[], i, r, done=0; V.imp.files.forEach(function(f){rows=rows.concat(f.fresh);}); rows.sort(function(a,b){return a.at-b.at;});
 for(i=0;i<rows.length;i+=50){V.imp={busy:rows.length+'건 가운데 '+i+'건을 넣었습니다.',files:[]}; draw(); r=await change('/admin/add',{rows:rows.slice(i,i+50)}); if(!r){V.imp={files:[]}; draw(); toast(done+'건을 넣은 뒤 멈췄습니다. 같은 파일을 다시 고르면 남은 응답만 넣습니다.'); return;} done+=r.rows.length;}
 V.imp=null; V.wm=''; V.yr='전체'; V.st='전체'; V.mon='전체'; V.kurs='전체'; V.q=''; draw(); toast('신청 '+done+'건을 가져왔습니다.');
}
function csv(){
 var q=function(v){v=String(v==null?'':v); if(/^[=+\-@\t]/.test(v)) v="'"+v; return '"'+v.replace(/"/g,'""')+'"';}, w=V.tab==='wieder', L=w?wList():neuList(), ks=SHOW[w?'wieder':'neu'];
 var hd=['이름','상태',w?'수강할 달':'시작할 달','신청 시각'].concat(ks.map(function(k){return k==='kurs'&&w?'수강 과정':LABEL[k];}),['그 밖의 질문과 답','주 가능 시간','수강 가능 시간','메모','받은 곳']);
 var rows=L.map(function(r){return [r.name,stKo(r),r.mon,timeKo(r.at)].concat(ks.map(function(k){var v=r.d[k];return k==='kurs'?kursKo(r):Array.isArray(v)?v.join(', '):v;}),[(r.d.q||[]).map(function(x){return x[0]+' → '+x[1];}).join('\n'),r.d.slots?cells(r.d.slots)/2:'',r.d.slots?slotText(r.d.slots):'',r.memo,{web:'홈페이지',forms:'Microsoft Forms',hand:'직접 추가'}[r.src]]);});
 var u=URL.createObjectURL(new Blob(['\ufeff'+[hd].concat(rows).map(function(a){return a.map(q).join(',');}).join('\r\n')],{type:'text/csv;charset=utf-8'})), a=document.createElement('a');
 a.href=u; a.download=(w?'재등록 '+wmKo():'수강 신청'+(V.yr==='전체'?'':' '+V.yr+'년'))+'.csv'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function(){URL.revokeObjectURL(u);},4000);
}
function copy(t,b){navigator.clipboard.writeText(t).then(function(){if(b){var o=b.textContent; b.textContent='복사했습니다'; setTimeout(function(){b.textContent=o;},1500);} else toast('복사했습니다.');},function(){toast('복사하지 못했습니다.');});}

/* ---------- 통계 ---------- */
var BLUE='#3961b4', ETC='#c5ccda', AMB='#c77b22', GRY='#aeb4c0';
function inRange(m){
 if(V.range==='all') return true; if(V.range.length===4) return m.slice(0,4)===V.range;
 return m>=monAdd(ymOf(Date.now()),1-V.range);
}
function pct(a,b){return b?Math.round(a/b*100)+'%':'';}
function fig(title,sub,body,table,wide){return '<figure class="card anc'+(wide?' w':'')+'"><figcaption><h3>'+title+'</h3>'+(sub?'<p>'+sub+'</p>':'')+'</figcaption>'+body+(table?'<details><summary>표로 보기</summary>'+table+'</details>':'')+'</figure>';}
function tbl(hd,rows){return '<div class="tw"><table><thead><tr>'+hd.map(function(h){return '<th>'+esc(h)+'</th>';}).join('')+'</tr></thead><tbody>'+rows.map(function(r){return '<tr>'+r.map(function(c,i){return i?'<td>'+esc(c)+'</td>':'<th scope="row">'+esc(c)+'</th>';}).join('')+'</tr>';}).join('')+'</tbody></table></div>';}
function legend(l){return '<div class="anc-lg">'+l.map(function(x){return '<span><i style="background:'+x[1]+'"></i>'+x[0]+'</span>';}).join('')+'</div>';}
function nice(n){var s=[2,4,6,10,20,30,40,50,60,80,100,150,200,300,400,500,800,1000,2000], i;for(i=0;i<s.length;i++) if(n<=s[i]) return s[i];return Math.ceil(n/1000)*1000;}
/* 달마다의 세로 막대. ser: [[이름, 색, [값…]]…] 아래부터 쌓습니다. tips: 막대마다의 설명을 따로 줄 때.
   막대가 많으면 좁은 화면에서는 가장 큰 값에만 숫자를 붙입니다(나머지는 막대를 누르거나 표에서 봅니다) */
function cols(ms,ser,unit,tips){
 var tot=ms.map(function(m,i){return ser.reduce(function(a,s){return a+s[2][i];},0);}), max=unit==='%'?100:nice(Math.max.apply(null,tot.concat(1))), long=ms.length>14, hi=tot.indexOf(Math.max.apply(null,tot)), dn=ms.length>30?' d d2':long?' d':'', ny={};
 ms.forEach(function(m){var y=m.slice(0,4); ny[y]=(ny[y]||0)+1;});
 return '<div class="anc-c'+dn+'" role="group" aria-label="달마다의 수"><div class="ax" aria-hidden="true">'+[0,max/2,max].map(function(t){return '<i style="bottom:'+(t/max*100)+'%"><span>'+t+'</span></i>';}).join('')+'</div>'+ms.map(function(m,i){
  /* 달이 많으면 1 · 4 · 7 · 10월만 적습니다. 해가 바뀌는 달의 왼쪽에 선을 긋고 그 아래에 연도를 적습니다. s: 달이 몇 개 없는 해(좁은 화면에서는 연도를 뺌) */
  var y=m.slice(0,4), mo=+m.slice(5), f=!i||mo===1, lb=!long||(mo-1)%3===0?mo+'월':'', tip=tips?tips[i]:monKo(m)+' · '+tot[i]+unit+(ser.length>1?ser.map(function(s){return '\n'+s[0]+' '+s[2][i]+unit;}).join(''):''), top=true;
  return '<div class="co'+(i===hi?' k':'')+(f&&i?' y':'')+'" tabindex="0" data-tip="'+esc(tip)+'" aria-label="'+esc(tip.replace(/\n/g,', '))+'"><div class="st">'+(tot[i]?'<b>'+tot[i]+'</b>':'')+ser.slice().reverse().map(function(s){var v=s[2][i], c=top&&v?' tp':''; if(!v) return ''; top=false; return '<i class="'+c+'" style="height:'+(v/max*100)+'%;background:'+s[1]+'"></i>';}).join('')+'</div><span>'+lb+'</span>'
   +(f?'<em class="'+(ny[y]<4&&long?'s':'')+(ny[y]<3&&i&&i>ms.length-3?' r':'')+'">'+y+'<i>년</i></em>':'')+'</div>';}).join('')+'</div>';
}
/* 가로 막대. l: [{k, n, done}], tot: 비율을 낼 때의 전체 수, two: 등록한 수를 진하게 */
function bars(l,tot,unit,two){
 var max=Math.max.apply(null,l.map(function(x){return x.n;}).concat(1));
 return '<ul class="anc-b">'+l.map(function(x){
  var tip=x.k+' · '+x.n+unit+(tot?' ('+pct(x.n,tot)+')':'')+(two?'\n등록 '+x.done+unit:'');
  return '<li data-tip="'+esc(tip)+'"><span class="l">'+esc(x.k)+'</span><span class="t">'+(two?(x.done?'<i style="width:'+(x.done/max*100)+'%;background:'+BLUE+'"'+(x.done===x.n?' class="tp"':'')+'></i>':'')+(x.n>x.done?'<i class="tp" style="width:'+((x.n-x.done)/max*100)+'%;background:'+ETC+'"></i>':''):'<i class="tp" style="width:'+(x.n/max*100)+'%;background:'+BLUE+'"></i>')+'</span><b>'+(x.v||x.n)+'</b></li>';}).join('')+'</ul>';
}
function catFig(L,key,title,sub,two){
 var t=tally(L,key); if(!t.list.length) return '';
 if(key==='kurs') t.list.forEach(function(x){x.k=kurKo(x.k);});
 var more=t.list.length>12?t.list.length-11:0;                                   /* 적게 고른 답은 표에만 둡니다 */
 return fig(title,sub,bars(more?t.list.slice(0,11):t.list,t.n,'건',two)+(more?'<p class="anc-m">적게 고른 답 '+more+'가지는 표에 있습니다.</p>':'')+(two?legend([['등록',BLUE],['그 밖',ETC]]):''),tbl(['답','신청','비율','등록'],t.list.map(function(x){return [x.k,x.n,pct(x.n,t.n),x.done];})));
}
/* 달마다의 수강생(계속 수강이라고 답했거나 그달에 새로 등록한 학생) 가운데 다음 달에도 계속 수강한다고 답한 학생. ms: 셀 달, W: 다시 낸 것을 뺀 모든 재등록 */
function rates(ms,A,W){
 var stays=staysOf(), has={}; W.forEach(function(r){has[r.mon]=1;});
 return ms.map(function(m){
  var n=monAdd(m,1), base={}, all=0, stay=0; if(!has[m]||!has[n]) return null;
  Object.keys(stays[m]||{}).forEach(function(x){base[x]=1;});
  A.concat(W).forEach(function(r){
   if(r.mon!==m||!(r.typ==='neu'?r.st==='done':r.d.weiter==='계속 수강')) return;
   if(r.anon){all+=r.d.np||0; stay+=r.d.nx||0;} else nks(r.name).forEach(function(x){base[x]=1;}); /* 개인정보를 지운 신청은 지울 때 세어 둔 수로 */
  });
  base=Object.keys(base); all+=base.length; stay+=base.filter(function(x){return (stays[n]||{})[x];}).length;
  return all?{m:m,k:(+m.slice(5))+'월 → '+(+n.slice(5))+'월',all:all,stay:stay,n:stay/all*100,v:pct(stay,all),done:0}:null;
 }).filter(Boolean);
}
function yMonths(y,first,last){var s=[y+'-01',first||y+'-01'].sort()[1], e=[y+'-12',last].sort()[0]; return s<=e?monthsBetween(s,e):[];} /* 그해에 세는 달: 첫 신청의 시작할 달부터, 올해와 다음 해는 last(이번 달과 가장 늦은 시작할 달 가운데 늦은 쪽)까지 */
function per(n,k){return k?(n/k).toFixed(1):'';}
/* 연도별로 견주는 표. 연도를 누르면 그해의 통계로 갑니다 */
function yearFig(ys,A,W,first,end){
 function td(v,s,c){return '<td'+(c?' class="'+c+'"':'')+'>'+(v||'–')+(v&&s?'<small>'+s+'</small>':'')+'</td>';}
 return fig('연도별로 보기','수강을 시작할 달과 수강할 달의 연도로 나눕니다. 연도를 누르면 그해의 통계가 나옵니다.','<div class="anc-y"><table><thead><tr><th>연도</th><th>처음 신청</th><th class="o">한 달 평균</th><th>등록률</th><th>계속 수강 <span>한 달 평균</span></th><th>다음 달에도 계속 수강</th></tr></thead><tbody>'+ys.map(function(y){
  var a=A.filter(function(r){return yM(r)===y;}), g=a.filter(isReg).length, no=a.filter(function(r){return r.st==='no';}).length, ms=yMonths(y,first,end), w=W.filter(function(r){return r.mon.slice(0,4)===y;}), wm=Object.keys(w.reduce(function(o,r){o[r.mon]=1;return o;},{})).sort(), k=rates(wm,A,W), all=0, st=0;
  k.forEach(function(x){all+=x.all; st+=x.stay;});
  return '<tr><th scope="row"><button type="button" data-range="'+y+'">'+y+'년</button></th>'+td(a.length?a.length+'건':'',ms.length&&ms[0]>y+'-01'?(+ms[0].slice(5))+'월부터':'')+td(a.length?per(a.length,ms.length)+'건':'','','o')+td(g+no?pct(g,g+no):'',g?g+'건 등록':'')
   +td(wm.length?per(heads(w.filter(function(r){return r.d.weiter==='계속 수강';})),wm.length)+'명':'',wm.length&&wm[0]>y+'-01'?(+wm[0].slice(5))+'월부터':'')+td(all?pct(st,all):'')+'</tr>';}).join('')+'</tbody></table></div>','',true);
}
function drawStat(){
 var now=ymOf(Date.now()), A=list('neu').filter(function(r){return !REP[r.id];}), W=list('wieder').filter(function(r){return !REP[r.id];}), N=A.filter(function(r){return inRange(r.mon);}), Wd=W.filter(function(r){return inRange(r.mon);}), ys={}, yr=V.range.length===4?V.range:'', sm=A.map(function(r){return r.mon;}).sort(), first=sm[0], end=[now,sm[sm.length-1]||now].sort()[1], h, ms, reg, no, un, k, m1, wm, last, top;
 A.forEach(function(r){ys[yM(r)]=1;}); W.forEach(function(r){ys[r.mon.slice(0,4)]=1;}); ys=Object.keys(ys).sort().reverse();
 h='<section class="card anm-f">'+yearLine('range',[['all','전체']].concat(ys.map(function(y){return [y,y+'년'];})),V.range)+line('최근','<div class="anm-rw" role="group" aria-label="최근">'+[['3','3개월'],['6','6개월'],['12','12개월']].map(function(x){return chip('range',x[0],x[1],undefined,V.range===x[0]);}).join('')+'</div>')+'</section>';
 if(!N.length&&!Wd.length){$('#anm-b').innerHTML=h+'<div class="anm-e">이 기간에 받은 신청이 없습니다.</div>'; return;}
 reg=N.filter(isReg).length; no=N.filter(function(r){return r.st==='no';}).length; un=N.length-reg-no; k=A.filter(function(r){return ymOf(r.at)===now;}).length; m1=A.filter(function(r){return ymOf(r.at)===monAdd(now,-1);}).length;
 wm=Object.keys(Wd.reduce(function(o,r){o[r.mon]=1;return o;},{})).sort(); last=wm[wm.length-1];
 var lw=Wd.filter(function(r){return r.mon===last;}), go=lw.filter(function(r){return r.d.weiter==='계속 수강';}), rn=list('neu').filter(function(r){return REP[r.id]&&inRange(r.mon);}).length;
 ms=N.map(function(r){return r.mon;}).sort(); ms=yr?yMonths(yr,first,end):ms.length?monthsBetween(ms[0],end):[];
 var cnt=ms.map(function(m){return N.filter(function(r){return r.mon===m;}).length;}), yes=ms.map(function(m){return N.filter(function(r){return r.mon===m&&isReg(r);}).length;}), etc=cnt.map(function(n,i){return n-yes[i];}); top=Math.max.apply(null,cnt.concat(0));
 function kpi(l,v,s){return '<div><span>'+l+'</span><b>'+v+'</b><small>'+s+'</small></div>';}
 h+='<section class="card anm-k">'+kpi((yr?yr+'년 ':'')+'처음 신청',N.length+'<i>건</i>',rn?'같은 사람이 다시 낸 '+rn+'건은 뺐습니다':'받은 신청서')
  +kpi('등록률',reg+no?pct(reg,reg+no):'–',reg+no?'결과가 정해진 '+(reg+no)+'건 가운데 '+reg+'건 등록':'신청의 상태를 「등록」이나 「등록 안 함」으로 정하면 나옵니다')
  +(yr?kpi('한 달 평균 신청',N.length?per(N.length,ms.length)+'<i>건</i>':'–',N.length?'가장 많은 달은 '+(+ms[cnt.indexOf(top)].slice(5))+'월 '+top+'건':'이해에 받은 신청이 없습니다'):kpi('이번 달에 받은 신청',k+'<i>건</i>','지난달 '+m1+'건'))
  +kpi(last?monKo(last)+' 계속 수강':'계속 수강',last?heads(go)+'<i>명</i>':'–',last?'재등록에 답한 '+heads(lw)+'명 가운데 '+pct(heads(go),heads(lw)):'재등록 신청이 들어오면 나옵니다')+'</section>';
 if(un&&N.length) h+='<p class="anm-n k">아직 결과를 정하지 않은 신청 '+un+'건은 등록률에 넣지 않았습니다. 그래프에서는 「그 밖」에 들어갑니다.</p>';
 if(V.range==='all'&&ys.length>1) h+='<div class="anm-cg">'+yearFig(ys,A,W,first,end)+'</div>';
 if(N.length){
  var two='여러 개를 고를 수 있는 질문이라 합계가 신청 수보다 많습니다.';
  h+='<h2 class="anm-h">'+(yr?yr+'년 ':'')+'처음 신청</h2><div class="anm-cg">'+fig('시작할 달마다의 신청','신청한 날이 아니라 수강을 시작할 달로 셉니다.',cols(ms,[['등록',BLUE,yes],['그 밖',ETC,etc]],'건')+legend([['등록',BLUE],['그 밖',ETC]]),tbl(['달','신청','등록','등록 비율'],ms.map(function(m,i){return [monKo(m),cnt[i],yes[i],pct(yes[i],cnt[i])];})),true)
   +catFig(N,'quelle','학원을 알게 된 경로','',true)+catFig(N,'kurs','희망 과정',two,true)+catFig(N,'zweck','공부하는 목적',two)+catFig(N,'level','지금 레벨','')+catFig(N,'ziel','목표 레벨','')+catFig(N,'zert','준비하는 자격증','')+catFig(N,'modus','수강 방식','')+catFig(N,'land','사는 나라','')+catFig(N,'std','하루 평균 공부 시간','')+catFig(N,'plan','예상 수강 기간','2026년까지 쓴 신청서에만 있는 질문입니다.')+catFig(N,'dauer','지금까지 공부한 기간','')+'</div>';
 }
 if(Wd.length){
  ms=monthsBetween(wm[0],last); var ser=[['계속 수강',BLUE],['일시 휴학',AMB],['종료',GRY]].map(function(s){return [s[0],s[1],ms.map(function(m){return heads(Wd.filter(function(r){return r.mon===m&&r.d.weiter===s[0];}));})];});
  h+='<h2 class="anm-h">'+(yr?yr+'년 ':'')+'재등록</h2><div class="anm-cg">'+fig('달마다 받은 재등록 답','수강할 달로 셉니다.',cols(ms,ser,'명')+legend(ser),tbl(['달','계속 수강','일시 휴학','종료','계속 비율'],ms.map(function(m,i){var t=ser[0][2][i]+ser[1][2][i]+ser[2][2][i];return [monKo(m),ser[0][2][i],ser[1][2][i],ser[2][2][i],pct(ser[0][2][i],t)];})),true);
  var kp=rates(wm,A,W), kt=['다음 달에도 계속 수강한 비율','그달 수강생 가운데 다음 달에도 계속 수강한다고 답한 비율입니다. 이름으로 견주며, 아직 답하지 않은 학생은 계속 수강하지 않는 것으로 셉니다.'], kb=tbl(['달','수강생','다음 달 계속','비율'],kp.map(function(x){return [x.m.slice(0,4)+'년 '+x.k,x.all,x.stay,x.v];}));
  if(kp.length>12){ms=monthsBetween(kp[0].m,kp[kp.length-1].m); var km={}; kp.forEach(function(x){km[x.m]=x;}); h+=fig(kt[0],kt[1],cols(ms,[['비율',BLUE,ms.map(function(m){return km[m]?Math.round(km[m].n):0;})]],'%',ms.map(function(m){var x=km[m];return m.slice(0,4)+'년 '+(x?x.k+' · '+x.v+'\n수강생 '+x.all+'명 가운데 '+x.stay+'명':(+m.slice(5))+'월\n견줄 답이 없습니다');})),kb,true);}
  else if(kp.length) h+=fig(kt[0],kt[1],'<ul class="anc-b">'+kp.map(function(x){return '<li data-tip="'+esc(x.m.slice(0,4)+'년 '+x.k+'\n수강생 '+x.all+'명 가운데 '+x.stay+'명')+'"><span class="l">'+x.k+'</span><span class="t"><i class="tp" style="width:'+x.n+'%;background:'+BLUE+'"></i></span><b>'+x.v+'</b></li>';}).join('')+'</ul>',kb);
  h+=catFig(go,'kurs',monKo(last)+' 수강 과정','재등록에 「계속 수강」으로 답한 '+heads(go)+'명')+catFig(go,'modus',monKo(last)+' 수강 방식','')+'</div>';
 }
 h+=heatFig(N,go,last); $('#anm-b').innerHTML=h;
}
function heatFig(N,go,last){
 var P=N.filter(function(r){return r.d.slots;}), G=go.filter(function(r){return r.d.slots;}), L, cnt=new Array(TOTAL).fill(0), max=0, i, h, d, k; if(!P.length&&!G.length) return '';
 if(V.heat==='neu'&&!P.length) V.heat='wieder'; if(V.heat==='wieder'&&!G.length) V.heat='neu'; L=V.heat==='neu'?P:G;
 L.forEach(function(r){var b=fromHex(r.d.slots);for(i=0;i<TOTAL;i++) if(b[i]) cnt[i]++;}); for(i=0;i<TOTAL;i++) max=Math.max(max,cnt[i]);
 h='<div class="anm-g ht"><i></i>'; for(k=0;k<SPD;k+=2) h+='<span>'+(9+k/2)+'</span>';
 for(d=0;d<7;d++){h+='<b>'+DAYS[d]+'</b>'; for(k=0;k<SPD;k++){i=d*SPD+k; h+='<i class="'+(cnt[i]?'h'+Math.max(1,Math.ceil(cnt[i]/max*5)):'')+(k%2?'':' o')+'" data-tip="'+DAYS[d]+' '+hm(T0+30*k)+'–'+hm(T0+30*k+30)+' · '+cnt[i]+'명"></i>';}}
 h+='</div><div class="anc-lg">1명 '+[1,2,3,4,5].map(function(n){return '<i class="h'+n+'"></i>';}).join('')+' '+max+'명</div>';
 return '<h2 class="anm-h">수강 가능 시간</h2>'+fig('요일과 시각마다 가능한 사람 수',(V.heat==='neu'?'시간표를 낸 처음 신청 ':monKo(last)+'에 계속 수강하는 학생 가운데 시간표를 낸 ')+L.length+'명',(P.length&&G.length?'<div class="anm-rw">'+chip('heat','neu','처음 신청',undefined,V.heat==='neu')+chip('heat','wieder','재등록',undefined,V.heat==='wieder')+'</div>':'')+h,
  tbl(['시각'].concat(DAYS),Array.from({length:SPD},function(x,k){return [hm(T0+30*k)].concat(DAYS.map(function(y,d){return cnt[d*SPD+k];}));})),true);
}

/* ---------- 누르기 · 고르기 · 쓰기 ---------- */
function onClick(e){
 var b=e.target.closest('button,[data-tip]'), d, a, r, id, x, L, i; if(!b||!V) return; d=b.dataset;
 if(d.tab){V.tab=d.tab; V.edit=''; V.add=null; draw(); return;}
 if(d.fst!==undefined){V.st=d.fst==='-'?'':d.fst; V.n=60; draw(); return;}
 if(d.yr){V.yr=d.yr; V.n=60; again('yr',d.yr); return;}
 if(d.wy){L=wMonths().filter(function(m){return m.slice(0,4)===d.wy;}); V.wm=L.length===1?L[0]:d.wy; V.wf='전체'; again('wy',d.wy); return;}  /* 달이 하나뿐인 해는 바로 그달로 */
 if(d.wm){V.wm=d.wm; V.wf='전체'; again('wm',d.wm); return;} if(d.wf){V.wf=d.wf; draw(); return;}
 if(d.range){V.range=d.range; i=!!b.closest('.anc-y'); again('range',d.range); if(i) $('#anm-tb').scrollIntoView({block:'start'}); return;} if(d.heat){V.heat=d.heat; x=window.scrollY; draw(); window.scrollTo(0,x); return;}
 if(d.ft){x=b.closest('form'); V.add={typ:d.ft,name:x.elements.name.value,mon:x.elements.mon.value,d:{tel:x.elements.tel.value,kakao:x.elements.kakao.value,note:x.elements.note.value,kurs:Array.prototype.filter.call(x.querySelectorAll('[name=kurs]'),function(y){return y.checked;}).map(function(y){return y.value;})}}; draw(); return;}
 a=d.a; if(!a) return;
 x=b.closest('[data-id],[data-x]'); id=x&&(x.dataset.id||x.dataset.x); r=id&&R[id];
 if(a==='open'){if(V.open[id]) delete V.open[id]; else V.open[id]=1; if(V.edit===id) V.edit=''; if(V.tab==='neu') drawRows(); else drawWieder(); x=$('.anm-r[data-id="'+id+'"] .'+(b.classList.contains('nm')?'nm':'ch')); if(x) x.focus({preventScroll:true}); return;}
 if(a==='cp'){copy(d.t,b);return;} if(a==='more'){V.n+=100;drawRows();return;} if(a==='csv'){csv();return;}
 if(a==='reg'){setSt([id],'done');return;}
 if(a==='regall'){L=list('neu').filter(function(q){return inYr(q)&&!q.st&&!q.anon&&known(q);}); if(window.confirm((V.yr==='전체'?'':V.yr+'년 ')+'미분류 신청 '+L.length+'건의 상태를 「등록」으로 바꿉니다. 계속하시겠습니까?')) setSt(L.map(function(q){return q.id;}),'done');return;}
 if(a==='edit'){V.edit=id;V.open[id]=1;draw();return;}
 if(a==='nof'){V.edit='';V.add=null;b.blur();draw();return;}
 if(a==='del'){if(window.confirm((r.name||'이 신청')+' 신청을 지웁니다. 통계에서도 빠집니다. 계속하시겠습니까?')) drop([id]);return;}
 if(a==='plan'){L=plansOf(r).map(spCode);toPlan(L);return;}
 if(a==='planall'){L=[]; wList(true).forEach(function(q){if(q.d.weiter==='계속 수강'&&!REP[q.id]&&q.pl!==1) L=L.concat(plansOf(q).map(spCode));}); toPlan(L); return;}
 if(a==='stu'){leaveTo(function(){C.add(r.name,portalLevel(r));});return;}
 if(a==='seen'){setSt(wList(true).filter(function(q){return q.st==='new';}).map(function(q){return q.id;}),'done');return;}
 if(a==='miss'){copy((V.miss||[]).map(function(s){return s.name;}).join(', '),b);return;}
 if(a==='old'){V.old=!V.old;draw();return;}
 if(a==='strip'||a==='dropold'){
  L=oldList(); if(!L.length) return; x=L.filter(function(q){return q.typ==='neu'&&!q.st&&known(q);}).length;
  if(a==='strip'){if(window.confirm('보관 기간이 지난 신청 '+oldN(L)+'에서 이름, 연락처, 적은 글, 가능 시간, 메모를 지웁니다. 되돌릴 수 없습니다. 계속하시겠습니까?'+(x?'\n\n이 가운데 미분류 '+x+'건은 재등록 신청서나 학습 포탈 명단에 같은 이름이 있습니다. 이름을 지우면 등록했는지 더는 알 수 없으니, 등록률을 보시려면 취소를 누르고 「처음 신청」 위쪽의 「등록」으로 바꾸기를 먼저 누르십시오.':''))) strip(L);}
  else if(window.confirm('보관 기간이 지난 신청 '+oldN(L)+'을 지웁니다. 통계에서도 빠집니다. 계속하시겠습니까?')) drop(L.map(function(q){return q.id;}));
  return;
 }
 if(a==='add'){V.imp=null; V.add={typ:V.tab==='wieder'?'wieder':'neu',name:'',mon:V.tab==='wieder'&&V.wm&&!wYear()?V.wm:ymOf(Date.now(),1),d:{}}; draw(); x=$('.anm-fm [name=name]'); if(x) x.focus(); return;}
 if(a==='imp'){V.add=null; V.imp={files:[]}; draw(); return;} if(a==='impno'){V.imp=null;draw();return;} if(a==='pick'){$('#anm-fi').click();return;} if(a==='impgo'){impGo();return;}
}
/* 다시 그린 뒤 방금 누른 버튼에 머뭅니다(키보드로 고를 때) */
function again(k,v){draw(); var x=$('[data-'+k+'="'+v+'"]'); if(x) x.focus({preventScroll:true});}
function toPlan(L){if(!L.length){toast('보낼 시간표가 없습니다.');return;} hide(); C.plan(L.join('\n'));}
function onChange(e){
 var t=e.target, L; if(!V) return;
 if(t.dataset.st){setSt([t.dataset.st],t.value);return;}
 if(t.dataset.f){V[t.dataset.f]=t.value;V.n=60;draw();return;}
 if(t.hasAttribute('data-bulk')){
  if(t.value==='?') return; var s=t.value==='-'?'':t.value; L=neuList().filter(function(r){return !r.anon&&r.st!==s;}).map(function(r){return r.id;}), name=t.options[t.selectedIndex].text;
  if(L.length&&window.confirm('지금 보이는 신청 가운데 '+L.length+'건의 상태를 「'+name+'」'+ro(name)+' 바꿉니다. 계속하시겠습니까?')) setSt(L,s); else t.value='?'; return;
 }
 if(t.id==='anm-fi'){L=Array.prototype.slice.call(t.files||[]); t.value=''; if(L.length) readFiles(L);}
}
var qt=0;
function onInput(e){var t=e.target; if(t.id==='anm-q'){V.q=t.value; V.n=60; clearTimeout(qt); qt=setTimeout(function(){if(V&&V.tab==='neu') drawRows();},180);} else if(t.dataset.memo) memoLater(t);}
function onBlur(e){var t=e.target; if(t.dataset&&t.dataset.memo) memoSave(t); if(wait) setTimeout(function(){if(wait) draw();},350);} /* 바로 다시 그리면 방금 누른 버튼이 사라져 눌리지 않습니다 */
/* 그래프의 설명: 막대에 마우스를 올리거나 누르거나 Tab으로 옮기면 나옵니다 */
function tip(e){
 var x=e.target.closest&&e.target.closest('[data-tip]'), t=document.getElementById('anm-tip'), b, w; if(!x||!x.closest('#anm')){if(t) t.hidden=true;return;}
 if(!t){t=document.createElement('div'); t.id='anm-tip'; t.className='anm-tip'; t.setAttribute('aria-hidden','true'); document.body.appendChild(t);}
 var l=x.dataset.tip.split('\n'); t.innerHTML='<b>'+esc(l[0])+'</b>'+l.slice(1).map(function(y){return '<span>'+esc(y)+'</span>';}).join(''); t.hidden=false;
 b=x.getBoundingClientRect(); w=t.offsetWidth; t.style.left=Math.max(8,Math.min(innerWidth-w-8,(e.clientX||b.left+b.width/2)-w/2))+'px'; t.style.top=Math.max(8,(x.matches('li')?b.top:x.matches('.co')?Math.max(b.top,60):b.top)-t.offsetHeight-6)+'px';
}

/* ---------- 모양 ---------- */
var CSS='.anm h2{margin:0;font-size:16px}.anm h3{margin:0;font-size:14.5px}.anm .card{margin:0 0 12px}.anm .btn.sm{min-height:36px;padding:5px 12px;font-size:13.5px}.anm .btn.dng{border-color:#c9a09b;color:var(--bad)}.anm .btn.dng:hover{background:#f6e6e3}'
+'.anm button:focus-visible,.anm select:focus-visible,.anm input:focus-visible,.anm textarea:focus-visible,.anm a:focus-visible,.anm summary:focus-visible{outline:2px solid var(--acc);outline-offset:2px}'
+'.anm-w{margin:0 0 12px;padding:12px 16px;border:1px solid #d9b8b3;border-radius:12px;background:#fbf1ef;color:var(--bad);font-size:14px;line-height:1.6}.anm-w:empty{display:none}'
+'.anm-hd{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;margin:14px 0 12px}.anm-to{display:flex;gap:6px}'
+'.anm-tb{display:flex;gap:6px}.anm-tb button{display:inline-flex;align-items:center;gap:7px;min-height:44px;padding:8px 18px;border:1.5px solid var(--line);border-radius:12px;background:#fff;font-size:16px;font-weight:700;cursor:pointer}.anm-tb button:hover{border-color:var(--acc)}'
+'.anm-tb [aria-selected="true"]{border-color:var(--acc);background:var(--acc);color:#fff}.anm-tb b,.anb{display:inline-grid;place-items:center;min-width:21px;height:21px;padding:0 6px;border-radius:999px;background:#c77b22;color:#fff;font-size:12.5px;font-weight:700;line-height:1}'
+'.anm-rw{display:flex;flex-wrap:wrap;align-items:center;gap:6px}.anm-f{display:grid;gap:12px;padding:14px 16px}'
+'.anm-c{min-height:36px;padding:4px 12px;border:1px solid var(--line);border-radius:999px;background:#fff;font-size:13.5px;font-weight:600;cursor:pointer}.anm-c:hover{border-color:var(--acc)}.anm-c small{margin-left:5px;font-size:12.5px;font-weight:500;color:var(--mute)}.anm-c[aria-pressed="true"]{border-color:var(--acc);background:var(--accbg);color:var(--acc)}'
+'.anm-fr{display:flex;flex-wrap:wrap;gap:8px 14px;align-items:center}.anm-fr input{flex:1 1 260px;min-width:0;height:40px;padding:0 12px;border:1.5px solid var(--line);border-radius:10px;background:#fff;color:var(--ink);font:inherit;font-size:15px}.anm-fr label{font-size:13px;font-weight:600;color:var(--mute)}'
+'.anm select{min-height:36px;max-width:100%;padding:4px 6px;border:1.5px solid var(--line);border-radius:8px;background:#fff;color:var(--ink);font:inherit;font-size:14px;font-weight:500}'
+'.anm-n{margin:0;font-size:13.5px;line-height:1.7;color:#4b5675}.anm-n .btn{margin-left:4px}.anm-n.k{margin:0 4px 14px}'
+'.anm-fl{display:grid;grid-template-columns:30px minmax(0,1fr);align-items:baseline;gap:0 12px}.anm-fl>span{font-size:13px;font-weight:600;color:var(--mute);white-space:nowrap}.anm-yr,.anm-mon{display:flex;flex-wrap:wrap;gap:6px}'
+'.anm-yr button,.anm-mon button{display:inline-flex;align-items:baseline;gap:6px;border:1.5px solid var(--line);border-radius:11px;background:#fff;font-weight:700;cursor:pointer}.anm-yr button{min-height:44px;padding:8px 15px;font-size:16px}.anm-mon button{min-height:38px;padding:5px 12px;font-size:14.5px}.anm-yr button:hover,.anm-mon button:hover{border-color:var(--acc)}'
+'.anm-yr small,.anm-mon small{font-size:12.5px;font-weight:500;color:var(--mute)}.anm-yr [aria-pressed="true"]{border-color:var(--acc);background:var(--acc);color:#fff}.anm-yr [aria-pressed="true"] small{color:#dfe3ec}.anm-mon [aria-pressed="true"]{border-color:var(--acc);background:var(--accbg);color:var(--acc)}.anm-mon [aria-pressed="true"] small{color:#4b5675}'
+'.anm .anm-y{position:sticky;top:0;z-index:3;display:flex;flex-wrap:wrap;align-items:baseline;gap:0 10px;margin:14px 0 2px;padding:7px 12px;border-radius:9px;background:var(--accbg);color:var(--acc);font-size:16.5px;line-height:1.5}.anm-y small{font-size:13px;font-weight:500;color:#4b5675}.anm-hd+.anm-y,.anm-r.hd+.anm-y{margin-top:2px}.anm-y+.anm-r{border-top:0}'
+'.anm-l{padding:6px 14px 14px}'
+'.anm-r{display:grid;grid-template-columns:minmax(130px,1.1fr) minmax(150px,1.5fr) 108px 68px 76px 76px 128px 36px;align-items:center;gap:4px 10px;min-height:54px;padding:6px 0;border-top:1px solid #ebe8e0;font-size:14px;line-height:1.45}'
+'.anm-r.w{grid-template-columns:minmax(120px,1fr) 84px minmax(120px,1.1fr) 76px 70px minmax(110px,1.5fr) 112px 36px}'
+'.anm-r.hd{min-height:0;padding:8px 0 6px;border-top:0;font-size:12.5px;font-weight:600;color:var(--mute)}'
+'.anm-r .nm{padding:4px 0;border:0;background:none;text-align:left;cursor:pointer}.anm-r .nm b{display:block;font-size:15.5px;color:var(--acc);text-decoration:underline;text-decoration-color:#b9c0d0;text-underline-offset:4px}.anm-r .nm:hover b{text-decoration-color:currentColor}.anm-r .nm small{display:block;margin-top:2px;font-size:12.5px;color:var(--mute)}'
+'.anm-r.nw .nm b::before{content:"";display:inline-block;width:8px;height:8px;margin:0 7px 2px 0;border-radius:50%;background:#c77b22}.anm-r.rp .nm b,.anm-r.rp .ku,.anm-r.rp .lv,.anm-r.rp .wt{opacity:.55}'
+'.anm-r .hr,.anm-r .mn{font-variant-numeric:tabular-nums;white-space:nowrap}.anm-r .no{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:13px;color:var(--mute)}'
+'.anm-r .wt{font-weight:600}.anm-r .wt.p{color:#8d5413}.anm-r .wt.e{color:var(--mute)}'
+'.anm-r .ch{display:grid;place-items:center;width:36px;height:40px;padding:0;border:0;border-radius:8px;background:none;cursor:pointer}.anm-r .ch:hover{background:#eef1f6}.anm-r .ch svg{width:20px;height:20px;fill:none;stroke:#4b5675;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;transition:transform .15s}.anm-r .ch[aria-expanded="true"] svg{transform:rotate(180deg)}'
+'.anm select.anm-s{width:100%;font-weight:600}.anm-s.s-new{border-color:#d9a868;background:#fbf3e6;color:#7a4710}.anm-s.s-talk,.anm-s.s-wait{border-color:#b5c1dc;background:#eef2fa;color:#2e4577}.anm-s.s-done{border-color:#a9cbb8;background:#ecf5ef;color:#2c6245}.anm-s.s-no,.anm-s.s-cancel{background:#f4f2ed;color:var(--mute)}'
+'.anm-an{font-size:12.5px;color:var(--mute)}'
+'.anm-x{margin:2px 0 12px;padding:14px 16px 16px;border-radius:12px;background:#f3f5f9}.anm-x>*+*{margin-top:12px}'
+'.anm-ct{display:flex;flex-wrap:wrap;gap:6px 26px;font-size:14px}.anm-ct div{display:flex;flex-wrap:wrap;align-items:center;gap:6px 7px;min-width:0}.anm-ct span{color:var(--mute)}.anm-ct span b{color:var(--ink);font-size:15px}.anm-ct a.btn{text-decoration:none}@media(hover:hover) and (min-width:801px){.anm-ct .ph{display:none}}'
+'.anm-x dl{display:grid;grid-template-columns:repeat(auto-fill,minmax(270px,1fr));gap:9px 22px;margin:12px 0 0}.anm-x dl div{min-width:0}.anm-x dt{font-size:12.5px;color:var(--mute);line-height:1.5}.anm-x dd{margin:0;font-size:14.5px;line-height:1.55;white-space:pre-wrap}'
+'.anm-x h3 small{margin-left:4px;font-weight:500;color:var(--mute)}.anm-st{margin:8px 0 0;font-size:13.5px;line-height:1.7;color:#4b5675}'
+'.anm-g{display:grid;grid-template-columns:22px repeat(26,minmax(0,1fr));gap:2px 1px;max-width:620px;margin-top:8px}.anm-g span{grid-column:span 2;font-size:11.5px;line-height:1.3;color:var(--mute);font-variant-numeric:tabular-nums}.anm-g b{font-size:12.5px;line-height:16px}.anm-g i{height:16px;background:#e3e7ef}.anm-g>i:first-child{background:none}.anm-g i.o{margin-left:1px}.anm-g i.on{background:var(--acc)}'
+'.anm-g.ht{max-width:none;gap:3px 1px}.anm-g.ht i{height:22px;background:#f1efe9}.anm-g.ht>i:first-child{background:none}.anm-g.ht b{line-height:22px;font-size:13.5px}.anm .h1{background:#e1e5ee!important}.anm .h2{background:#c3cbdb!important}.anm .h3{background:#97a5c1!important}.anm .h4{background:#5b6c94!important}.anm .h5{background:#2E3A55!important}'
+'.anm-me{display:block;font-size:13px;font-weight:600}.anm-me small{margin-left:6px;font-weight:500;color:var(--mute)}.anm textarea{display:block;width:100%;margin-top:4px;padding:9px 11px;border:1.5px solid #c5cbd8;border-radius:10px;background:#fff;color:var(--ink);font:inherit;font-size:15px;font-weight:400;line-height:1.6;resize:vertical;field-sizing:content;min-height:58px}'
+'.anm-ac{display:flex;flex-wrap:wrap;gap:6px}.anm-ac .dng{margin-left:auto}'
+'.anm-fm .fg{display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:10px 12px}.anm-fm .w{grid-column:1/-1;margin:0;padding:0;border:0}.anm-fm label,.anm-fm legend{display:block;padding:0;font-size:13px;font-weight:600}.anm-fm input[type=text],.anm-fm select{display:block;width:100%;height:42px;margin-top:4px;padding:0 10px;border:1.5px solid #c5cbd8;border-radius:10px;background:#fff;color:var(--ink);font:inherit;font-size:15px;font-weight:400}.anm-fm legend{margin-bottom:5px}'
+'.anm-fm .kc{position:relative;display:inline-flex}.anm-fm .kc input{position:absolute;inset:0;width:100%;height:100%;margin:0;opacity:0;cursor:pointer}.anm-fm .kc span{min-height:36px;padding:6px 12px;border:1px solid #c5cbd8;border-radius:999px;background:#fff;font-size:13.5px}.anm-fm .kc :checked+span{border-color:var(--acc);background:var(--acc);color:#fff}.anm-fm .kc :focus-visible+span{outline:2px solid var(--acc);outline-offset:2px}'
+'.anm-ft{display:flex;flex-wrap:wrap;align-items:center;gap:8px 14px;padding-top:12px;border-top:1px solid #ebe8e0;font-size:13.5px;color:var(--mute)}.anm-ft .bk{margin-left:auto}.anm-mo{width:100%;margin:8px 0 12px}'
+'.anm-e{padding:26px 16px;border:1px dashed var(--line);border-radius:12px;text-align:center;color:var(--mute);font-size:14.5px;line-height:1.8}.anm-l .anm-e{margin-top:8px;border:0}'
+'.anm-ms p,.anm-old .ls{display:flex;flex-wrap:wrap;gap:4px 16px;margin:8px 0;font-size:15px;font-weight:600}.anm-ms small,.anm-old .ls small{font-size:12.5px;font-weight:500;color:var(--mute)}.anm-ms p.note,.anm-old>p{display:block;margin:0 0 10px;font-size:13px;font-weight:400;line-height:1.7;color:var(--mute)}.anm-old h2{margin-bottom:4px}.anm-old .ls{color:var(--ink)}'
+'.anm table{width:100%;border-collapse:collapse;font-size:13.5px;line-height:1.5}.anm th,.anm td{padding:7px 10px 7px 0;border-bottom:1px solid #ebe8e0;text-align:left;vertical-align:top}.anm thead th{font-size:12.5px;font-weight:600;color:var(--mute)}.anm td small{display:block;font-size:12.5px;color:var(--mute)}.anm td.bad{color:var(--bad)}'
+'.anm-im>*+*{margin-top:10px}.anm-im p{margin-bottom:0;font-size:14px;line-height:1.7}.anm-im td:first-child{overflow-wrap:anywhere}'
+'.anm-k{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:1px;padding:0;overflow:hidden;background:var(--line)}.anm-k div{padding:14px 18px 15px;background:#fff}.anm-k span{display:block;font-size:13.5px;font-weight:600;color:var(--mute)}.anm-k b{display:block;font-size:30px;font-weight:700;line-height:1.3}.anm-k b i{margin-left:2px;font-size:16px;font-style:normal;font-weight:600}.anm-k small{display:block;font-size:12.5px;line-height:1.5;color:var(--mute)}'
+'.anm .anm-h{margin:24px 2px 10px;font-size:18px}.anm-cg{display:grid;grid-template-columns:repeat(auto-fill,minmax(330px,1fr));gap:12px}.anm .anc{margin:0;padding:16px 18px 12px;min-width:0}.anm .anc.w{grid-column:1/-1}.anc figcaption p{margin:2px 0 0;font-size:13px;line-height:1.6;color:var(--mute)}'
+'.anc-b{margin:12px 0 0;padding:0;list-style:none}.anc-b li{display:grid;grid-template-columns:118px minmax(0,1fr) 42px;align-items:center;gap:10px;min-height:28px;font-size:13.5px;line-height:1.35}.anc-b li:hover{background:#f6f7fa}.anc-b .t{display:flex;gap:2px;height:16px}.anc-b .t i{height:16px;min-width:2px}.anc-b i.tp{border-radius:0 4px 4px 0}.anc-b b{text-align:right;white-space:nowrap;font-weight:600;font-variant-numeric:tabular-nums}.anc-m{margin:8px 0 0;font-size:13px;color:var(--mute)}'
+'.anc-c{position:relative;display:flex;align-items:flex-end;margin:26px 0 0 30px}.anc-c .ax{position:absolute;left:0;right:0;top:0;height:180px}.anc-c .ax i{position:absolute;left:0;right:0;border-top:1px solid #e9e6de}.anc-c .ax i:first-child{border-color:#bdb8ac}.anc-c .ax span{position:absolute;right:100%;top:-10px;padding-right:8px;font-style:normal;font-size:12px;line-height:20px;white-space:nowrap;color:var(--mute);font-variant-numeric:tabular-nums}'
+'.anc-c .co{position:relative;flex:1;min-width:0;display:flex;flex-direction:column;align-items:center;cursor:default}.anc-c .co:hover .st,.anc-c .co:focus-visible .st{background:rgba(46,58,85,.05)}.anc-c .co:focus-visible{outline:none}.anc-c .co:focus-visible .st{box-shadow:inset 0 0 0 2px var(--acc)}.anc-c .st{display:flex;flex-direction:column;align-items:center;justify-content:flex-end;gap:2px;width:100%;height:180px}.anc-c .st b{white-space:nowrap;font-size:12.5px;font-weight:600;line-height:1.5;font-variant-numeric:tabular-nums}.anc-c .st i{flex:none;width:min(24px,64%)}.anc-c .st i.tp{border-radius:4px 4px 0 0}.anc-c .co>span{height:46px;padding-top:6px;font-size:12.5px;line-height:1.25;text-align:center;color:var(--mute);white-space:nowrap}.anc-c em{position:absolute;left:0;top:205px;font-size:12.5px;font-weight:600;font-style:normal;line-height:1.4;white-space:nowrap}.anc-c em i{font-style:normal}.anc-c .y em{left:6px}.anc-c em.r{right:0;left:auto;padding-left:3px;background:#fff}.anc-c .y>span{transform:translateX(2px)}.anc-c .y::before{content:"";position:absolute;left:0;top:-14px;height:236px;border-left:1px solid #c9c3b6}'
+'.anc-lg{display:flex;flex-wrap:wrap;align-items:center;gap:4px 14px;margin-top:8px;font-size:13px;color:var(--mute)}.anc-lg span{display:inline-flex;align-items:center;gap:6px}.anc-lg i{display:inline-block;width:12px;height:12px;border-radius:3px}.anc-lg>i{width:20px;margin:0 -10px 0 0}.anc-lg>i:last-of-type{margin-right:0}'
+'.anc details{margin-top:8px;font-size:13px}.anc summary{display:inline-block;padding:4px 0;font-weight:600;color:var(--acc);cursor:pointer}.anc .tw{max-height:320px;overflow:auto}.anc td,.anc thead th+th{font-variant-numeric:tabular-nums;text-align:right}.anc tbody th{font-weight:500}'
+'.anm-tip{position:fixed;z-index:960;max-width:260px;padding:8px 12px;border-radius:10px;background:#262220;color:#fff;font-size:13px;line-height:1.5;pointer-events:none;box-shadow:0 8px 24px rgba(20,24,36,.25)}.anm-tip[hidden]{display:none}.anm-tip b,.anm-tip span{display:block}.anm-tip span{color:#ddd9d1}'
+'.anm-t{position:fixed;left:50%;bottom:calc(18px + env(safe-area-inset-bottom));z-index:950;transform:translateX(-50%);display:flex;align-items:center;gap:14px;width:max-content;max-width:calc(100vw - 28px);padding:12px 18px;border-radius:14px;background:#262220;color:#fff;font-size:14.5px;line-height:1.5;box-shadow:0 14px 40px rgba(20,24,36,.28)}.anm-t button{flex:none;border:0;background:none;color:#ffd48a;font-weight:700;font-size:14.5px;padding:4px;cursor:pointer}'
+'@media(max-width:1000px){.anm-r.hd{display:none}.anm-r,.anm-r.w{grid-template-columns:minmax(0,1fr) auto 128px 36px;padding:10px 0}.anm-r .nm{grid-column:1/3;grid-row:1}.anm-r .ss{grid-column:3;grid-row:1}.anm-r .ch{grid-column:4;grid-row:1}.anm-r .ku{grid-column:1/-1;grid-row:2;font-weight:600}.anm-r .lv,.anm-r .mn,.anm-r .mo,.anm-r .hr{grid-row:3;font-size:13px;color:var(--mute)}.anm-r .lv,.anm-r .mn,.anm-r .mo,.anm-r .hr{grid-column:auto}.anm-r:not(.hd){display:flex;flex-wrap:wrap}.anm-r .nm{flex:1 1 auto;min-width:0}.anm-r .ss{flex:0 0 128px}.anm-r .ku{order:3;flex:1 1 100%}.anm-r .wt{order:2}.anm-r.w .ku{flex:0 1 auto}.anm-r.w .nm{flex:1 1 calc(100% - 184px)}.anm-r .lv,.anm-r .mn,.anm-r .mo,.anm-r .hr,.anm-r .no{order:4}.anm-r .no{flex:1 1 100%}.anm-r.w .wt{order:2}.anm-r .ch{order:1}.anm-r .ss{order:0}.anm-r.w .wt::after,.anm-r .mn::after{content:""}.anm-r span:empty{display:none}.anm-k{grid-template-columns:repeat(2,minmax(0,1fr))}.anc-c.d2 .co:not(.k) .st b{display:none}}'
+'.anc-y{margin-top:10px;overflow-x:auto}.anc-y table{table-layout:fixed}.anc-y thead th:first-child{width:112px}.anc-y th{word-break:keep-all}.anc-y small{white-space:nowrap}.anc .anc-y td,.anc .anc-y thead th+th{padding-right:22px}.anc-y table{font-size:15px}.anc .anc-y thead th{white-space:nowrap}.anc-y thead span{font-weight:500}.anc-y tbody th{white-space:nowrap}.anc-y button{min-height:36px;padding:4px 12px;border:1px solid var(--line);border-radius:9px;background:#fff;color:var(--acc);font-weight:700;font-size:15px;cursor:pointer}.anc-y button:hover{border-color:var(--acc)}.anc-y tbody tr:last-child>*{border-bottom:0}.anc-y td,.anc-y tbody th{vertical-align:middle!important}'
+'@media(max-width:560px){.anm-tb{width:100%}.anm-tb button{flex:1;justify-content:center;padding:8px 6px;font-size:15px}.anm-to{width:100%}.anm-to .btn{flex:1}.anm-l{padding:2px 12px 12px}.anm-f{padding:12px}.anm-x{margin:0 -6px 12px;padding:12px}.anm-cg{grid-template-columns:minmax(0,1fr)}.anm-k div{padding:11px 13px 12px}.anm-k b{font-size:25px}.anm .anc{padding:14px 14px 10px}.anc-b li{grid-template-columns:104px minmax(0,1fr) 40px;gap:8px}.anm-ft .bk{margin-left:0}.anm-ct div{width:100%}.anm-ct span{flex:1 1 auto;min-width:0}.anc-c{margin-left:24px}.anc-c.d .co:not(.k) .st b,.anc-c.d2 em.s{display:none}.anc-c.d2 .co>span{height:26px;font-size:0}.anc-c.d2 em{top:186px}.anc-c.d2 .y em{left:4px}.anc-c.d2 em i{display:none}.anc-c.d2 .y::before{height:216px}.anm-fl{grid-template-columns:26px minmax(0,1fr);gap:0 9px}.anm-yr,.anm-mon{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:5px}.anm-mon{grid-template-columns:repeat(5,minmax(0,1fr))}.anm-yr button,.anm-mon button{flex-direction:column;align-items:center;justify-content:center;gap:0;min-height:46px;padding:4px 2px;font-size:14.5px;line-height:1.35}.anm-yr small,.anm-mon small{font-size:12px}.anc-y .o{display:none}.anc-y table{font-size:14px}.anc .anc-y td,.anc .anc-y thead th+th{padding-right:6px}.anc .anc-y thead th{white-space:normal}.anc-y thead th:first-child{width:74px}.anc-y thead th:nth-child(4){width:48px}.anc-y button{padding:4px 8px;font-size:14px}.anm-g.ht i{height:20px}.anm-g.ht b{line-height:20px}.anm-g span{font-size:10.5px}}'
+'@media(prefers-reduced-motion:reduce){.anm *{transition:none!important}}';

/* ---------- 열기 · 닫기 ---------- */
var nextFn=null;
function open(o){
 if(!o||!o.sid||!o.kb) return;
 if(!C||C.sid!==o.sid){C={sid:o.sid,pw:o.pw,kb:o.kb}; R={}; rev=-1; loaded=false; fails=0; busyN=0; ST={k:'load',at:0}; V=freshView();}
 else{C.pw=o.pw; C.kb=o.kb;}
 C.back=o.back; C.students=o.students; C.plan=o.plan; C.add=o.add; shownOn=true; openNo++; nextFn=null;
 if(!styled){var s=document.createElement('style'); s.textContent=CSS; document.head.appendChild(s); styled=true; ['pointerover','focusin','pointerdown'].forEach(function(n){document.addEventListener(n,function(e){if(shownOn) tip(e);});}); window.addEventListener('scroll',function(){var t=document.getElementById('anm-tip'); if(t) t.hidden=true;},{passive:true});}
 var app=H().app, tp=document.getElementById('top'); app.className='wrap wide'; if(tp) tp.hidden=false;
 app.innerHTML='<div class="vhead"><div class="row"><div><div class="who">수강 신청</div><div class="lv" id="anm-st" role="status"></div></div><div class="hb"><button type="button" class="btn" id="anm-bk">관리자 화면으로</button><button type="button" class="btn" id="anm-out">로그아웃</button></div></div></div>'
  +'<div class="anm" id="anm"><div class="anm-w" id="anm-w" role="alert"></div><div class="anm-hd"><div class="anm-tb" id="anm-tb" role="tablist" aria-label="보기"></div><div class="anm-to"><button type="button" class="btn sm" data-a="add">직접 추가</button><button type="button" class="btn sm" data-a="imp">엑셀 가져오기</button><input type="file" id="anm-fi" accept=".xlsx" multiple hidden></div></div>'
  +'<div id="anm-i"></div><div class="anm-e" id="anm-ld">서버에서 신청을 불러오고 있습니다.</div><div id="anm-b"></div></div>';
 var box=$('#anm'); box.addEventListener('click',onClick); box.addEventListener('change',onChange); box.addEventListener('input',onInput); box.addEventListener('focusout',onBlur);
 box.addEventListener('submit',function(e){e.preventDefault(); var a=document.activeElement; if(a&&a.blur) a.blur(); wait=false; formSave(e.target);});
 $('#anm-bk').addEventListener('click',function(){leaveTo(null);}); $('#anm-out').addEventListener('click',logout);
 if(o.here) pushed=true; else try{history.pushState({anm:1},'',location.href); pushed=true;}catch(e){pushed=false;}
 if(loaded) prep(); draw(); window.scrollTo(0,0); pull();
}
function flush(){var t=mt&&$('[data-memo="'+mId+'"]'); return t?memoSave(t):Promise.resolve();}
function hide(){flush(); shownOn=false; clearTimeout(timer); ['anm-t','anm-tip'].forEach(function(i){var t=document.getElementById(i); if(t) t.remove();});}
function leaveTo(fn){nextFn=fn; if(!pushed){goBack();return;} var no=openNo; history.back(); setTimeout(function(){if(shownOn&&openNo===no) goBack();},600);} /* 뒤로 가기 신호가 오지 않는 브라우저를 위한 대비 */
function goBack(){if(!shownOn) return; hide(); pushed=false; var b=C&&C.back, f=nextFn; nextFn=null; if(b) b(); if(f) f();}
async function logout(){if(H().askOut&&!H().askOut()) return; var b=$('#anm-out'); if(b) b.disabled=true; await Promise.race([flush(),new Promise(function(r){setTimeout(r,4000);})]); (H().leaveNow||H().leave)();}
function close(){hide(); pushed=false; C=null; R={}; rev=-1; tok=''; loaded=false; V=null; REP={}; WN={}; RO={}; ST={k:'load',at:0};} /* 관리자 로그아웃: 이 기기에 자료를 남기지 않습니다 */
window.addEventListener('popstate',function(e){if(shownOn&&!(e.state&&e.state.anm)) goBack();});
document.addEventListener('visibilitychange',function(){if(shownOn&&document.visibilityState!=='hidden') pull();});
window.HAAnmeldung={open:open,close:close,count:count,logic:LOGIC};
})(typeof globalThis==='undefined'?this:globalThis);
