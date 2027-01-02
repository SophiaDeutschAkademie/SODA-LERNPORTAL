/* 눈치코치 출시 안내와 이름 투표 (2027-01-02 선생님 요청)
   - 출시 팝업: 로그인하면 한 번 나옵니다. 닫으면 그 기기에서는 다시 나오지 않습니다(localStorage soda-portal:neu, 학생 파일 id별).
   - NEW: 학습 진행하기의 눈치코치 배너에서 이름 옆에 5일 동안 나옵니다.
   - 이름 투표: 팝업과 눈치코치 배너 아래에서 엽니다. 익명이고 한 사람이 한 번입니다. 서버는 umfrage-server/입니다.
   - 관리자 화면: 머리글의 「이름 투표 결과」.
   여는 날은 NEU.von에 적습니다. 비어 있으면 학생에게 아무것도 나오지 않습니다. 기간은 모두 von부터 셉니다.
   미리 보기: 포탈 주소에 ?neu=1을 붙이면 von과 상관없이 보이고, 투표는 보내지 않습니다.
   창은 공지사항 창(index.html의 ntShow)을 같이 씁니다. 그래서 바깥 누르기, ×, Esc, 휴대폰의 뒤로 가기로 닫힙니다. */
(function(){
var NEU={
 von:'',                 /* 눈치코치를 연 때. 예: '2027-01-05T09:00:00+09:00' */
 tagNeu:5,               /* NEW를 보이는 날수 */
 tagPop:14,              /* 팝업을 보이고 투표를 받는 날수. 서버의 BIS와 맞춥니다 */
 tagErg:60,              /* 관리자 화면에 결과 버튼을 두는 날수 */
 video:'',               /* 소개 영상. 예: 'nunchikochi/intro.mp4'. 비어 있으면 영상 칸이 없습니다 */
 bild:'',                /* 영상의 첫 그림 */
 api:'https://soda-umfrage.windschlaf.workers.dev'
};
/* 이름 후보. 번호(n1~n5)는 서버의 표 수와 이어지므로 투표를 시작한 뒤에는 바꾸지 않습니다 */
var NAMEN=[
 ['n1','톡톡소다','소다처럼 톡톡, 어깨를 톡톡. 먼저 말을 거는 코치'],
 ['n2','소다코치','소피아 독일어학원(SODA)의 학습 코치'],
 ['n3','소다플랜','시험일까지 계획(Plan)을 짜 주고 이끄는 코치'],
 ['n4','소다메이트','혼자 공부할 때 옆에 있는 짝'],
 ['n5','소다 눈치코치','지금 이름에 SODA를 더한 것. 알아채고 챙겨 주는 코치']
];
var KEY='soda-portal:neu', TAG=86400000, VOR=/[?&]neu=1(&|$)/.test(location.search), da={}, folge=null, gezeigt=false;
function H(){return window.HA;}
function in_(tage){var v=Date.parse(NEU.von), t=Date.now(); return VOR||(t>=v&&t<v+tage*TAG);}
function sess(){var s=H()&&H().session(); return s&&!(s.data&&s.data.role==='admin')?s:null;}
function map(){try{var o=JSON.parse(localStorage.getItem(KEY)||'{}'); return o&&typeof o==='object'?o:{};}catch(e){return {};}}
/* p 팝업을 닫음, w 투표함. 무엇을 골랐는지는 이 기기에도 남기지 않습니다 */
function merk(k){
 var s=sess(), m; if(!s||VOR) return;
 m=map(); m[s.sid]=m[s.sid]||{}; m[s.sid][k]=1;
 try{localStorage.setItem(KEY,JSON.stringify(m));}catch(e){}
}
function hat(k){var s=sess(); return !!s&&!VOR&&!!(map()[s.sid]||{})[k];}
function call(p,b){
 var s=H().session(), o={sid:s.sid,k:H().b64e(s.kb)}, c=window.AbortController?new AbortController():null, to=setTimeout(function(){if(c) c.abort();},15000);
 for(var x in b) o[x]=b[x];
 return fetch(NEU.api+p,{method:'POST',body:JSON.stringify(o),signal:c?c.signal:undefined}).then(function(r){return r.json();}).then(function(j){clearTimeout(to);return j;},function(){clearTimeout(to);return {ok:false,why:'net'};});
}

/* ---------- 팝업 ---------- */
function popup(){
 H().notice.show({title:'새로운 기능',mode:'neu',zu:function(){merk('p');},render:start});
}
function start(bd){
 bd.innerHTML='<div class="neu">'
  +(NEU.video?'<video controls playsinline preload="metadata"'+(NEU.bild?' poster="'+NEU.bild+'"':'')+' src="'+NEU.video+'" aria-label="눈치코치 소개 영상"></video>':VOR?'<div class="neu-v">소개 영상 자리</div>':'')
  +'<h3>눈치코치를 시작합니다</h3><p>오늘 무엇을 공부할지 정해 주고, 목표까지 꾸준히 공부하도록 이끌어 주는 코치입니다.</p>'
  +(NEU.video?'':'<ul><li>날마다 할 공부와 순서를 정해 줍니다.</li><li>며칠 쉬어도 계획을 다시 짜서 이어 가게 합니다.</li><li>자주 틀리는 것을 찾아 다시 연습하게 합니다.</li></ul>')
  +'<p class="k">수강 중에는 무료입니다.</p>'
  +'<a class="neu-b" href="/SODA-LERNPORTAL/nunchikochi/" target="_blank" rel="noopener">눈치코치 열기</a>'
  +(hat('w')?'':'<button type="button" class="neu-b zwei" id="neu-w">이름 투표하기</button>')+'</div>';
 bd.querySelector('a').addEventListener('click',function(){setTimeout(function(){H().notice.close();},0);});
 var w=bd.querySelector('#neu-w'); if(w) w.addEventListener('click',function(){merk('p'); wahl();});
}
/* 첫 화면과 학습 진행하기를 그린 뒤에 부릅니다. 다른 창이 열려 있으면 띄우지 않습니다 */
function zeig(){
 if(!in_(NEU.tagPop)||gezeigt&&VOR) return;
 setTimeout(function(){
  if(!sess()||!H().student()||hat('p')||H().notice.mode()||document.querySelector('.a2hs-sheet:not([hidden])')) return;
  gezeigt=true; popup();
 },300);
}

/* ---------- 투표 ---------- */
function wahl(){
 H().notice.show({title:'이름 투표',mode:'neu',render:function(bd){
  if(hat('w')){fertig(bd,'이미 투표했습니다.'); return;}
  if(VOR){formular(bd); return;}
  bd.innerHTML='<div class="nt-empty" role="status">불러오고 있습니다.</div>';
  call('/stand').then(function(j){
   if(!document.contains(bd)||H().notice.mode()!=='neu') return;
   if(!j.ok) fehler(bd,j.why);
   else if(j.da){merk('w'); fertig(bd,'이미 투표했습니다.');}
   else if(!j.offen) fertig(bd,'투표가 끝났습니다.');
   else formular(bd);
  });
 }});
}
function fehler(bd,why){
 bd.innerHTML='<div class="nt-empty" role="alert">'+(why==='login'?'로그인을 확인하지 못했습니다. 로그아웃한 뒤 다시 로그인해 주십시오.':'투표를 불러오지 못했습니다. 인터넷 연결을 확인하십시오.<br><button type="button" class="btn">다시 불러오기</button>')+'</div>';
 var b=bd.querySelector('button'); if(b) b.addEventListener('click',wahl);
}
function fertig(bd,t){
 bd.innerHTML='<div class="neu"><p class="neu-ok" role="status" tabindex="-1">'+t+'</p><button type="button" class="neu-b" data-ntx>닫기</button></div>';
 bd.querySelector('.neu-ok').focus();
 Array.prototype.forEach.call(document.querySelectorAll('.neu-l'),function(x){if(!VOR) x.hidden=true;});
}
function formular(bd){
 /* 앞에 있는 이름이 더 많이 뽑히지 않도록 학생마다 순서를 섞습니다. 창을 다시 열어도 순서는 그대로입니다 */
 if(!folge){folge=NAMEN.slice(); for(var i=folge.length-1;i>0;i--){var j=Math.floor(Math.random()*(i+1)), x=folge[i]; folge[i]=folge[j]; folge[j]=x;}}
 var E=H().esc;
 bd.innerHTML='<form class="neu" novalidate><fieldset><legend>코치의 이름으로 무엇이 좋습니까?</legend><p class="k">익명 투표입니다. 누가 무엇을 골랐는지 저장하지 않습니다.</p>'
  +folge.map(function(n){return '<label class="neu-o"><input type="radio" name="w" value="'+n[0]+'"><span><b>'+E(n[1])+'</b><small>'+E(n[2])+'</small></span></label>';}).join('')
  +'<label class="neu-o"><input type="radio" name="w" value="x"><span><b>기타</b><small>직접 입력</small></span></label>'
  +'<div class="neu-t" hidden><input type="text" id="neu-t" maxlength="20" autocomplete="off" aria-label="원하는 이름" placeholder="원하는 이름 (20자까지)"><p class="k">선생님만 봅니다. 본인 이름이나 연락처는 적지 마십시오.</p></div></fieldset>'
  +'<p class="neu-e" role="alert"></p><button type="submit" class="neu-b">투표하기</button><p class="k m">한 번만 투표할 수 있고, 투표한 뒤에는 바꿀 수 없습니다.</p></form>';
 var f=bd.querySelector('form'), t=bd.querySelector('#neu-t'), e=bd.querySelector('.neu-e'), b=bd.querySelector('.neu-b');
 f.addEventListener('change',function(ev){if(ev.target.name!=='w') return; e.textContent=''; var x=ev.target.value==='x'; bd.querySelector('.neu-t').hidden=!x; if(x) t.focus();});
 f.addEventListener('submit',function(ev){
  ev.preventDefault();
  var r=f.querySelector('input[name=w]:checked'), v=t.value.trim();
  if(!r){e.textContent='이름을 하나 골라 주십시오.'; return;}
  if(r.value==='x'&&!v){e.textContent='원하는 이름을 적어 주십시오.'; t.focus(); return;}
  if(VOR){fertig(bd,'투표했습니다. 고맙습니다.<br><small>미리 보기라서 표는 저장하지 않았습니다.</small>'); return;}
  b.disabled=true; e.textContent='';
  call('/stimme',{w:r.value,t:r.value==='x'?v:''}).then(function(j){
   if(j.ok||j.why==='da') merk('w');
   if(!document.contains(f)) return;
   if(j.ok) fertig(bd,'투표했습니다. 고맙습니다.');
   else if(j.why==='da') fertig(bd,'이미 투표했습니다.');
   else if(j.why==='zu') fertig(bd,'투표가 끝났습니다.');
   else{b.disabled=false; e.textContent=j.why==='login'?'로그인을 확인하지 못했습니다. 로그아웃한 뒤 다시 로그인해 주십시오.':'투표를 보내지 못했습니다. 인터넷 연결을 확인하고 다시 눌러 주십시오.';}
  });
 });
}

/* ---------- 관리자 화면의 결과 ---------- */
function ergebnis(){
 H().notice.show({title:'이름 투표 결과',mode:'neu',render:function(bd){
  bd.innerHTML='<div class="nt-empty" role="status">불러오고 있습니다.</div>';
  call('/ergebnis').then(function(j){
   if(!document.contains(bd)||H().notice.mode()!=='neu') return;
   var E=H().esc;
   if(!j.ok){bd.innerHTML='<div class="nt-empty">결과를 불러오지 못했습니다. 인터넷 연결을 확인한 뒤 다시 열어 주십시오.</div>'; return;}
   if(!j.w){bd.innerHTML='<div class="nt-empty">지금까지 '+j.n+'명이 투표했습니다.<br>누구의 표인지 짐작할 수 없도록 '+j.min+'명부터 결과를 보여 줍니다.</div>'; return;}
   var L=NAMEN.map(function(n){return [n[1],j.w[n[0]]||0];}).concat([['기타',j.w.x||0]]), mx=Math.max.apply(null,L.map(function(x){return x[1];}));
   bd.innerHTML='<div class="neu"><p class="k">'+j.n+'명이 투표했습니다. '+(j.offen?'아직 투표를 받고 있습니다.':'투표가 끝났습니다.')+'</p><ul class="neu-r">'
    +L.sort(function(a,b){return b[1]-a[1];}).map(function(x){return '<li><span>'+E(x[0])+'</span><i style="width:'+Math.round(x[1]/mx*100)+'%"'+(x[1]?'':' hidden')+'></i><b>'+x[1]+'표</b></li>';}).join('')+'</ul>'
    +(j.t.length?'<h3>기타에 적은 이름</h3><ul>'+j.t.map(function(x){return '<li>'+E(x)+'</li>';}).join('')+'</ul>':'')+'</div>';
  });
 }});
}

document.addEventListener('click',function(e){var t=e.target.closest&&e.target.closest('[data-neu]'); if(!t) return; if(t.getAttribute('data-neu')==='w') wahl(); else ergebnis();});
window.HANeu={
 zeig:zeig,
 tag:function(k){return k==='nk'&&in_(NEU.tagNeu)?' <em class="neu-tag">NEW</em>':'';},
 link:function(){return in_(NEU.tagPop)&&!hat('w')?'<button type="button" class="neu-l" data-neu="w">이 코치의 이름 투표하기</button>':'';},
 adm:function(){return NEU.von&&in_(NEU.tagErg)?'<button type="button" class="btn go" data-neu="e">이름 투표 결과</button>':'';}
};
})();
