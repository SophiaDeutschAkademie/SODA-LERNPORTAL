/* SODA-LERNPORTAL(학습 포탈) 리포트 내려받기
   학생이 「나의 학습 기록 보기」에서 자신의 리포트를 카테고리별(과제 첨삭 · VOKA · GRAMMATIK · 시험 준비 · TRAINING)로 하나씩,
   또는 전체를 한 파일로 내려받습니다.
   - 내려받는 파일은 인터넷 없이 열리는 HTML 파일 하나입니다. 맨 위에 목차가 있고, 리포트 제목을 누르면 펼쳐집니다.
   - 리포트는 포탈 화면에서 보는 것과 같은 원본이며, 파일은 학생 브라우저 안에서 만들어집니다. 서버로 보내는 값은 없습니다.
   - 어떤 리포트를 어느 분류에 넣을지는 index.html의 화면 함수(itemsFor, vokaOf, trOf 등)를 그대로 따릅니다.
     그래서 화면에 보이는 리포트와 내려받는 리포트가 같습니다. */
(function(){
'use strict';

function esc(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}
function g(n){var H=window.HAData; if(!H||typeof H[n]!=='function') throw new Error('HAData.'+n); return H[n];}
function today(){var t=new Date(),p=function(n){return (n<10?'0':'')+n;};return t.getFullYear()+'-'+p(t.getMonth()+1)+'-'+p(t.getDate());}

/* 분류별 리포트 목록: [{key, name, groups:[{name, items:[{label,title,date,html}]}]}] */
function collect(d){
 var cats=[], G=function(a){return a&&a.length?a:null;};
 function item(r,label){return {label:label,title:String(r.title||''),date:String(r.date||''),html:String(r.html||'')};}
 function add(key,name,groups){groups=groups.filter(function(x){return x.items.length;}); if(groups.length) cats.push({key:key,name:name,groups:groups});}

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

/* 파일 이름: 글자·숫자·공백·마침표·붙임표만 씁니다(밑줄 없음) */
function fileName(parts){
 return parts.join(' ').replace(/[^\p{L}\p{N} .\-]/gu,' ').replace(/\s+/g,' ').trim()+'.html';
}

/* 내려받는 HTML 파일 하나를 만듭니다. 리포트는 JSON으로 담아 두고, 제목을 눌러 펼칠 때 틀(iframe) 안에 그립니다 */
function buildDoc(name,title,cats,stamp){
 var total=cats.reduce(function(n,c){return n+c.count;},0), data=[], idx=0, toc='', body='';
 cats.forEach(function(c,ci){
  toc+='<li><a href="#c'+ci+'">'+esc(c.name)+'</a><span>'+c.count+'개</span></li>';
  body+='<section class="cat" id="c'+ci+'"><h2>'+esc(c.name)+'<small>'+c.count+'개</small></h2>';
  c.groups.forEach(function(gr){
   if(gr.name) body+='<h3>'+esc(gr.name)+'</h3>';
   gr.items.forEach(function(it){
    var open=total===1?' open':'';
    body+='<details class="rp" data-i="'+idx+'"'+open+'><summary><span class="tn">'+esc(it.label)+'</span><span class="tt">'+esc(it.title||c.name)+'</span>'+(it.date?'<small>'+esc(it.date)+'</small>':'')+'</summary><div class="rb"></div></details>';
    data.push(it.html); idx++;
   });
  });
  body+='</section>';
 });
 /* JSON 안의 "<"는 <로 바꿔 스크립트 태그가 끊기지 않게 합니다 */
 var json=JSON.stringify(data).replace(/</g,'\\u003c').replace(new RegExp('\\u2028','g'),'\\u2028').replace(new RegExp('\\u2029','g'),'\\u2029');
 return '<!DOCTYPE html>\n<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
  +'<title>'+esc(name+' '+title)+'</title>'
  +'<style>'
  +':root{--bg:#f6f5f2;--card:#fff;--ink:#262220;--mute:#6b665f;--line:#e3e0d8;--acc:#2E3A55;--accbg:#e1e5ee}'
  +'*{box-sizing:border-box}html{-webkit-text-size-adjust:100%}'
  +'body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.65 -apple-system,BlinkMacSystemFont,"Apple SD Gothic Neo","Malgun Gothic","Noto Sans KR",sans-serif}'
  +'.wrap{max-width:960px;margin:0 auto;padding:20px 14px 60px}'
  +'.hero{background:var(--acc);color:#fff;border-radius:14px;padding:22px 20px;margin:0 0 14px}'
  +'.hero .ey{margin:0 0 4px;font-size:12.5px;letter-spacing:.08em;opacity:.8}'
  +'.hero h1{margin:0;font-size:22px;line-height:1.35}'
  +'.hero p{margin:8px 0 0;font-size:14px;opacity:.85}'
  +'.toc{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:14px 16px;margin:0 0 14px}'
  +'.toc h2{margin:0 0 6px;font-size:15px}'
  +'.toc ul{list-style:none;margin:0;padding:0}'
  +'.toc li{display:flex;justify-content:space-between;gap:10px;padding:7px 0;border-top:1px solid var(--line);font-size:15px}'
  +'.toc li:first-child{border-top:0}.toc a{color:var(--acc);font-weight:700;text-decoration:none}.toc span{color:var(--mute);font-size:14px}'
  +'.bar{display:flex;gap:8px;margin:0 0 14px}'
  +'.bar button{border:1.5px solid var(--acc);background:#fff;color:var(--acc);border-radius:10px;padding:8px 14px;font-weight:600;font-size:14px;cursor:pointer}'
  +'.bar button:hover{background:var(--accbg)}'
  +'.cat h2{margin:24px 0 8px;font-size:19px;display:flex;align-items:baseline;gap:8px;scroll-margin-top:12px}'
  +'.cat h2 small,.rp small{color:var(--mute);font-weight:500;font-size:13px}'
  +'.cat h3{margin:16px 0 6px;font-size:15px;color:var(--acc)}'
  +'.rp{background:var(--card);border:1px solid var(--line);border-radius:12px;margin:0 0 8px;overflow:hidden}'
  +'.rp summary{display:flex;align-items:baseline;gap:10px;padding:12px 14px;cursor:pointer;list-style:none}'
  +'.rp summary::-webkit-details-marker{display:none}'
  +'.rp summary::after{content:"+";margin-left:auto;color:var(--mute);font-weight:700;font-size:18px;line-height:1}'
  +'.rp[open] summary::after{content:"\\2212"}'
  +'.rp[open] summary{border-bottom:1px solid var(--line);background:#fbfaf8}'
  +'.rp .tn{font-weight:700;color:var(--acc);white-space:nowrap}.rp .tt{font-weight:600}'
  +'.rb iframe{display:block;width:100%;border:0;height:420px;background:#fff}'
  +'@media print{.bar{display:none}.rp{break-inside:auto}}'
  +'</style></head><body><div class="wrap">'
  +'<div class="hero"><p class="ey">SOPHIA DEUTSCH AKADEMIE</p><h1>'+esc(name)+' · '+esc(title)+'</h1><p>리포트 '+total+'개 · 내려받은 날 '+esc(stamp)+'</p></div>'
  +(cats.length>1?'<nav class="toc" aria-label="목차"><h2>목차</h2><ul>'+toc+'</ul></nav>':'')
  +(total>1?'<div class="bar"><button type="button" id="all">모두 펼치기</button><button type="button" id="none">모두 접기</button></div>':'')
  +'<main>'+body+'</main></div>'
  +'<script id="rd" type="application/json">'+json+'</script>'
  +'<script>(function(){'
  +'var D=JSON.parse(document.getElementById("rd").textContent);'
  +'function fit(f){try{var doc=f.contentDocument;if(!doc)return;var y=window.scrollY;f.style.height="1px";f.style.height=Math.max(300,Math.ceil(Math.max(doc.documentElement.scrollHeight,doc.documentElement.getBoundingClientRect().height)))+"px";if(window.scrollY!==y)window.scrollTo(0,y);}catch(e){}}'
  +'function show(el){'
  +'var b=el.querySelector(".rb");if(!b||b.firstChild)return;'
  +'var f=document.createElement("iframe");f.setAttribute("sandbox","allow-scripts allow-same-origin allow-modals allow-popups");f.title="리포트";'
  +'f.onload=function(){var doc=f.contentDocument;if(!doc)return;try{doc.documentElement.style.overflowY="hidden";}catch(e){}fit(f);try{new ResizeObserver(function(){fit(f);}).observe(doc.body);}catch(e){setInterval(function(){fit(f);},800);}'
  +'doc.addEventListener("click",function(ev){var a=ev.target.closest&&ev.target.closest(\'a[href^="#"]\');if(!a)return;var t=doc.getElementById(a.getAttribute("href").slice(1));if(!t)return;ev.preventDefault();window.scrollTo({top:t.getBoundingClientRect().top+f.getBoundingClientRect().top+window.scrollY-12,behavior:"smooth"});});};'
  +'f.srcdoc=D[+el.dataset.i];b.appendChild(f);}'
  +'var all=document.querySelectorAll("details.rp");'
  +'all.forEach(function(el){if(el.open)show(el);el.addEventListener("toggle",function(){if(el.open)show(el);});});'
  +'var a=document.getElementById("all"),n=document.getElementById("none");'
  +'if(a)a.onclick=function(){all.forEach(function(el){el.open=true;});};'
  +'if(n)n.onclick=function(){all.forEach(function(el){el.open=false;});};'
  +'window.addEventListener("resize",function(){document.querySelectorAll(".rb iframe").forEach(fit);});'
  +'})();<\/script></body></html>';
}

function save(fname,html){
 var u=URL.createObjectURL(new Blob([html],{type:'text/html;charset=utf-8'})), a=document.createElement('a');
 a.href=u; a.download=fname; a.rel='noopener'; a.style.display='none';
 document.body.appendChild(a); a.click();
 setTimeout(function(){document.body.removeChild(a);URL.revokeObjectURL(u);},4000);
}

/* 화면 위쪽에 두는 접이식 카드. 리포트가 하나도 없으면 아무것도 보이지 않습니다 */
function panelHtml(d){
 var cats; try{cats=collect(d);}catch(e){return '';}
 if(!cats.length) return '';
 var total=cats.reduce(function(n,c){return n+c.count;},0);
 var h='<details class="card dlcard" id="dlc"><summary><span>리포트 내려받기</span><small>'+total+'개</small></summary><div class="dlbody">'
  +'<button type="button" class="btn dlall" data-k="all">전체 한 파일로 받기<small>리포트 '+total+'개</small></button>';
 if(cats.length>1){
  h+='<div class="dlgrid">';
  cats.forEach(function(c){h+='<button type="button" class="btn" data-k="'+esc(c.key)+'">'+esc(c.name)+'<small>'+c.count+'개</small></button>';});
  h+='</div>';
 }
 h+='<p class="note">받은 파일은 인터넷 없이도 열립니다. 파일을 열고 리포트 제목을 누르면 펼쳐집니다.</p><p class="note dlmsg" id="dlm" role="status" hidden></p></div></details>';
 return h;
}

function bind(d){
 var root=document.getElementById('dlc'); if(!root) return;
 root.addEventListener('click',function(e){
  var b=e.target.closest&&e.target.closest('button[data-k]'); if(!b) return;
  var m=document.getElementById('dlm');
  try{
   var cats=collect(d), k=b.dataset.k, sel=k==='all'?cats:cats.filter(function(c){return c.key===k;});
   if(!sel.length) return;
   var name=String(d.name||'학생'), stamp=today();
   var title=k==='all'?'학습 리포트 전체':sel[0].name+' 리포트';
   save(fileName([name,title,stamp]),buildDoc(name,k==='all'?'학습 리포트 전체':sel[0].name+' 리포트',sel,stamp));
   if(m){m.hidden=false;m.textContent='「'+(k==='all'?'전체':sel[0].name)+'」 파일을 만들었습니다. 내려받은 파일 목록을 확인해 주십시오.';}
  }catch(err){
   if(m){m.hidden=false;m.textContent='파일을 만들지 못했습니다. 화면을 새로 고친 뒤 다시 시도해 주십시오.';}
  }
 });
}

window.HADownload={panelHtml:panelHtml,bind:bind,collect:collect,buildDoc:buildDoc,fileName:fileName};
})();
