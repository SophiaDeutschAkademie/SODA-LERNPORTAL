/* SODA-LERNPORTAL(학습 포탈) 성취 평가
   - 학생 화면 위쪽의 "레벨 도달 예상": 학생 파일의 기록(과제, VOKA 리포트, 시험 준비, TRAINING)과 학습 앱 기록(achieve-rec.js)으로
     각 레벨에 도달하는 때와 예상 범위를 계산합니다.
   - "성취 평가" 탭: 학생이 과제 이행률, 정답률, 추가 자습, 단어 암기 등을 바꿔 가며 직접 계산합니다.
   계산은 모두 이 브라우저 안에서 하고, 어떤 값도 밖으로 보내지 않습니다. 계산에 쓰는 기록과 값을 정한 까닭은 README 「성취 평가」에 있습니다.

   과정 기간은 학원 홈페이지의 수업 안내와 같게 A2 8주 · B1 12주 · B2 20주입니다(아래 levels 의 wk).
   한 레벨에 도달했다고 보는 기준(수료 기준)은 네 가지를 모두 채운 때입니다.
   1) 과제(p): 그 과정에서 얻은 과제 점수(이행률 × 정답률)의 합이 과정 기간에 나오는 과제의 64% 이상
   2) 영역별 점수(a): 여섯 영역(과 말하기) 하나하나가 과정 기간에 나오는 과제의 48% 이상(과제의 80%를 내고 60%를 맞힌 값)
   3) 필수 단어(v): 기억하는 단어와 수업·과제에서 익힌 단어의 합이 레벨마다 정한 수(아래 vn) 이상
   4) 학습 시간(h): 레벨마다 정한 최소 학습 시간(아래 minRatio) 이상
   3)과 4)는 기준 학생(과제의 80%를 내고 80%를 맞히며 단어를 하루 10개 외움)이 과정 기간을 마칠 때까지 쌓는 양의 85%입니다.
   모의고사와 훈련 점수가 있으면 그 영역에서 지금까지 채운 만큼을 시험 점수와 섞어 고칩니다(높으면 앞당겨지고 낮으면 늦어짐).
   추가 자습은 과제 점수가 쌓이는 빠르기에 곱합니다. 한 주에 쌓이는 점수는 한 챕터 분량까지입니다.
   화면에 나오는 예상은 값을 200번 바꾸어 계산한 결과의 가운데 값입니다(아래 「예상과 범위」). */
(function(){
'use strict';
/* 과정 기간, 과제 분량, 단어장을 바꾸면 아래 levels 의 값을 함께 고칩니다.
   wk: 과정 기간(주). 학원 홈페이지의 수업 안내에 적힌 기간과 같게 둡니다. 한 주에 한 챕터를 하므로 그 기간에 하는 챕터 수이기도 합니다.
       학습 앱에 올라와 있는 챕터 수(A2 18 · B1 24 · B2 21)가 아니므로 챕터를 더해도 바꾸지 않습니다.
   hw: 한 챕터 과제의 평균 시간(분, Übungen 의 4일 계획에 적힌 시간), classMin: 한 주 수업 시간(80분 + 50분),
   vt: 시험용 단어 누계(SODA-Lehrwerk vokalab/data/words.js 에서 x 가 붙은 단어 수를 레벨 순서로 더한 값) */
var C={"wpm":4.333333333333333,"gramMonths":2.0,"gramClassH":21.3333,"gramHwH":41.3472,"gramSessions":16,"classMin":130,"a1":{"need":168.0,"g":0.3403,"c":1.0},"saving":0.5,"rho":2.5,"crit":{"theta":0.64,"hRef":0.8,"sRef":0.8,"mulRef":0.75},"levels":[{"name":"A2","hw":258.9,"wk":8,"need":168.0,"g":0.3403,"c":0.9242,"vt":1608},{"name":"B1","hw":271.5,"wk":12,"need":264.0,"g":0.3369,"c":0.692,"vt":3205},{"name":"B2","hw":322.1,"wk":20,"need":240.0,"g":0.3566,"c":0.375,"vt":4205}]};
/* 기록에서 앞으로의 흐름을 구할 때 쓰는 값(근거는 README 「값을 정한 까닭」) */
var X={
 win:16,                                    /* 과제와 점수를 보는 기간(주) */
 hlH:4,hlS:6,hlB:8,hlW:2,hlE:3,hlT:8,       /* 기록의 비중이 절반이 되는 데 걸리는 주 수: 이행률, 점수, 점수의 변화, 단어, 자습 시간, 시험 점수 */
 phi:0.92,tb:0.008,sig:0.06,bmax:0.0104,    /* 점수의 변화: 한 주마다 92%로 줄어들게 하고, 한 주 0.8%p 안팎을 보통으로 봅니다. 모두 더해 12%p까지 */
 amin:0.75,                                 /* 영역 하나가 채워야 하는 몫: 과제 기준(64%)의 75% = 48% */
 cov:0.8,                                   /* 끝낸 단어장에서 기억하는 것으로 보는 비율 */
 fit:0.85,                                  /* 필수 단어와 최소 학습 시간의 기준: 기준 학생이 과정 기간을 마칠 때까지 쌓는 양의 85% */
 ret0:0.75,retN:20,                         /* 외운 단어를 복습 때 기억하는 비율의 기본값과 그 무게(단어 수) */
 tau0:1.5,tauN:100,                         /* 단어 하나에 드는 시간(분)의 기본값과 그 무게(단어 수) */
 pass:0.6,start:0.3,tadj:0.05,omax:0.7      /* 시험 점수: 60%면 그 영역을 채운 것, 30%면 과정을 시작하는 것. 훈련 점수에 더하는 값, 시험 점수를 섞는 비율의 위쪽 끝 */
};
var LV=C.levels; LV.forEach(function(L){L.tRef=C.classMin+C.crit.hRef*L.hw;});   /* 과제의 80%를 내는 학생의 한 주 수업·과제 시간(분) */
var GW=C.gramMonths*C.wpm, DG=C.gramClassH+C.gramHwH, TH=C.crit.theta, EPS=1e-9;
var NAMES=['A2','B1','B2'], REG=['A2','B1','B2'], BASE=['grammar','vocab','reading','listening','satz','writing'];
var AN=['문법','어휘','독해','듣기','문장 만들기','작문','말하기'];   /* BASE의 이름과 말하기(6) */
var INC=[LV[0].vt,LV[1].vt-LV[0].vt,LV[2].vt-LV[1].vt];   /* 레벨별 필수 단어 수: A2 1,608 · B1 1,597 · B2 1,000 */
var WIN=8;            /* VOKA 리포트의 최근 흐름을 보는 기간, 과제를 쉬고 있는지 보는 기간(주) */
var W_DEF=70;         /* 단어 기록이 없을 때의 단어 암기 값(주) */
var W_MAX=490;        /* 단어 암기 값의 위쪽 끝(하루 70개) */
var W_TOP=700;        /* Vokalab에서 정할 수 있는 주간 목표의 위쪽 끝(하루 100개). 기록에서 구한 값은 여기까지 씁니다 */
var E_MAX=600;        /* 추가 자습 값의 위쪽 끝(주, 분) */
var CUM_Y=700;        /* 리포트의 "x / y"에서 y가 이보다 크면 주차 단어 수가 아니라 누계로 봅니다 */
var DAY=86400000, CAPY=10;
var NOW=null;         /* 시험용: 오늘 날짜를 고정할 때만 씁니다 */
var VC=(typeof WeakMap!=='undefined')?new WeakMap():null;   /* 읽은 VOKA 리포트의 단어 수 */
function clip(x,a,b){return x<a?a:x>b?b:x;}
function mean(a){var t=0,i;for(i=0;i<a.length;i++)t+=a[i];return a.length?t/a.length:0;}
function half(w,hl){return Math.pow(0.5,w/hl);}   /* w주 전 기록의 비중 */
function copy(o){var r={},k;for(k in o)r[k]=o[k];return r;}

/* 레벨마다의 필수 단어 수(vn, 누계)와 최소 학습 시간(minRatio, 기준 시간에 대한 비율)을 과정 기간(wk)에서 구합니다.
   기준 학생: 과제의 80%를 내고 80%를 맞히며, 단어를 한 주에 70개 외워 75%를 기억하고 단어 하나에 1.5분을 씀(기록이 없을 때의 값과 같음).
   V는 이 학생이 문법 과정부터 쌓는 단어(기억하는 단어 + 수업·과제에서 익힌 단어), T는 문법 과정 뒤의 학습 시간(문법 과정에서 외운 단어의 시간 포함)입니다 */
(function(){
 var h=C.crit.hRef, wr=W_DEF*X.ret0, vt=W_DEF*X.tau0/60, V=wr*GW+C.rho*(C.gramClassH+h*C.gramHwH), T=vt*GW, R=reqs(h,0);
 LV.forEach(function(L,i){var cw=L.tRef/60; V+=(wr+C.rho*cw)*L.wk; T+=(cw+vt)*L.wk; L.vn=10*Math.round(X.fit*V/10); L.minRatio=X.fit*T/R.ref[i];});
})();

/* ---------- 계산 ---------- */
/* 문법 과정의 부스터와 학습 시간의 범위(누계): 최소, 기준 */
function reqs(h,e){
 var done=C.gramClassH+h*C.gramHwH+e/60*GW, m=Math.min(1,done/DG), surplus=Math.max(0,done-DG);
 var k=C.saving*m, redA1=C.a1.need*C.a1.g*C.a1.c*k;
 var red=[redA1+LV[0].need*LV[0].g*LV[0].c*k, LV[1].need*LV[1].g*LV[1].c*k, LV[2].need*LV[2].g*LV[2].c*k];
 var base=[C.a1.need+LV[0].need, LV[1].need, LV[2].need], ref=[], mn=[], acc=0, i;
 for(i=0;i<3;i++){acc+=base[i]-red[i];ref.push(acc*C.crit.mulRef);mn.push(ref[i]*(LV[i].minRatio||0));}
 return {m:m,surplus:surplus,ref:ref,min:mn};
}
/* 지금까지 외운 단어 가운데 기억하는 단어: 복습에서 다시 맞힌 단어(c)는 모두, 나머지는 기억 비율(ret)만큼. 레벨마다 그 레벨의 필수 단어 수까지 인정합니다.
   끝낸 단어장(full)은 적어도 80%(X.cov)는 기억하는 것으로 봅니다 */
function keptWords(Vk,ret){var t=0,j,x,k;for(j=0;j<3;j++){x=Vk[j];k=x.c+ret*(x.v-x.c);if(x.full)k=Math.max(k,X.cov*INC[j]);t+=Math.min(INC[j],k);}return t;}
function knownHours(Vk,from,tau){var t=0,j;for(j=from;j<3;j++)t+=Math.min(INC[j],Vk[j].v);return t*tau/60;}
/* 지금 점수의 변화(b, 한 주)가 이어질 때 t주 뒤까지 달라지는 점수. 변화는 한 주마다 phi배로 줄어듭니다 */
function shiftAt(b,t){return b?b*X.phi*(1-Math.pow(X.phi,t))/(1-X.phi):0;}
/* 시험 점수(0~1)가 그 레벨에서 채운 몫으로 얼마인지: 30%면 0, 60%면 1 */
function fillOf(p){return clip((p-X.start)/(X.pass-X.start),0,1);}
/* 지금 위치에서 B2까지.
   pos = {start:'G'|0|1|2, g0:문법 과정에서 지난 주 수, W:지금 과정에서 지난 주 수,
          P:[지금 과정에서 영역마다 얻은 과제 점수(챕터 단위, 내지 않은 영역은 0)] × 6,
          Q:[영역마다 낸 과제 수 × 그 영역의 평균 정답률] × 6과 말하기(없으면 null),
          Vk:[{v 외운 단어, c 복습에서 다시 맞힌 단어, full 끝낸 단어장} × A1-A2 · B1 · B2] 또는 없음}
   p = {h 과제 이행률, s 과제 점수, e 추가 자습(주, 분), w 단어 암기(주), ret 단어 기억 비율, tau 단어 하나의 시간(분),
        c:[영역마다 과제에 들어 있던 비율] × 6, d:[영역 점수와 평균의 차이] × 6, sp 과제의 말하기 점수(없으면 null), b 점수의 변화(주),
        drop 과정이 하나 오를 때의 점수 차이, ek:[추가 자습을 영역에 나눈 비율] × 6, tests:[레벨마다 [영역마다 {om 섞는 비율, f 채운 몫}]]}
   'G'와 0(A2)은 문법 과정을 지금 값대로 마친 상태에서 시작합니다. 1(B1)과 2(B2)는 그 과정에 들어올 때
   이전 레벨의 최소 학습 시간을 채운 상태에서 시작합니다(값을 바꿔도 지난 과정은 달라지지 않습니다).
   Vk가 있으면 세 단어장에서 외운 수를 그대로 셉니다. 지금 과정보다 낮은 단어장을 끝내지 않았으면 남은 단어도 외워야 합니다.
   Vk가 없으면 B1·B2는 이전 레벨의 필수 단어를 채운 상태에서 시작하고, 지난 주에도 같은 속도(w)로 외운 것으로 봅니다.
   돌려주는 t는 지금부터 센 주 수입니다. */
function project(pos,p){
 var R=reqs(p.h,p.e), G=pos.start==='G', first=G?0:pos.start, out=[], i, a, st, Vk=pos.Vk||null;
 var vt=p.w*p.tau/60, wr=p.w*p.ret, cwg=(C.gramClassH+p.h*C.gramHwH)/GW+p.e/60;
 var W=G?0:(pos.W||0), rem=G?Math.max(0,GW-(pos.g0||0)):0, cw0=(C.classMin+p.h*LV[first].hw+p.e)/60;
 /* 지금(문법 과정 학생은 A2 과정을 시작하는 때)의 학습 시간 H, 기억하는 단어 V, 수업·과제에서 익힌 단어 U */
 if(first===0) st={H:R.surplus+cw0*W+(Vk?knownHours(Vk,0,p.tau)+vt*rem:vt*(GW+W)),V:Vk?keptWords(Vk,p.ret)+wr*rem:wr*(GW+W),U:C.rho*(cwg*GW+cw0*W)};
 else st={H:R.min[first-1]+cw0*W+(Vk?knownHours(Vk,first,p.tau):vt*W),V:Vk?keptWords(Vk,p.ret):LV[first-1].vn+wr*W,U:C.rho*cw0*W};
 st.t=rem;
 var cb=mean(p.c), hs=cb>0?p.h/cb:0;        /* 영역을 빼고 낸 과제까지 센, 과제를 낸 비율 */
 for(i=first;i<3;i++){
  var L=LV[i], cw=(C.classMin+p.h*L.hw+p.e)/60, rH=cw+vt, rV=wr+C.rho*cw, cur=(i===first&&!G), tgt=TH*L.wk, mn=X.amin*tgt;
  var drop=(p.drop||0)*(i-first), hi=hs*((i>first&&p.late)||1), ts=(p.tests&&p.tests[i])||[], nA=(p.sp!=null||ts[6])?7:6;
  var P=[0,0,0,0,0,0], Q=[0,0,0,0,0,0,0], ka=[0,0,0,0,0,0], k7=1+p.e/L.tRef, ta=[0,0,0,0,0,0,0], bs=[0,0,0,0,0,0,0], m4=[0,0,0,0,0,0,0], m1=[0,0,0,0,0,0], s1, t1, left=0, tl=0, r1, q, x, sf, pw, flat, r0=null;
  for(a=0;a<6;a++){P[a]=cur&&pos.P?pos.P[a]:0;Q[a]=cur&&pos.Q?pos.Q[a]:0;ka[a]=1+p.e*p.ek[a]*6/L.tRef;}
  Q[6]=cur&&pos.Q?(pos.Q[6]!=null?pos.Q[6]:(Q[0]+Q[1]+Q[2]+Q[3]+Q[4]+Q[5])/6):0;
  /* 시험 점수를 섞습니다: 채운 몫 = (1 − om) × 과제로 채운 몫 + om × 시험 점수로 본 몫 */
  for(a=0;a<7;a++) if(ts[a]){x=ts[a].om; if(a<6) P[a]=(1-x)*P[a]+x*ts[a].f*tgt; Q[a]=(1-x)*Q[a]+x*ts[a].f*tgt;}
  s1=mean(P); var P0=s1; t1=s1>=tgt-EPS?0:null;
  for(a=0;a<nA;a++){ta[a]=Q[a]>=mn-EPS?0:null;if(ta[a]===null) left++;}
  /* 한 주씩 나아가며 과제 기준(t1)과 영역마다의 기준(ta)을 채우는 때를 찾습니다. 점수의 변화가 멈춘 뒤에는 한 번에 계산합니다.
     bs: 영역마다의 점수, m4 · m1: 한 주에 쌓이는 비율(m1은 과제에 들어 있던 비율까지 곱함), sf: 점수의 변화로 지금까지 달라진 점수 */
  for(a=0;a<7;a++){bs[a]=(a<6?p.s+p.d[a]:(p.sp!=null?p.sp:p.s))+drop; m4[a]=hi*(a<6?ka[a]:k7); if(a<6) m1[a]=m4[a]*p.c[a];}
  sf=shiftAt(p.b,st.t); pw=p.b*Math.pow(X.phi,st.t);
  while(t1===null||left||r0===null){
   flat=!p.b||st.t+tl>90; r1=0;
   for(a=0;a<nA;a++){
    x=bs[a]+sf; x=p.s>0?(x<0.05?0.05:x>1?1:x):0;
    if(a<6){q=m1[a]*x; r1+=q>1?1:q;}
    q=m4[a]*x; if(q>1) q=1;
    if(ta[a]===null){x=q>0?(mn-Q[a])/q:Infinity; if(x<=1||flat){ta[a]=tl+x;left--;} else Q[a]+=q;}
   }
   r1/=6; if(r0===null) r0=r1;
   if(t1===null){q=r1>0?(tgt-s1)/r1:Infinity; if(q<=1||flat) t1=tl+q; else s1+=r1;}
   if(flat) break;
   tl++; pw*=X.phi; sf+=pw;
  }
  var dA=0, ga=0; for(a=0;a<nA;a++) if(ta[a]>dA){dA=ta[a];ga=a;}
  var nv=L.vn-st.V-st.U, dV=nv<=EPS?0:(rV>0?nv/rV:Infinity);
  var nh=R.min[i]-st.H, dH=nh<=EPS?0:nh/rH;
  var d=Math.max(t1,dA,dV,dH);
  if(!isFinite(d)){out.push({i:i,ok:false,gate:t1===Infinity?'p':dA===Infinity?'a':'v',ga:ga,rate:r0,P0:P0,target:tgt});break;}
  var t0=st.t; st.H+=rH*d; st.V+=wr*d; st.U+=C.rho*cw*d; st.t+=d;
  out.push({i:i,ok:true,t:st.t,t0:t0,d:d+(cur?W:0),W:cur?W:0,P0:P0,target:tgt,rate:r0,cap:r0>=1-EPS,
   gate:(t1>=dA&&t1>=dV&&t1>=dH)?'p':(dA>=dV&&dA>=dH)?'a':(dV>=dH?'v':'h'),ga:ga,parts:{p:t1,a:dA,v:dV,h:dH},H:st.H,V:st.V,U:st.U,min:R.min[i]});
 }
 return {R:R,first:first,lv:out};
}

/* ---------- 예상과 범위 ----------
   기록에서 구한 값은 앞으로 그대로 이어지지 않습니다. 값마다 달라질 수 있는 폭(sd)을 정해 두고 200번 바꿔 가며 계산해, 가운데 값을 예상으로 쓰고
   이른 쪽 10%와 늦은 쪽 10%를 뺀 것을 범위로 보여 줍니다. 네 가지 기준을 모두 채워야 하므로, 비슷한 때에 채워질 기준이 여럿이면
   그 가운데 하나만 늦어져도 도달이 늦어집니다. 값을 하나로 고정해 한 번만 계산하면 이것이 빠져 이르게 나오기 쉽습니다.
   난수의 씨앗이 고정되어 있어 같은 기록이면 언제나 같은 결과가 나옵니다 */
var NQ=200, NZ=20, ZT=null;
function probit(p){   /* 표준정규분포의 분위수(Acklam 근사) */
 var a=[-39.69683028665376,220.9460984245205,-275.9285104469687,138.357751867269,-30.66479806614716,2.506628277459239], b=[-54.47609879822406,161.5858368580409,-155.6989798598866,66.80131188771972,-13.28068155288572];
 var c=[-0.007784894002430293,-0.3223964580411365,-2.400758277161838,-2.549732539343734,4.374664141464968,2.938163982698783], d=[0.007784695709041462,0.3224671290700398,2.445134137142996,3.754408661907416], q, r;
 if(p<0.02425){q=Math.sqrt(-2*Math.log(p));return (((((c[0]*q+c[1])*q+c[2])*q+c[3])*q+c[4])*q+c[5])/((((d[0]*q+d[1])*q+d[2])*q+d[3])*q+1);}
 if(p>1-0.02425) return -probit(1-p);
 q=p-0.5; r=q*q; return (((((a[0]*r+a[1])*r+a[2])*r+a[3])*r+a[4])*r+a[5])*q/(((((b[0]*r+b[1])*r+b[2])*r+b[3])*r+b[4])*r+1);
}
function ztab(){
 if(ZT) return ZT;
 var s=20261231, i, j, k, t, c, q=[];
 function rnd(){s=(s+0x6D2B79F5)|0;var t=Math.imul(s^(s>>>15),1|s);t=(t+Math.imul(t^(t>>>7),61|t))^t;return ((t^(t>>>14))>>>0)/4294967296;}
 for(i=0;i<NQ;i++) q.push(probit((i+0.5)/NQ));
 ZT=[]; for(k=0;k<NZ;k++){c=q.slice();for(i=NQ-1;i>0;i--){j=Math.floor(rnd()*(i+1));t=c[i];c[i]=c[j];c[j]=t;}ZT.push(c);}
 return ZT;
}
var TZ=[0,0,14,15,0,16,17];     /* 시험 점수(읽기 2 · 듣기 3 · 작문 5 · 말하기 6)에 쓰는 난수의 자리 */
function draw(p,sd,j){
 var Z=ztab(), d=[0,0,0,0,0,0], T=[null,null,null], a, i, x, L, E=Math.exp;
 for(a=0;a<6;a++) d[a]=p.d[a]+sd.d[a]*Z[7+a][j];
 for(i=0;i<3;i++){L=p.tests[i];if(!L||!(L[2]||L[3]||L[5]||L[6])) continue;T[i]=[null,null,null,null,null,null,null];for(a=2;a<7;a++) if((x=L[a])) T[i][a]={om:x.om,f:fillOf(x.p+x.se*Z[TZ[a]][j])};}
 return {h:clip((p.h+sd.h*Z[0][j])*E(sd.hd*Z[1][j]-sd.hd*sd.hd/2),0.02,1),s:clip(p.s+sd.s*Z[2][j],0.1,1),b:p.b+sd.b*Z[3][j],w:p.w*E(sd.w*Z[4][j]-sd.w*sd.w/2),
  ret:clip(p.ret+sd.r*Z[5][j],0.3,1),e:p.e*E(sd.e*Z[6][j]-sd.e*sd.e/2),d:d,sp:p.sp!=null?clip(p.sp+sd.sp*Z[13][j],0.05,1):null,tests:T,
  drop:(p.drop||0)+0.03*Z[18][j],late:E(0.1*Z[19][j]-0.005),tau:p.tau,c:p.c,ek:p.ek};
}
/* 레벨마다 {t 예상(주), lo · hi 범위, gate · ga 가장 자주 늦게 채워진 기준}. 과제를 내지 않는 등 도달하지 못하는 값이면 ok가 false입니다 */
function forecast(pos,p,sd){
 var D=project(pos,p), first=D.first, n=3-first, T=[], g=[], j, m, lv, x, k;
 if(p.h<=0||p.s<=0) return D;
 for(m=0;m<n;m++){T.push([]);g.push({});}
 for(j=0;j<NQ;j++){lv=project(pos,draw(p,sd,j)).lv;for(m=0;m<n;m++){x=lv[m];T[m].push(x&&x.ok?x.t:1e6);if(x&&x.ok&&x.t>x.t0+EPS){k=x.gate+(x.gate==='a'?x.ga:'');g[m][k]=(g[m][k]||0)+1;}}}
 return {R:D.R,first:first,lv:T.map(function(a,m){
  a.sort(function(x,y){return x-y;}); var d=D.lv[m]||{i:first+m}, t=(a[NQ/2-1]+a[NQ/2])/2, best=Object.keys(g[m]).sort(function(x,y){return g[m][y]-g[m][x];})[0];
  if(t>1e5) return {i:first+m,ok:false,gate:d.gate,ga:d.ga};
  return {i:first+m,ok:true,t:t,lo:a[Math.floor(NQ*0.1)],hi:a[Math.ceil(NQ*0.9)-1],gate:best?best.charAt(0):d.gate,ga:best&&best.length>1?+best.charAt(1):d.ga,rate:d.rate,cap:d.cap,P0:d.P0,target:d.target};
 })};
}

/* ---------- 기록 읽기 ---------- */
function today0(){var t=NOW!=null?new Date(NOW):new Date();return Date.UTC(t.getFullYear(),t.getMonth(),t.getDate());}
function parseD(s){var m=/^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(String(s||'').trim());return m?Date.UTC(+m[1],+m[2]-1,+m[3]):null;}
function num(v){return (typeof v==='number'&&isFinite(v))?v:((typeof v==='string'&&v.trim()!==''&&isFinite(+v))?+v:null);}
/* 과제 하나: 낸 영역의 비율(done)과 낸 영역의 평균 점수(acc). 영역을 빼고 낸 과제는 낸 영역만큼만 셉니다 */
function hwScore(e){
 var sum=0, got=0;
 BASE.forEach(function(k){var v=num(e&&e.scores?e.scores[k]:null); if(v!=null){sum+=Math.max(0,Math.min(100,v));got++;}});
 return got?{done:got/BASE.length,acc:sum/(got*100)}:null;
}
function weeksSince(first,now){return Math.floor(Math.max(0,now-first)/(7*DAY))+1;}
/* VOKA 주차 리포트 하나에서 학습 완료 단어 수를 읽습니다. VOKA 탭의 "학습 완료 단어" 그래프와 같은 자리를 같은 순서로 읽습니다:
   <details> 안의 <li>에서 <b>값</b>과 '학습됨 · 학습 완료 · 테스트를 통과한'으로 시작하는 이름.
   값은 "63 / 70"(그 주차 단어 가운데 학습을 끝낸 수) 또는 "90%"입니다. 거기서 단어 수가 나오지 않으면
   숫자 카드(.kpi)의 "74/74"와 본문의 "학습됨 : 63 / 70 단어" 꼴도 찾아봅니다 */
function vokaWords(r){
 /* 리포트 하나는 한 번만 읽습니다(로그인할 때와 "성취 평가"를 열 때 같은 기록을 다시 봅니다) */
 if(VC&&r&&typeof r==='object'&&VC.has(r)) return VC.get(r);
 var o=vokaParse(r); if(VC&&r&&typeof r==='object') VC.set(r,o); return o;
}
/* 리포트의 글자에서 주석, <style>, <title>을 뺀 것을 돌려줍니다. 글자 그대로 찾은 <details>가 브라우저가 읽은 <details>와
   같다고 볼 수 없는 리포트는 null을 돌려주고, 그런 리포트는 전체를 풀어서 읽습니다:
   - script · textarea처럼 안의 글자를 태그로 읽지 않는 요소, svg, 속성값 안의 "<", 끝나지 않은 주석
   - 표(<table>) 안에 놓인 <details> (브라우저가 자리를 옮겨서 읽을 수 있습니다)
   - 굵게(<b>) · 링크(<a>) 같은 글자 꾸밈이 닫히지 않은 채 다른 요소로 넘어가는 곳 (브라우저가 뒤쪽 내용에 그 꾸밈을 다시 씌웁니다) */
var RAWTAG=/^(script|textarea|template|xmp|plaintext|noscript|iframe|noembed|noframes|select|svg|math|frameset)$/;
var FMTTAG=/^(a|b|big|code|em|font|i|nobr|s|small|strike|strong|tt|u)$/;
var INLTAG=/^(span|br|img|wbr|sub|sup|mark|abbr|time|kbd|q|cite|var|samp|dfn|data|ruby|rt|rp|bdi|bdo|del|ins|label)$/;
/* 글자 꾸밈이 열려 있지 않을 때는 살펴볼 태그에서만 멈추고(KEYRE), 열려 있는 동안에는 모든 태그를 봅니다(ALLRE) */
var KEYRE=/<(!--|!|\?|\/(?![a-zA-Z])|\/?(?:style|title|script|textarea|template|xmp|plaintext|noscript|iframe|noembed|noframes|select|svg|math|frameset|a|b|big|code|em|font|i|nobr|s|small|strike|strong|tt|u|table|details)(?=[\s\/>]))/gi;
var ALLRE=/<(!--|!|\?|\/(?![a-zA-Z])|\/?[a-zA-Z][^\s\/>]*)/g;
function plainHtml(html){
 if(/=\s*"[^"]*</.test(html)||/=\s*'[^']*</.test(html)) return null;
 var out='', i=0, pos=0, m, j, k, end, depth=0, fm=[];      /* depth: 열려 있는 표의 수, fm: 열려 있는 글자 꾸밈 */
 for(;;){
  var re=fm.length?ALLRE:KEYRE; re.lastIndex=pos; m=re.exec(html); if(!m) break;
  var name=m[1].toLowerCase(), isEnd=name.charAt(0)==='/'&&name.length>1, nm=isEnd?name.slice(1):name; pos=m.index+m[0].length; end=-1;
  if(name==='!--'){                                          /* 주석: --> 또는 --!> 까지 */
   j=html.indexOf('-->',m.index+2); k=html.indexOf('--!>',m.index+4);
   if(j<0&&k<0) return null;
   end=(k>=0&&(j<0||k<j))?k+4:j+3;
  }else if(name==='!'||name==='?'||name==='/'){               /* <!DOCTYPE>, <![CDATA[ 같은 것: 다음 > 까지 */
   j=html.indexOf('>',m.index); if(j<0) return null; end=j+1;
  }else if(!isEnd&&(nm==='style'||nm==='title')){             /* 안의 글자를 태그로 읽지 않는 요소: 닫는 태그까지 */
   var close=new RegExp('</'+nm+'[\\s/>]','gi'); close.lastIndex=m.index; var c=close.exec(html);
   if(!c) return null;
   j=html.indexOf('>',c.index); if(j<0) return null; end=j+1;
  }else if(RAWTAG.test(nm)) return null;
  else if(FMTTAG.test(nm)){
   if(!isEnd){if((nm==='a'||nm==='nobr')&&fm.indexOf(nm)>=0) return null; fm.push(nm);}
   else{if(!fm.length||fm[fm.length-1]!==nm) return null; fm.pop();}
  }
  else if(fm.length&&!INLTAG.test(nm)) return null;
  else if(nm==='table'){if(!isEnd) depth++; else if(depth>0) depth--;}
  else if(nm==='details'&&!isEnd&&depth>0) return null;
  if(end>=0){out+=html.slice(i,m.index); i=end; pos=end;}
 }
 return out+html.slice(i);
}
function vokaParse(r){
 var o={x:null,y:null,pct:null};
 function nn(t){return +String(t).replace(/,/g,'');}
 /* <li> 목록에서 이름이 맞는 첫 줄의 값. 단어 수("63 / 70")를 찾으면 true, 비율("90%")만 찾으면 o.pct에 적고 false */
 function scan(lis){
  var j, q;
  for(j=0;j<lis.length;j++){
   var b=lis[j].querySelector('b'); if(!b) continue;
   var v=b.textContent.trim(), lab=lis[j].textContent.replace(b.textContent,'').trim();
   if(!/^(학습됨|학습 완료|테스트를 통과한)/.test(lab)) continue;
   if((q=v.match(/^([\d,]+)\s*\/\s*([\d,]+)$/))&&nn(q[2])>0){o.x=nn(q[1]);o.y=nn(q[2]);return true;}
   if((q=v.match(/^(\d+)%$/))){o.pct=+q[1];return false;}
  }
  return null;
 }
 try{
  if(typeof DOMParser==='undefined'||!r||!r.html) return o;
  var html=String(r.html), P=new DOMParser(), txt=plainHtml(html), fr=txt==null?[]:(txt.match(/<details[\s>\/][\s\S]*?<\/details\b[^>]*>/gi)||[]), i, q, hit=null;
  /* 먼저 <details> 조각만 읽습니다. 리포트 전체를 풀어 읽는 것보다 훨씬 가볍습니다.
     <details> 안에 <details>가 또 들어 있으면 조각이 중간에서 끊기므로 이 방법을 쓰지 않습니다 */
  var nested=fr.some(function(f){return /<details[\s>\/]/i.test(f.slice(1));});
  if(!nested) for(i=0;i<fr.length&&hit===null;i++) hit=scan(P.parseFromString(fr[i],'text/html').querySelectorAll('li'));
  if(hit===true) return o;
  /* 단어 수가 나오지 않은 리포트만 전체를 읽습니다: VOKA 탭과 같은 목록(details li), 숫자 카드, 본문 순서로 찾습니다 */
  var doc=P.parseFromString(html,'text/html'), ks=doc.querySelectorAll('.kpi');
  if(hit===null&&scan(doc.querySelectorAll('details li'))===true) return o;
  for(i=0;i<ks.length;i++){
   var n=ks[i].querySelector('.n'), l=ks[i].querySelector('.l');
   if(n&&l&&/단어/.test(l.textContent)&&(q=n.textContent.trim().match(/^([\d,]+)\s*\/\s*([\d,]+)$/))&&nn(q[2])>0){o.x=nn(q[1]);o.y=nn(q[2]);return o;}
  }
  /* 앞서 올린 학습분석 리포트(.glance 목록의 <span class="k">): "학습됨 40 / 40", 또는 "40 / 40" 뒤에 "학습됨"이 오는 꼴 */
  var kk=doc.querySelectorAll('.k');
  for(i=0;i<kk.length;i++){
   var kt=kk[i].textContent.replace(/\s+/g,' ').trim(), kp=kk[i].parentNode?kk[i].parentNode.textContent.replace(/\s+/g,' ').trim():'';
   if(((q=kt.match(/^학습됨 ([\d,]+) ?\/ ?([\d,]+)$/))||((q=kt.match(/^([\d,]+) ?\/ ?([\d,]+)$/))&&kp.replace(/\s/g,'').indexOf(kt.replace(/\s/g,'')+'학습됨')===0))&&nn(q[2])>0){o.x=nn(q[1]);o.y=nn(q[2]);return o;}
  }
  /* 학습분석 리포트(숫자 카드 .tile)의 "통과한 단어 40/40" */
  var ts=doc.querySelectorAll('.tile');
  for(i=0;i<ts.length;i++){
   var tl=ts[i].querySelector('.t-l'), tv=ts[i].querySelector('.t-v');
   if(tl&&tv&&/^(통과한 단어|학습됨|학습 완료)/.test(tl.textContent.trim())&&(q=tv.textContent.replace(/\s/g,'').match(/^([\d,]+)\/([\d,]+)$/))&&nn(q[2])>0){o.x=nn(q[1]);o.y=nn(q[2]);return o;}
  }
  q=(doc.body?doc.body.textContent:'').match(/(학습됨|학습 완료|테스트 통과)\s*[:：]?\s*([\d,]+)\s*\/\s*([\d,]+)\s*단어/);
  if(q&&nn(q[3])>0){o.x=nn(q[2]);o.y=nn(q[3]);}
 }catch(e){}
 return o;
}
/* VOKA 리포트의 레벨이 어느 단어장인지: A1 · A2 · A1-A2 → 0, B1 → 1, B2 → 2, C1 → 3. 그 밖(SNU 등)은 -1.
   필수 단어로 세는 것은 0~2이고, C1(3)은 "더 높은 단어장을 하고 있다"는 것을 아는 데만 씁니다 */
function vokaList(L){
 L=String(L||'');
 if(L==='A1'||L==='A2'||L==='A1-A2'||L==='GRAMMATIK'||L==='ZERTIFIKAT A2') return 0;
 if(L==='B1'||L==='ZERTIFIKAT B1') return 1;
 if(L==='B2'||L==='ZERTIFIKAT B2') return 2;
 if(L==='C1'||L==='ZERTIFIKAT C1 HS') return 3;
 return -1;
}
function median(a){var b=a.slice().sort(function(p,q){return p-q;}),m=b.length>>1;return b.length?(b.length%2?b[m]:(b[m-1]+b[m])/2):null;}
/* VOKA 리포트 전체에서: 단어장별로 지금까지 외운 단어 수(Vk)와 최근의 주간 암기 수(rate)
   지금까지 외운 단어
   - 리포트마다 그 주차의 학습 완료 단어 수를 읽어 단어장별로 더합니다. 같은 단어장의 같은 주차가 두 번 있으면 큰 쪽 하나만 셉니다.
   - 주차 번호로 보아 리포트가 없는 주차(가장 높은 주차 번호 아래)는 그 단어장에서 읽은 주차별 단어 수의 중앙값만큼 외운 것으로 봅니다.
     학습 포탈에 올리기 전에 끝낸 앞 주차가 여기에 듭니다.
   - 더 높은 단어장의 리포트가 있으면 그 아래 단어장은 끝낸 것으로 봅니다(그 레벨의 필수 단어 수).
   - "90%"처럼 비율만 적힌 리포트는 같은 단어장(없으면 그 학생의 다른 단어장) 리포트에 적힌 주차 단어 수의 중앙값으로 환산합니다.
   주간 암기 수
   - 최근 8주(첫 리포트를 올린 지 8주가 안 되면 그 기간)에 등록된 리포트의 단어 수를 주 수로 나눈 값입니다.
     같은 날 여러 주차를 한꺼번에 올린 경우를 생각해, 리포트 수가 주 수보다 많으면 리포트 수로 나눕니다(리포트 하나를 한 주로 봄). */
function readVoka(d,now){
 var V=(Array.isArray(d.voka)?d.voka:[]).filter(function(r){return r&&typeof r==='object';});
 if(!V.length) return null;
 var rows=V.map(function(r){
  var w=vokaWords(r), t=parseD(r.date), n=num(r.n); if(t!=null&&t>now) t=now;
  return {k:vokaList(r.level||d.level),n:(n!=null&&n>=1&&n%1===0)?n:null,t:t,x:w.x,y:w.y,pct:w.pct,cum:(w.x!=null&&w.y>CUM_Y)};
 });
 function ys(k){return rows.filter(function(r){return r.x!=null&&!r.cum&&!r.est&&(k==null||r.k===k);}).map(function(r){return r.y;});}
 rows.forEach(function(r){
  if(r.x!=null||r.pct==null) return;
  var y=median(ys(r.k)); if(y==null) y=median(ys(null));
  if(y!=null){r.est=true;r.y=y;r.x=Math.round(r.pct/100*y);}
 });
 var read=rows.filter(function(r){return r.x!=null;}), top=-1;
 rows.forEach(function(r){if(r.k>top) top=r.k;});
 var o={n:read.length,total:rows.length,unread:rows.length-read.length,rate:null,win:null,Vk:null,lists:null,top:top,last:null};
 rows.forEach(function(r){if(r.t!=null&&(o.last==null||r.t>o.last)) o.last=r.t;});   /* 마지막 리포트의 날짜 */
 if(!read.length) return o;
 /* 지금까지 외운 단어: 단어장 0(A1-A2), 1(B1), 2(B2) */
 if(top>=0){
  o.Vk=[]; o.lists=[];
  [0,1,2].forEach(function(k){
   var byN={}, xs=[], sum=0, maxN=0, cm=0, n;
   rows.forEach(function(r){if(r.k===k&&r.n!=null&&r.n>maxN) maxN=r.n;});
   read.forEach(function(r){
    if(r.k!==k) return;
    if(r.cum){if(r.x>cm) cm=r.x;}
    else if(r.n==null) sum+=r.x;
    else if(!(r.n in byN)||r.x>byN[r.n]) byN[r.n]=r.x;
   });
   for(n in byN){sum+=byN[n];xs.push(byN[n]);}
   var gaps=xs.length?maxN-xs.length:0, v=sum+(gaps>0?gaps*median(xs):0), full=top>k;
   if(cm>v){v=cm;gaps=0;}                       /* 누계로 적힌 리포트가 더 크면 그 수 */
   o.Vk.push(full?Math.max(INC[k],v):v); o.lists.push({v:v,gaps:full?0:gaps,full:full});
  });
 }
 /* 주간 암기 수: 같은 단어장·같은 주차·같은 날짜로 두 번 올라온 리포트는 한 번만 셉니다 */
 var uniq={}, wk=[];
 read.forEach(function(r){
  if(r.cum||r.t==null) return;
  if(r.k<0||r.n==null){wk.push(r);return;}
  var key=r.k+'#'+r.n+'#'+r.t, old=uniq[key];
  if(!old){uniq[key]=r;wk.push(r);}
  else if(r.x>old.x){wk[wk.indexOf(old)]=r;uniq[key]=r;}
 });
 if(wk.length){
  var first=Math.min.apply(null,wk.map(function(r){return r.t;})), span=weeksSince(first,now), Wn=Math.min(WIN,span), from=now-(Wn*7-1)*DAY;
  var rc=wk.filter(function(r){return r.t>=from;}), tot=rc.reduce(function(p,r){return p+r.x;},0);
  o.rate=rc.length?tot/Math.max(Wn,rc.length):0; o.win={weeks:Wn,n:rc.length,full:span>=WIN};
 }else{
  /* 누계만 적힌 리포트: 날짜가 다른 두 리포트 사이에 늘어난 수로 봅니다 */
  var cu=read.filter(function(r){return r.cum&&r.t!=null;}).sort(function(p,q){return p.t-q.t;});
  if(cu.length>=2&&cu[cu.length-1].t>cu[0].t){
   var wks=(cu[cu.length-1].t-cu[0].t)/(7*DAY);
   o.rate=Math.max(0,(cu[cu.length-1].x-cu[0].x)/Math.max(1,wks)); o.win={weeks:Math.max(1,Math.round(wks)),n:cu.length,full:true};
  }
 }
 return o;
}
/* 과제 하나의 영역별 점수(0~1, 없으면 null): 여섯 영역과 말하기 */
function areaScores(e){return BASE.concat(['speaking']).map(function(k){var v=num(e&&e.scores?e.scores[k]:null);return v==null?null:clip(v,0,100)/100;});}
/* 최근 기록에 무게를 둔 평균. y[j]는 j주 전의 값 */
function recentAvg(y,hl){var a=0,b=0,j,w;for(j=0;j<y.length;j++){w=half(j,hl);a+=w*y[j];b+=w;}return b?a/b:0;}

/* ---------- 학습 앱 기록(achieve-rec.js의 rec) ---------- */
/* VOKA 리포트(K)와 VOKALAB에 저장된 기록(L)을 함께 봅니다.
   - 지금까지 외운 단어: 레벨마다 둘 가운데 더 많은 쪽. 리포트를 올린 뒤에 외운 단어는 저장된 기록에, 로그인하지 않고 외운 단어는 리포트에 있습니다.
   - 앞으로의 주간 암기 수: 저장된 기록이 리포트보다 일주일 넘게 뒤처지지 않으면 저장된 기록, 아니면 리포트의 값
   - 단어 기억 비율 · 단어 하나에 드는 시간 · 공부한 날: 저장된 기록에만 있습니다 */
function mixVoka(K,L,T){
 var o={rep:K,Vk:null,lists:null,top:Math.max(K?K.top:-1,L?L.top:-1),rate:null,how:null,win:null,ret:X.ret0,retN:0,tau:X.tau0,words:0,days:{},sd:0.5}, j, d, r;
 if(!K&&!L) return o;
 var hasK=!!(K&&K.lists), hasL=!!(L&&L.lists.some(function(x){return x.v>0;}));
 if(hasK||hasL){
  o.Vk=[]; o.lists=[];
  for(j=0;j<3;j++){
   var kv=hasK?K.lists[j].v:0, lv=hasL?L.lists[j].v:0, full=o.top>j, v=Math.max(kv,lv);
   o.lists.push({v:v,gaps:(!full&&hasK&&kv>=lv)?K.lists[j].gaps:0,full:full});
   o.Vk.push({v:full?Math.max(INC[j],v):v,c:hasL?Math.min(L.lists[j].c,v):0,full:full});
  }
 }
 if(K&&K.rate!=null){o.rate=K.rate;o.how='rep';o.win=K.win;}
 if(L){
  var f=null, l=null, y=[], n=0, ms=0, kp=0, lo=0;
  for(d in L.days){r=L.days[d];d=+d;if(d>T||!(r[2]>0||r[0]||r[1]>=3)) continue;if(f==null||d<f)f=d;if(l==null||d>l)l=d;if(r[0]>0)o.words+=r[0];ms+=r[1];o.days[d]=1;}
  if(f!=null){
   n=Math.min(12,Math.floor((T-f)/7)+1); for(j=0;j<n;j++) y.push(0);
   for(d in L.days){j=Math.floor((T-d)/7);if(+d<=T&&j<n) y[j]+=L.days[d][0];}
   if(o.rate==null||K.last==null||l>=K.last/DAY-7){
    o.rate=Math.max(0,recentAvg(y,X.hlW));o.how='live';o.win={weeks:n,n:0};
    j=Object.keys(o.days).filter(function(q){return T-q<28;}).length/Math.min(4,n);     /* 한 주에 공부한 날. 많을수록 예측이 덜 빗나갑니다 */
    o.sd=clip(0.8-0.08*j,0.3,0.75);
   }
   o.tau=clip((ms+X.tau0*X.tauN)/(o.words+X.tauN),0.5,5);
  }
  for(d in L.ret) if(d<=T&&T-d<56){kp+=L.ret[d][0];lo+=L.ret[d][1];}
  o.retN=kp+lo; o.ret=(kp+X.ret0*X.retN)/(kp+lo+X.retN);
 }
 return o;
}
/* 추가 자습: Lehrwerk 앱에서 공부한 시간(단어장은 단어 수로 따로 세므로 뺌)을 영역으로 나눕니다. 말하기 연습·교재·복습처럼 한 영역으로 정할 수 없는 것은 여섯 영역에 고르게 나눕니다 */
function studyOf(act,T){
 var o={e:0,ek:[1/6,1/6,1/6,1/6,1/6,1/6],by:[0,0,0,0,0,0],x:0,weeks:0,days:{}}, n, y=[], j, d, k, a, w=0;
 if(!act||!(act.first<=T)) return o;
 n=Math.min(WIN,Math.floor((T-act.first)/7)+1); o.weeks=n;
 for(j=0;j<n;j++){y.push([0,0,0,0,0,0,0]);w+=half(j,X.hlE);}
 for(d in act.days){
  if(+d>T) continue; o.days[d]=1; j=Math.floor((T-d)/7); if(j>=n) continue;
  for(k in act.days[d]) if(k!=='vo'){a=BASE.indexOf(k);y[j][a<0?6:a]+=act.days[d][k];}
 }
 for(j=0;j<n;j++) for(a=0;a<7;a++) if(a<6) o.by[a]+=y[j][a]*half(j,X.hlE)/w; else o.x+=y[j][a]*half(j,X.hlE)/w;
 o.e=o.by.reduce(function(p,c){return p+c;},0)+o.x;
 if(o.e>0) o.ek=o.by.map(function(m){return (m+o.x/6)/o.e;});
 return o;
}
/* 시험 점수: 레벨(A2 · B1 · B2)과 영역(읽기 2, 듣기 3, 작문 5, 말하기 6)마다 모읍니다.
   모의고사 한 영역을 비중 1로 하고 훈련은 문항 30개를 1로 셉니다. 최근 것일수록 크게 셉니다. 섞는 비율 om = N ÷ (N + 1), 70%까지 */
var ZT_A={reading:2,listening:3,writing:5,speaking:6};
function testsOf(d,rec,T){
 var L=((rec&&rec.tests)||[]).slice(), out=[[],[],[]], g={}, HD=window.HAData, ze=[];
 /* 시험 준비(ZERTIFIKAT) 기록: 선생님이 채점한 모의고사. 같은 시험이 앱 기록에도 있으면(열흘 안) 한 번만 셉니다 */
 (d.exams||[]).forEach(function(e){
  var m=/^ZERTIFIKAT (A2|B1|B2)$/.exec(e.level||d.level||''), t=parseD(e.date), k, v; if(!m||t==null) return;
  for(k in ZT_A){v=num(e.scores?e.scores[k]:null); if(v!=null) ze.push({L:m[1],a:k,p:clip(v,0,100)/100,n:20,u:1,t:Math.round(t/DAY),k:'ze'});}
 });
 L=L.filter(function(x){return x.k!=='mt'||!ze.some(function(z){return z.L===x.L&&z.a===x.a&&Math.abs(z.t-x.t)<=10;});}).concat(ze);
 /* 훈련 기록이 저장 서버에 없거나 리포트보다 적은 학생은 TRAINING 리포트에 적힌 정답률을 씁니다. 저장된 기록이 리포트 수만큼 있으면 리포트는 풀어 읽지 않습니다 */
 var rp={};
 (d.training||[]).forEach(function(r){
  var a=r.kind==='Lesetraining'?'reading':r.kind==='Hörtraining'?'listening':'', m=/(?:^|\s)(A2|B1|B2)(?:\s|$)/.exec(r.title||''), t=parseD(r.date); if(!a||!m||t==null) return;
  (rp[m[1]+a]=rp[m[1]+a]||[]).push({r:r,L:m[1],a:a,t:Math.round(t/DAY)});
 });
 function trRec(x){
  var q, v; try{q=HD&&HD.trRate?HD.trRate(x.r):{rate:num(x.r.rate)};}catch(e){q={};}
  v=q.first!=null?q.first:q.rate; if(v==null) return null;
  q=(q.first!=null?q.ftot:q.tot)||9; return {L:x.L,a:x.a,p:clip(v,0,100)/100,n:q,u:q/30,t:x.t,k:'tr'};
 }
 function tot(A){return A.reduce(function(p,x){return p+x.n;},0);}
 Object.keys(rp).forEach(function(k){
  var mine=L.filter(function(x){return x.k==='tr'&&x.L+x.a===k;}), R;
  if(mine.length>=rp[k].length) return;
  R=rp[k].map(trRec).filter(Boolean);
  if(tot(R)>tot(mine)) L=L.filter(function(x){return mine.indexOf(x)<0;}).concat(R);
 });
 L.forEach(function(x){
  var i=REG.indexOf(x.L), a=ZT_A[x.a], w=x.u*half(Math.max(0,T-x.t)/7,X.hlT), q; if(i<0||a==null||x.t>T+1) return;
  q=out[i][a]||(out[i][a]={N:0,s:0,n:0,cnt:{mt:0,ze:0,tr:0,sp:0}});
  q.N+=w; q.s+=w*Math.min(1,x.p+(x.k==='tr'?X.tadj:0)); q.n+=x.n; q.cnt[x.k]++;
 });
 return out.map(function(A){var r=[null,null,null,null,null,null,null]; A.forEach(function(q,a){
  if(!q||q.N<0.15) return; var p=q.s/q.N;
  r[a]={p:p,om:Math.min(X.omax,q.N/(q.N+1)),f:fillOf(p),se:Math.sqrt(Math.max(0.09,p*(1-p))/Math.max(10,q.n))+0.03,cnt:q.cnt};
 }); return r;});
}

/* ---------- 과제 기록 ---------- */
/* 과제 이행률: 한 주에 낸 과제 수를 최근 주일수록 크게 세어 평균합니다.
   - 한 주에 두 개 이상 낸 것은 비어 있던 앞 주에 나누어 셉니다(밀린 과제를 몰아서 낸 경우).
   - 지난 7일에 낸 과제가 없으면 아직 등록되지 않았을 수 있어 그 주는 세지 않습니다.
   - 기록이 4주가 안 되면 모자란 만큼은 기준 학생의 80%로 채웁니다 */
function paceOf(ts,now){
 var J=Math.min(X.win,weeksSince(Math.min.apply(null,ts),now)), y=[], j, k, r, ex, on=0, n=0, n8=0, s0, A=0, B=0, B2=0, w, V=0, m;
 for(j=0;j<J;j++) y.push(0);
 ts.forEach(function(t){j=Math.floor((now-t)/(7*DAY));if(j<J){y[j]++;n++;if(j<WIN)n8++;}});
 y.forEach(function(v){if(v) on++;});
 for(j=0;j<J;j++) if(y[j]>1){ex=y[j]-1;y[j]=1;for(k=j+1;k<J&&ex>0;k++) if(y[k]<1){r=Math.min(1-y[k],ex);y[k]+=r;ex-=r;} y[j]+=ex;}
 s0=(J>1&&!y[0])?1:0;
 for(j=s0;j<J;j++){w=half(j-s0,X.hlH);A+=w*y[j];B+=w;B2+=w*w;}
 r=Math.min(1,A/B); for(j=s0;j<J;j++) V+=half(j-s0,X.hlH)*Math.pow(Math.min(1,y[j])-r,2)/B;
 m=Math.max(0,4-(J-s0))/4;
 return {h:n8?(1-m)*r+m*C.crit.hRef:0,raw:r,weeks:J,n:n,n8:n8,on:on,fill:m,sd:clip(Math.sqrt(Math.max(0.04,V)/Math.max(1,B*B/B2)),0.05,0.3),hd:0.1+0.2*(1-on/J)};
}
/* 점수: L = [{x 몇 주 전, y 평균 점수, a:[영역별 점수] × 7, u 무게(현재 과정 1, 이전 과정 0.5)}] → 지금의 점수, 영역마다의 차이, 한 주의 변화 */
function scoreOf(L,trend){
 var n=L.length, B=0, B2=0, S=0, o={n:n,b:0,sdb:0.004,c:[],d:[],nA:[],sdd:[]}, a, t, W, c=0, m, V=0, xb=0;
 L.forEach(function(r){r.w=r.u*half(r.x,X.hlS);B+=r.w;B2+=r.w*r.w;xb+=r.w*r.x;}); xb/=B;
 for(a=0;a<6;a++){t=0;W=0;c=0;L.forEach(function(r){if(r.a[a]!=null){t+=r.w*r.a[a];W+=r.w;c++;}});o.c.push(W/B);o.d.push(t);o.nA.push(c);o.sdd.push(W);S+=t;}
 S/=o.c.reduce(function(p,q){return p+q;},0)*B;                 /* 낸 영역의 평균 점수 */
 for(a=0;a<6;a++){W=o.sdd[a];o.d[a]=(o.d[a]+2*S)/(W+2)-S;o.sdd[a]=0.1/Math.sqrt(W+2);}   /* 기록이 적은 영역은 전체 평균 쪽으로 당깁니다 */
 t=0;W=0;for(a=0;a<6;a++){t+=o.c[a]*o.d[a];W+=o.c[a];} for(a=0;a<6;a++) o.d[a]-=t/W;
 L.forEach(function(r){V+=r.w*Math.pow(r.y-S,2)/B;}); V=Math.max(X.sig*X.sig,V);
 o.sd=Math.sqrt(V/Math.max(1,B*B/B2)); o.sd=clip(n<3?Math.max(o.sd,0.08):o.sd,0.015,0.12);
 /* 점수의 변화: 네 번 이상, 3주 넘게 쌓였을 때만. 가파른 변화는 드물다고 보고(한 주 0.8%p 안팎) 기록이 적을수록 0 쪽으로 당깁니다 */
 if(trend&&trend.length>=4){
  var q=trend, w0=0, mx=0, my=0, sxx=0, sxy=0, e=0, xs=q.map(function(r){return r.x;});
  if(Math.max.apply(null,xs)-Math.min.apply(null,xs)>=3){
   q.forEach(function(r){r.v=half(r.x,X.hlB);w0+=r.v;mx-=r.v*r.x;my+=r.v*r.y;}); mx/=w0; my/=w0;
   q.forEach(function(r){sxx+=r.v*Math.pow(-r.x-mx,2);sxy+=r.v*(-r.x-mx)*(r.y-my);}); var b0=sxy/sxx;
   q.forEach(function(r){e+=r.v*Math.pow(r.y-my-b0*(-r.x-mx),2)/w0;}); e=Math.max(X.sig*X.sig,e);
   var pr=e/(X.tb*X.tb); o.b=clip(sxy/(sxx+pr),-X.bmax,X.bmax); o.sdb=Math.min(0.005,Math.sqrt(e/(sxx+pr)));
  }
 }
 o.s=clip(S+o.b*xb,0,1); o.avg=S;
 m=Math.max(0,3-n); if(m) o.s=(o.s*n+C.crit.sRef*m)/(n+m); o.fill=m/(n+m);     /* 점수가 세 번 쌓이기 전에는 기준 학생의 80%와 섞습니다 */
 return o;
}
/* 학생 기록에서 지금 위치와 앞으로의 흐름을 구합니다. rec: 학습 앱 기록(없으면 null) */
function analyze(d,rec){
 var now=today0(), T=Math.round(now/DAY), o={kind:'none',cur:null,pos:null,h:null,s:null,subs:0,few:false,voka:null,rec:!!rec,weak:null};
 if(!d||d.role==='admin') return o;
 var K=null; try{K=readVoka(d,now);}catch(e){K=null;}
 var V=mixVoka(K,rec&&rec.voka,T), E=studyOf(rec&&rec.act,T), TS=testsOf(d,rec,T), Vk=V.Vk, days=copy(V.days), k;
 for(k in E.days) days[k]=1;
 o.voka=V; o.study=E; o.tests=TS;
 k=clip(Math.max(E.weeks,V.how==='live'?V.win.weeks:0),0,4);
 o.dpw=k?Object.keys(days).filter(function(q){return q<=T&&T-q<7*k;}).length/k:null;   /* 최근 4주(기록이 짧으면 그 기간)에 앱에서 공부한 날의 한 주 평균 */
 o.p={h:C.crit.hRef,s:C.crit.sRef,e:Math.min(1200,E.e),w:V.rate==null?W_DEF:V.rate,ret:V.ret,tau:V.tau,c:[1,1,1,1,1,1],d:[0,0,0,0,0,0],sp:null,b:0,drop:0,ek:E.ek,tests:TS};
 o.sd={h:0.05,hd:0.15,s:0.05,b:0.004,w:V.sd,r:Math.sqrt(V.ret*(1-V.ret)/(V.retN+X.retN)),e:0.5,d:[0.05,0.05,0.05,0.05,0.05,0.05],sp:0.1};
 /* 기본 레벨이 C1인 학생은 B2까지 마친 것으로 보아 위치를 주지 않습니다(레벨 도달 예상은 A2 · B1 · B2까지만 계산합니다).
    예전에 낸 B2 과제가 최근 8주 안에 있어도 B2 도달 예상을 보여 주지 않습니다 */
 if(d.level==='C1') return o;
 function lvOf(x){return x.level||d.level;}
 var subs=[], seen={};
 (d.exams||[]).forEach(function(e){
  var L=lvOf(e); if(REG.indexOf(L)<0) return;
  var sc=hwScore(e), t=parseD(e.date); if(t!=null&&t>now) t=now;
  seen[L+'#'+e.n]=1; subs.push({L:REG.indexOf(L),t:t,done:sc?sc.done:1,acc:sc?sc.acc:null,a:areaScores(e)});
 });
 /* 점수 기록 없이 리포트만 있는 과제도 낸 과제로 셉니다 */
 (d.reports||[]).forEach(function(r){
  var L=lvOf(r); if(REG.indexOf(L)<0||seen[L+'#'+r.n]) return;
  var t=parseD(r.date); if(t!=null&&t>now) t=now;
  seen[L+'#'+r.n]=1; subs.push({L:REG.indexOf(L),t:t,done:1,acc:null,a:[null,null,null,null,null,null,null]});
 });
 function avg(A){var x=0,y=0;A.forEach(function(q){if(q.acc!=null){x+=q.done*q.acc;y+=q.done;}});return y?x/y:null;}
 var accAll=avg(subs), dated=subs.filter(function(x){return x.t!=null;});
 var recent=dated.filter(function(x){return now-x.t<WIN*7*DAY;});
 var base=REG.indexOf(d.level==='A1'?'A2':d.level), rmax=recent.length?Math.max.apply(null,recent.map(function(x){return x.L;})):-1;
 var gramRec=Array.isArray(d.grammatik)&&d.grammatik.length>0;
 /* 지금 듣는 과정: 기본 레벨이 A2·B1·B2이면 그 과정(최근 과제가 더 높은 레벨이면 그 레벨).
    기본 레벨이 그 밖(ZERTIFIKAT, SNU, GRAMMATIK)이면 최근에 낸 정규 과정 과제가 있을 때만 그 과정.
    정규 과정 과제가 하나도 없고 문법 과제만 있으면 문법 과정으로 봅니다 */
 var cur=base>=0?((!subs.length&&gramRec)?null:Math.max(base,rmax)):(rmax>=0?rmax:null);
 var asGram=cur==null&&(base>=0?(!subs.length&&gramRec):d.level==='GRAMMATIK');
 function take(S,H){   /* 점수(S)와 이행률(H)을 계산에 쓰는 값으로 */
  var cb=mean(S.c); o.p.s=S.s; o.p.b=S.b; o.p.c=S.c; o.p.d=S.d; o.p.h=H.h*cb; o.h=o.p.h; o.s=o.p.s;
  o.sd.s=S.sd; o.sd.b=S.sdb; o.sd.d=S.sdd; o.sd.h=H.sd; o.sd.hd=H.hd; o.hw=H; o.score=S;
 }

 if(cur!=null){
  var mine=subs.filter(function(x){return x.L===cur;}), md=mine.filter(function(x){return x.t!=null;});
  var W=md.length?weeksSince(Math.min.apply(null,md.map(function(x){return x.t;})),now):0;
  /* 학습 포탈에 올리기 전에 낸 과제(set-prior로 적어 둔 횟수)는 한 주에 하나씩 낸 것으로 보고 더합니다 */
  var pr=(d.prior&&typeof d.prior==='object')?d.prior[REG[cur]]:null, pn=pr?num(pr.n):null, ps=pr?num(pr.score):null;
  pn=(pn!=null&&pn>0)?Math.floor(pn):0; ps=ps!=null?clip(ps,0,100)/100:(accAll!=null?accAll:C.crit.sRef); W+=pn;
  /* 지금 과정에서 영역마다 얻은 과제 점수(P)와, 낸 과제 수 × 그 영역의 평균 정답률(Q) */
  var P=[0,0,0,0,0,0].map(function(z,a){return pn*ps+mine.reduce(function(p,x){return p+(x.acc!=null?(x.a[a]||0):(accAll||0));},0);});
  var ov=avg(mine), Q=[0,1,2,3,4,5,6].map(function(a){
   var g=mine.filter(function(x){return x.a[a]!=null;}), z=ov!=null?ov:ps, m=mean(g.map(function(x){return x.a[a];}));
   if(g.length<2) return a<6?(mine.length+pn)*z:null;
   return pn*ps+mine.length*(m*g.length+z)/(g.length+1);
  });
  o.kind='reg'; o.cur=cur; o.pos={start:cur,W:W,P:P,Q:Q,Vk:Vk}; o.subs=subs.length; o.inLevel=mine.length; o.prior=pn; o.target=TH*LV[cur].wk;
  if(dated.length&&accAll!=null){
   function row(x){return {x:(now-x.t)/(7*DAY),y:x.acc,a:x.a,u:x.L===cur?1:0.5};}
   var sc=dated.filter(function(x){return x.acc!=null&&now-x.t<X.win*7*DAY;}), inl=sc.filter(function(x){return x.L===cur;});
   if(inl.length>=3) sc=inl;
   if(!sc.length) sc=subs.filter(function(x){return x.acc!=null;}).map(function(x){var r=copy(x);r.t=now;return r;});
   take(scoreOf(sc.map(row),inl.map(row)),paceOf(dated.map(function(x){return x.t;}),now));
   var g7=sc.filter(function(x){return x.a[6]!=null;});
   if(g7.length>=2){o.p.sp=mean(g7.map(function(x){return x.a[6];}));o.spN=g7.length;o.sd.sp=0.1/Math.sqrt(g7.length);}
   /* 과정이 오를 때의 점수 차이: 이전 과정의 마지막 여섯 번과 지금 과정의 처음 여섯 번(각각 세 번 이상일 때) */
   var lo=dated.filter(function(x){return x.acc!=null&&x.L===cur-1;}).sort(function(p,q){return q.t-p.t;}).slice(0,6), up=md.filter(function(x){return x.acc!=null;}).sort(function(p,q){return p.t-q.t;}).slice(0,6), nd=Math.min(lo.length,up.length);
   if(nd>=3){o.p.drop=clip((avg(up)-avg(lo))*nd/(nd+4),-0.15,0.05);o.dropN=nd;}
   /* 가장 낮은 영역(두 번 이상 점수가 있는 영역 가운데) */
   o.p.d.forEach(function(v,a){if(o.score.nA[a]>=2&&(o.weak==null||v<o.p.d[o.weak])) o.weak=a;});
   o.few=subs.length<4;
  }
  return o;
 }
 /* 문법 과정 학생: 문법 과제 기록(회차, 정답률)으로 봅니다 */
 if(asGram){
  var G=(d.grammatik||[]).filter(function(x){return x&&num(x.n)!=null;}), N=C.gramSessions;
  var maxN=G.length?Math.min(N,Math.max.apply(null,G.map(function(x){return +x.n;}))):0;
  var gd=G.map(function(x){return parseD(x.date);}).filter(function(x){return x!=null;});
  var byDate=gd.length?Math.min(N,Math.floor(Math.max(0,now-Math.min.apply(null,gd))/(3.5*DAY))+1):0;
  var due=Math.max(maxN,byDate), R=G.filter(function(x){return num(x.rate)!=null;}).map(function(x){
   var t=parseD(x.date), v=clip(num(x.rate),0,100)/100; return {x:t==null?0:Math.max(0,(now-t)/(7*DAY)),y:v,a:[v,v,v,v,v,v,null],u:1,t:t};});
  o.kind='gram'; o.cur='G'; o.pos={start:'G',g0:GW*Math.min(1,due/N),Vk:Vk}; o.subs=G.length; o.gram={n:G.length,due:due,total:N};
  if(G.length&&due>0&&R.length){
   take(scoreOf(R,R.filter(function(x){return x.t!=null;})),{h:Math.min(1,G.length/due),raw:Math.min(1,G.length/due),sd:0.1,hd:0.15,fill:0,weeks:0,n:G.length,on:0});
   o.few=G.length<4;
  }
  return o;
 }
 return o;
}

/* ---------- 표시 ---------- */
function esc(s){return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}
function pct(x){return Math.round(x*100);}
function ko(n){return Math.round(n).toLocaleString('ko-KR');}
var CAPW=CAPY*365.25/7;
function dateAt(weeks){return new Date(today0()+Math.round(weeks*7)*DAY);}
function ymText(weeks){
 if(weeks==null||!isFinite(weeks)) return '—';
 if(weeks>CAPW) return CAPY+'년 이상';
 var d=dateAt(weeks);
 return d.getUTCFullYear()+'년 '+(d.getUTCMonth()+1)+'월';
}
function afterText(weeks){
 if(weeks==null||!isFinite(weeks)) return '';
 if(weeks>CAPW) return '';
 if(weeks<=1e-6) return '지금';
 if(weeks<1) return '1주 안';
 return spanText(weeks)+' 뒤';
}
/* 기간을 말로: 한 달이 안 되면 주, 두 해가 안 되면 개월, 그보다 길면 년과 개월 */
function spanText(weeks){
 var m=weeks*7/30.44, y, r;
 if(m<1) return '약 '+Math.max(1,Math.round(weeks))+'주';
 if(Math.round(m)<24) return '약 '+Math.round(m)+'개월';
 y=Math.floor(Math.round(m)/12); r=Math.round(m)-12*y;
 return '약 '+y+'년'+(r?' '+r+'개월':'');
}
/* 예상 범위: 이른 달 ~ 늦은 달. 같은 달이면 적지 않습니다 */
function rangeText(lo,hi){
 if(!(lo<=CAPW)) return '';
 var a=dateAt(lo), b=hi<=CAPW?dateAt(hi):null, y=a.getUTCFullYear(), m=a.getUTCMonth()+1;
 if(!b) return y+'년 '+m+'월 이후';
 if(b.getUTCFullYear()===y&&b.getUTCMonth()+1===m) return '';
 return y+'년 '+m+'월 ~ '+(b.getUTCFullYear()===y?'':b.getUTCFullYear()+'년 ')+(b.getUTCMonth()+1)+'월';
}
function levelName(c){return c==='G'?'문법 과정':NAMES[c]+' 과정';}
var GATE={p:'과제 점수',v:'필수 단어',h:'학습 시간'};
function gateName(x){return x.gate==='a'?AN[x.ga]+' 점수':GATE[x.gate];}
/* 받침에 맞는 조사 */
function josa(w,a,b){var c=w.charCodeAt(w.length-1);return w+((c>=0xAC00&&c<=0xD7A3&&(c-0xAC00)%28)?a:b);}
function lvJosa(n){return n+(n==='B1'?'은':'는');}

var CSS='.ach-lv{display:grid;gap:10px;grid-template-columns:repeat(3,1fr)}.ach-lv.n2{grid-template-columns:repeat(2,1fr)}.ach-lv.n1{grid-template-columns:1fr}'
+'.ach-t{border:1px solid var(--line);border-radius:12px;padding:12px 14px;background:#fff;min-width:0}'
+'.ach-t.cur{border-color:var(--acc);background:#f1f3f8}'
+'.ach-t .k{font-size:13px;font-weight:700;color:var(--mute);line-height:1.4}.ach-t.cur .k{color:#2E3A55}'
+'.ach-t .v{font-size:20px;font-weight:700;line-height:1.35;white-space:nowrap}'
+'.ach-t .s,.ach-t .r{font-size:12.5px;color:var(--mute);line-height:1.5}'
+'.ach-top{padding:16px;background:#F5EFE3;border-color:#E2D3B5;border-left:5px solid #B08D57}.ach-top .rhead{margin-bottom:10px}.ach-top h2{margin:0;color:#5A4426}.ach-top .note{margin-top:8px;color:#6B5B44}'
+'.ach-top .btn{background:#fff;border-color:#B08D57;color:#5A4426}.ach-top .btn:hover,.ach-top .btn:focus-visible{background:#EFE4CF}'
+'.ach-top .ach-t{border-color:#E2D3B5}.ach-top .ach-t.cur{background:#fff;border-color:#2E3A55;box-shadow:inset 0 0 0 1px #2E3A55}'
+'.ach-tip{margin:0 0 14px}.ach-tip h3{margin:0 0 4px;font-size:13.5px;color:#5A4426}.ach-tip ul{list-style:none;margin:0;padding:0}'
+'.ach-tip li{display:flex;justify-content:space-between;gap:12px;align-items:baseline;padding:5px 0;border-top:1px solid #E8DCC3;font-size:14px;line-height:1.5}.ach-tip li b{white-space:nowrap;color:#2E3A55}'
+'.ach-src{margin:12px 0 0;border-top:1px solid #E2D3B5}.ach-src>summary{cursor:pointer;min-height:44px;display:flex;align-items:center;font-weight:700;font-size:14px;color:#5A4426;list-style:none}.ach-src>summary::-webkit-details-marker{display:none}'
+'.ach-src>summary::after{content:"";width:7px;height:7px;margin-left:9px;border-right:2px solid #B08D57;border-bottom:2px solid #B08D57;transform:translateY(-2px) rotate(45deg)}.ach-src[open]>summary::after{transform:translateY(2px) rotate(-135deg)}'
+'.ach-src .ach-in{padding-bottom:2px}.ach-src>summary:focus-visible{outline:2px solid #B08D57;outline-offset:2px;border-radius:6px}'
+'.ach-tb{width:100%;border-collapse:collapse;background:#fff;border:1px solid #E2D3B5;border-radius:10px;overflow:hidden;font-size:14px;line-height:1.5}'
+'.ach-tb th,.ach-tb td{padding:8px 12px;text-align:left;vertical-align:top;border-top:1px solid var(--line)}.ach-tb thead th{border-top:0;font-size:12.5px;color:var(--mute);font-weight:600;background:#FBF8F1}'
+'.ach-tb tbody th{font-weight:600;width:46%}.ach-tb small{display:block;font-weight:400;font-size:12.5px;color:var(--mute)}.ach-tb .n{font-weight:700;font-variant-numeric:tabular-nums}.ach-tb .up{color:#2E3A55;font-weight:700}.ach-tb .dn{color:#8A5A2B;font-weight:700}.ach-tb .no{color:var(--mute)}'
+'.ach-pos{margin:0 0 14px;font-size:14.5px}.ach-pos b{color:#2E3A55}'
+'.ach-bar{height:6px;border-radius:3px;background:var(--line);overflow:hidden;margin:8px 0 0;max-width:320px}.ach-bar i{display:block;height:100%;background:var(--acc);border-radius:3px}'
+'.ach-voc{margin-top:10px}'
+'.ach-ctl{display:grid;grid-template-columns:1fr 1fr;gap:18px 28px;margin:20px 0 6px}'
+'.ach-ctl label{display:block;min-width:0}'
+'.ach-ctl .hd{display:flex;justify-content:space-between;align-items:baseline;gap:8px;font-weight:600;font-size:14.5px}'
+'.ach-ctl output{color:#2E3A55;font-weight:700;font-variant-numeric:tabular-nums;white-space:nowrap}'
+'.ach-ctl input[type=range]{display:block;width:100%;height:30px;margin:2px 0 0;accent-color:var(--acc);cursor:pointer}'
+'.ach-ctl small{display:block;color:var(--mute);font-size:12.5px;line-height:1.5}'
+'#ach-res{position:sticky;top:0;z-index:2;background:var(--card);padding:8px 0 10px;margin:-8px 0 0;border-bottom:1px solid var(--line)}'
+'.ach-why{margin:10px 0 0;font-size:14px}'
+'.ach-act{display:flex;flex-wrap:wrap;gap:8px;margin-top:14px}'
+'.ach-st{margin:0 0 14px}.ach-st .tabs{margin:6px 0 0}'
+'details.ach-d{margin:14px 0}details.ach-d summary{cursor:pointer;font-weight:700;font-size:15px;list-style-position:inside}'
+'details.ach-d ul{margin:10px 0 0;padding-left:20px}details.ach-d li{margin:4px 0;font-size:14px}'
+'@media (max-width:560px){.ach-ctl{grid-template-columns:1fr;gap:14px}'
+'.ach-lv,.ach-lv.n2{grid-template-columns:1fr;gap:6px}'
+'.ach-t{display:grid;grid-template-columns:2.6em 1fr auto;align-items:baseline;column-gap:10px;padding:9px 12px}'
+'.ach-t .v{font-size:16px}.ach-t .s{text-align:right;font-size:12px}.ach-t .r{grid-column:2/-1;font-size:12px}'
+'.ach-tb thead{display:none}.ach-tb,.ach-tb tbody{display:block}.ach-tb tr{display:grid;grid-template-columns:1fr auto;column-gap:12px;padding:9px 12px;border-top:1px solid var(--line)}.ach-tb tbody tr:first-child{border-top:0}'
+'.ach-tb th,.ach-tb td{padding:0;border:0}.ach-tb tbody th{width:auto}.ach-tb td.n{text-align:right}.ach-tb td.f{grid-column:1/-1;font-size:13px;margin-top:2px}.ach-tb td.f small{display:inline;font-size:12px}.ach-tb td.f span+small{margin-left:6px}}';
function injectStyle(){
 if(document.getElementById('ach-css')) return;
 var s=document.createElement('style'); s.id='ach-css'; s.textContent=CSS; document.head.appendChild(s);
}
/* 레벨별 도달 시점 칸 */
function tilesHtml(P,cur){
 var lv=P.lv, n=3-P.first, h='<div class="ach-lv n'+n+'">', i;
 for(i=P.first;i<3;i++){
  var x=lv[i-P.first], here=(cur!=='G'&&i===cur), v, s, r='';
  if(!x||!x.ok){v='—';s='';}
  else if(x.t<=1e-6){v='기준 충족';s='지금';}
  else{v=ymText(x.t);s=afterText(x.t);if(x.hi!=null)r=rangeText(x.lo,x.hi);}
  h+='<div class="ach-t'+(here?' cur':'')+'"><div class="k">'+NAMES[i]+'</div><div class="v">'+esc(v)+'</div><div class="s">'+esc(s)+'</div>'+(r?'<div class="r">범위 '+esc(r)+'</div>':'')+'</div>';
 }
 return h+'</div>';
}
/* 기록에서 가져온 값(슬라이더와 같은 단위). 단어 암기는 하루 단위(7의 배수), 자습은 15분 단위로 맞춥니다.
   슬라이더의 위쪽 끝보다 많이 하는 학생은 그 학생의 값까지 슬라이더를 넓힙니다 */
function wordsOf(A){
 var r=A.voka?A.voka.rate:null; if(r==null) return W_DEF;
 if(r<=0) return 0;
 return Math.min(W_TOP,Math.max(7,7*Math.round(r/7)));     /* 조금이라도 외웠으면 하루 1개부터 */
}
function mine(A){return {h:pct(A.p.h),s:pct(A.p.s),e:15*Math.round(A.p.e/15),w:wordsOf(A),r:pct(A.p.ret),a:A.weak==null?null:pct(clip(A.p.s+A.p.d[A.weak],0,1))};}
/* 슬라이더 값으로 계산에 쓰는 값을 만듭니다. 나머지(점수의 변화, 다른 영역의 차이, 시험 점수 등)는 기록에서 구한 값 그대로입니다 */
function parOf(A,v){
 var p=copy(A.p); p.h=v.h/100; p.s=v.s/100; p.e=v.e; p.w=v.w; p.ret=v.r/100; p.d=A.p.d.slice();
 if(A.weak!=null&&v.a!=null) p.d[A.weak]=v.a/100-p.s;
 return p;
}
function run(A,pos,v){return forecast(pos,parOf(A,v),A.sd);}
/* 아직 기준을 채우지 못한 첫 레벨의 자리(P.lv의 번호) */
function goal(P){var k;for(k=0;k<P.lv.length;k++) if(P.lv[k].ok&&P.lv[k].t>1e-6) return k;return -1;}

/* 예상을 앞당기는 방법: 한 가지씩 바꾸어 계산해 가장 많이 앞당겨지는 세 가지 */
function tipsOf(A,v,P){
 var k=goal(P), L=[]; if(k<0||P.lv[k].t>CAPW) return L;
 function add(n,ch){var q=copy(v),i,z,g;for(i in ch)q[i]=ch[i];z=run(A,A.pos,q).lv[k];if(z&&z.ok){g=P.lv[k].t-z.t;if(g>=1) L.push({n:n,g:g});}}
 if(v.h<95) add('과제를 빠짐없이 내면',{h:100});
 if(A.weak!=null&&v.a<v.s-4) add(josa(AN[A.weak],'이','가')+' 과제 평균('+v.s+'%)까지 오르면',{a:v.s});
 if(v.s<90) add('과제 점수가 모두 10%p 오르면',{s:v.s+10,a:v.a==null?null:Math.min(100,v.a+10)});
 if(v.w<W_DEF) add('단어를 하루 10개씩 외우면',{w:W_DEF}); else add('단어를 하루 5개 더 외우면',{w:v.w+35});
 if(A.voka.retN>=X.retN&&v.r<87) add('복습해서 단어의 90%를 기억하면',{r:90});
 add('자습을 한 주에 1시간 늘리면',{e:v.e+60});
 return L.sort(function(a,b){return b.g-a.g;}).slice(0,3);
}
/* 예상에 쓴 기록: 항목마다 내 값과, 그 항목만 기준값으로 바꾸었을 때 도달이 얼마나 달라지는지. eff가 false이면 영향은 계산하지 않습니다(항목 수만 셀 때) */
function rowsOf(A,v,P,eff){
 var R=[], k=goal(P), V=A.voka, S=A.score, H=A.hw, G=A.kind==='gram', a, t, cv, n;
 function ef(ch,at){
  var j=at==null?k:at, p, z; if(eff===false||k<0||!P.lv[j]||!P.lv[j].ok) return null;
  p=parOf(A,v); ch(p); z=forecast(A.pos,p,A.sd).lv[j]; return z&&z.ok?P.lv[j].t-z.t:null;
 }
 /* no: 기록이 없어 기준값을 쓰거나 아직 반영하지 않는 항목. 표에는 보이지만 '예상에 쓴 기록 N가지'에 세지 않습니다 */
 function add(n,val,sub,e,ref,no){R.push({n:n,v:val,s:sub,e:e,r:ref,no:!!no});}
 if(S){
  add('과제 이행률',v.h+'%',G?'문법 과정 과제 '+A.gram.due+'회 가운데 '+A.gram.n+'회':'최근 '+H.weeks+'주에 낸 과제 '+H.n+'회. 최근에 낸 것일수록 크게 셉니다.'+(H.fill?' 4주가 되기 전까지는 기준값과 섞습니다.':''),ef(function(p){p.h=C.crit.hRef;}),'기준 80%');
  add('과제 점수',v.s+'%','채점한 과제 '+S.n+'회의 '+(G?'정답률':'평균')+'이며 최근 것일수록 크게 셉니다.'+(S.fill?' 3회가 되기 전까지는 기준값과 섞습니다.':''),ef(function(p){p.s=C.crit.sRef;if(A.weak!=null)p.d=A.p.d.slice();}),'기준 80%');
  t=S.b*30.44/7*100;
  add('점수의 변화',Math.abs(t)<0.05?'변화 없음':'한 달에 '+(t>0?'+':'−')+Math.abs(t).toFixed(1)+'%p',S.b?'지금의 변화가 점점 줄어들며 이어지는 것으로 봅니다.':'점수가 네 번, 3주 넘게 쌓이면 반영합니다.',S.b?ef(function(p){p.b=0;}):null,S.b?'변화가 없을 때와 비교':'',!S.b);
  if(A.weak!=null) add('영역별 점수',AN[A.weak]+' '+v.a+'%',A.p.d.map(function(x,i){return S.nA[i]?AN[i]+' '+pct(clip(A.p.s+x,0,1)):'';}).filter(Boolean).join(' · '),ef(function(p){p.d=[0,0,0,0,0,0];}),'모든 영역이 같을 때와 비교');
  cv=P.lv[0]&&A.p.tests[P.lv[0].i][6];
  if(A.p.sp!=null||cv) add('말하기',pct(A.p.sp!=null&&!cv?A.p.sp:cv.p)+'%',(A.p.sp!=null?'과제의 말하기 '+A.spN+'회':'')+(cv?(A.p.sp!=null?', ':'')+cntText(cv.cnt):'')+'.',ef(function(p){p.sp=null;p.tests=p.tests.map(function(T){var q=T.slice();q[6]=null;return q;});}),'말하기를 넣지 않을 때와 비교');
  [2,3,5].forEach(function(a){
   var q=P.lv[0]&&A.p.tests[P.lv[0].i][a]; if(!q) return;
   add((a===2?'읽기':a===3?'듣기':'쓰기')+' 시험 점수',pct(q.p)+'%',NAMES[P.lv[0].i]+' '+cntText(q.cnt)+'.',ef(function(p){p.tests=p.tests.map(function(T){var z=T.slice();z[a]=null;return z;});}),'시험 점수를 넣지 않을 때와 비교');
  });
  if(A.dropN&&P.lv[1]) add('과정이 오를 때',(A.p.drop>=0?'+':'−')+Math.abs(A.p.drop*100).toFixed(0)+'%p','이전 과정의 마지막 과제와 지금 과정의 처음 과제를 견준 값입니다. '+NAMES[P.lv[1].i]+' 예상에 씁니다.',ef(function(p){p.drop=0;},1),'차이가 없을 때와 비교');
 }
 if(V.Vk){
  t=A.pos&&A.pos.start!=='G'?A.pos.start:0; n=keptWords(V.Vk,v.r/100);
  add('외운 단어',ko(V.Vk.reduce(function(p,x,i){return p+Math.min(INC[i],x.v);},0))+'개',V.lists.map(function(x,i){return x.v||x.full?NAMES[i]+' '+(x.full?'끝냄':ko(Math.min(INC[i],x.v))+'/'+ko(INC[i])):'';}).filter(Boolean).join(' · ')+'. 기억하는 단어로는 '+ko(n)+'개이고 '+NAMES[t]+'에 필요한 단어는 '+ko(LV[t].vn)+'개입니다.',null,'지금 위치');
 }
 add('한 주에 외우는 단어',v.w+'개',V.how==='live'?'VOKALAB에 저장된 최근 '+V.win.weeks+'주의 기록. 최근일수록 크게 셉니다.':V.how==='rep'?'최근 VOKA 리포트 '+V.win.n+'개에 적힌 단어 수':'단어 기록이 없어 기준값을 씁니다.',V.how?ef(function(p){p.w=W_DEF;}):null,V.how?'기준 70개':'',!V.how);
 add('단어 기억 비율',v.r+'%',V.retN?'「오늘 복습」에서 다시 본 단어 '+ko(V.retN)+'개 가운데 맞힌 비율'+(V.retN<100?'. 100개가 되기 전에는 기본값 75% 쪽에 가깝습니다':'')+'.':'「오늘 복습」 기록이 없어 기준값을 씁니다.',V.retN?ef(function(p){p.ret=X.ret0;}):null,V.retN?'기준 75%':'',!V.retN);
 t=A.study; if(A.rec) add('추가 자습',v.e?'주 '+v.e+'분':'없음',v.e?t.by.map(function(m,i){return m>=2.5?AN[i]+' '+Math.round(m)+'분':'';}).concat([t.x>=2.5?'말하기 연습·교재·복습 '+Math.round(t.x)+'분':'']).filter(Boolean).join(' · ')+'. 단어장은 뺐습니다.':'최근 Lehrwerk 앱에서 단어장 말고 공부한 기록이 없습니다.',v.e?ef(function(p){p.e=0;}):null,v.e?'자습이 없을 때와 비교':'',!v.e);
 if(H&&!G) add('과제를 낸 주',H.weeks+'주 가운데 '+H.on+'주','고르게 낼수록 예상 범위가 좁아집니다.',null,'예상 범위에 반영');
 if(A.dpw!=null) add('공부한 날','주 '+(Math.round(A.dpw*10)/10)+'일','최근 4주에 앱에서 공부한 날입니다. 많을수록 예상 범위가 좁아집니다.',null,'예상 범위에 반영');
 return R;
}
function cntText(c){return [c.ze+c.mt?'모의고사 '+(c.ze+c.mt)+'회':'',c.tr?'훈련 '+c.tr+'회(처음 푼 정답률)':'',c.sp?'말하기 평가 '+c.sp+'회':''].filter(Boolean).join(', ');}
/* nm: 영향을 견주는 레벨. 남은 레벨이 없으면(모두 도달) 빈 글자이고, 이때는 영향 칸을 두지 않습니다 */
function rowsHtml(R,nm){
 return '<table class="ach-tb"><thead><tr><th scope="col">기록</th><th scope="col">내 값</th>'+(nm?'<th scope="col">'+nm+' 도달에 준 영향</th>':'')+'</tr></thead><tbody>'+R.map(function(r){
  var c='no', t='';
  if(r.e!=null){if(Math.abs(r.e)<0.5) t='거의 없음'; else{t=spanText(Math.abs(r.e))+(r.e>0?' 늦어짐':' 빨라짐');c=r.e>0?'dn':'up';}}
  return '<tr><th scope="row">'+esc(r.n)+(r.s?'<small>'+esc(r.s)+'</small>':'')+'</th><td class="n">'+esc(r.v)+'</td>'+(nm?'<td class="f">'+(t?'<span class="'+c+'">'+t+'</span>':'')+(r.r?'<small>'+esc(r.r)+'</small>':'')+'</td>':'')+'</tr>';
 }).join('')+'</tbody></table>';
}
var LOADTX={load:'학습 앱 기록을 불러오고 있습니다. 다 불러오면 예상이 달라질 수 있습니다.',fail:'학습 앱 기록을 불러오지 못해 리포트에 있는 기록만으로 계산했습니다.',part:'저장 서버에 연결하지 못해 이 기기에 있는 학습 앱 기록으로 계산했습니다.'};
function loadHtml(ld){return LOADTX[ld]?'<p class="note" role="status">'+LOADTX[ld]+'</p>':'';}

/* 학생 화면 위쪽: 레벨 도달 예상. rec: 학습 앱 기록(없으면 null), ld: 기록을 불러오는 상태(load · fail · part).
   '예상에 쓴 기록'의 영향은 항목마다 다시 계산해야 하므로, 학생이 펼칠 때 계산해서 채웁니다(bindTop) */
var last=null;
function topHtml(d,rec,ld){
 var A=analyze(d,rec); last=null;
 if(A.kind==='none') return '';
 /* 기본 레벨이 정규 과정이 아닌 학생(ZERTIFIKAT, SNU)은 최근에 낸 정규 과정 과제가 있을 때만 analyze가 위치를 줍니다. C1 학생에게는 주지 않습니다 */
 injectStyle();
 var head='<section class="card ach-top" id="ach-top" aria-label="레벨 도달 예상"><div class="rhead"><h2>레벨 도달 예상</h2><button type="button" class="btn" id="ach-go">직접 계산해 보기</button></div>';
 if(A.h==null||A.s==null){
  return head+'<p class="note" style="margin-top:0">'+(A.kind==='gram'?'문법 과정 과제의 정답률이 등록되면':'과제 기록이 등록되면')+' 그 기록으로 각 레벨에 도달하는 때를 계산해 여기에 보여 드립니다. 지금은 "성취 평가"에서 값을 넣어 직접 계산해 볼 수 있습니다.</p></section>';
 }
 var v=mine(A), P=run(A,A.pos,v), h=head, k, L, x;
 if(v.h<=0||v.s<=0||!P.lv.length||!P.lv[0].ok){
  var vw=copy(v), Pw; vw.h=100; if(!vw.w) vw.w=W_DEF; Pw=run(A,A.pos,vw); x=vw.s>0&&Pw.lv.length&&Pw.lv[0].ok;
  h+='<p class="note" style="margin:0 0 10px">'+((A.kind!=='gram'&&v.h<=0)?'최근 '+Math.min(WIN,A.hw.weeks)+'주 동안 낸 과제가 없어 ':'')+'지금 흐름으로는 도달 시점이 나오지 않습니다.'
   +(x?' 과제를 매주 내고 평균 점수 '+v.s+'%를 유지하며 단어를 한 주에 '+vw.w+'개 외우면 아래와 같습니다.':'')+'</p>';
  if(x) h+=tilesHtml(Pw,A.cur);
  return h+loadHtml(ld)+'</section>';
 }
 k=goal(P); x=k<0?null:P.lv[k]; L=tipsOf(A,v,P);
 h+=tilesHtml(P,A.cur)+'<p class="note">'
  +(P.lv[0].t<=1e-6&&A.kind==='reg'?lvJosa(NAMES[P.first])+' 계산 기준을 채웠습니다.'+(P.first<2?' 다음 과정으로 올라가는 때는 선생님이 정합니다.':'')+' ':'')
  +(x?'최근 흐름이 이어질 때의 예상입니다. '+NAMES[x.i]+'에서 가장 늦게 채워지는 기준은 '+gateName(x)+'입니다.':'')
  +(L.length?' '+L[0].n+' '+spanText(L[0].g)+' 빨라집니다.':'')
  +(A.few?' 과제 기록이 '+A.subs+'회뿐이어서 기록이 쌓이면 예상이 달라질 수 있습니다.':'')+'</p>';
 last={A:A,v:v,P:P,L:L,nm:x?NAMES[x.i]:''};
 h+='<details class="ach-src"><summary>예상에 쓴 기록 '+rowsOf(A,v,P,false).filter(function(r){return !r.no;}).length+'가지</summary><div class="ach-in"></div></details>';
 return h+loadHtml(ld)+'</section>';
}
/* 펼친 내용: 앞당기는 방법과 기록 표 */
function fillTop(el){
 var q=last, b=el&&el.querySelector('.ach-in'); if(!q||!b||b.firstChild) return;
 b.innerHTML=(q.L.length>1?'<div class="ach-tip"><h3>'+q.nm+' 도달을 앞당기는 방법</h3><ul>'+q.L.map(function(x){return '<li><span>'+esc(x.n)+'</span><b>'+spanText(x.g)+' 빨라짐</b></li>';}).join('')+'</ul></div>':'')
  +rowsHtml(rowsOf(q.A,q.v,q.P),q.nm)
  +(q.nm?'<p class="note">영향은 그 항목만 기준으로 바꾸어 계산한 결과와의 차이입니다. 레벨에 도달하려면 과제 점수, 영역별 점수, 필수 단어, 학습 시간을 모두 채워야 하므로, 이미 넉넉한 기준에 드는 항목은 영향이 거의 없습니다. 예상은 앞으로의 과제, 단어, 자습이 지금과 달라지는 200가지 경우를 계산한 가운데 값이고, 범위는 그 가운데 이른 쪽과 늦은 쪽 10%를 뺀 것입니다.</p>':'');
}
/* topHtml을 화면에 넣은 뒤에 부릅니다. open: 펼쳐 둔 채로 새로 그릴 때 */
function bindTop(open){
 var el=document.querySelector('#ach-top .ach-src'); if(!el) return;
 el.addEventListener('toggle',function(){if(el.open) fillTop(el);});
 if(open){fillTop(el);el.open=true;}
}

/* "성취 평가" 탭 */
var state=null;   /* {v:{h,s,e,w,r,a}, start:고른 시작 과정, on:학생이 값을 바꾸었는지} */
var START=[['G','문법 과정'],[0,'A2 과정'],[1,'B1 과정'],[2,'B2 과정']];
function reset(){state=null;}
function touched(){return !!(state&&state.on);}   /* 학생이 값을 바꾸어 보는 중인지 */
function render(pane,d,rec){
 injectStyle();
 var A=analyze(d,rec), has=(A.h!=null&&A.s!=null), def=mine(A), V=A.voka, Vk=V.Vk;
 /* 단어 기록으로 본 지금 과정(k)의 필수 단어. 지금 과정보다 낮은 단어장을 아직 하고 있으면 그 단어장을 보여 줍니다 */
 function vocPos(k){
  if(!Vk) return '';
  var j=(V.top<k)?Math.max(0,V.top):k, L=V.lists[j], tot=ko(INC[j]), got=Math.min(INC[j],Math.round(Vk[j].v)), q=Math.round(got/INC[j]*100), t;
  if(L.full) t=NAMES[j]+'보다 높은 단어장을 하고 있어 '+NAMES[j]+' 필수 단어 '+tot+'개는 모두 외운 것으로 계산했습니다.';
  else{
   t='단어 기록으로 보면 '+NAMES[j]+' 필수 단어 '+tot+'개'+(got>=INC[j]?'를 모두 외웠습니다.':' 가운데 '+ko(got)+'개를 외웠습니다.');
   if(L.gaps>0) t+=' 리포트가 없는 '+L.gaps+'개 주차는 리포트가 있는 주차만큼 외운 것으로 계산했습니다.';
   if(j<k&&got<INC[j]) t+=' '+NAMES[k]+' 도달에는 남은 '+NAMES[j]+' 단어도 외워야 하는 것으로 계산했습니다.';
  }
  return '<div class="ach-voc">'+t+'<div class="ach-bar" role="img" aria-label="'+NAMES[j]+' 필수 단어 '+q+'%"><i style="width:'+q+'%"></i></div></div>';
 }
 if(!state||!state.on) state={v:copy(def),start:state?state.start:0,on:false};
 if(state.v.a==null) state.v.a=def.a;
 var v=state.v, h='<section class="card"><h2>성취 평가</h2><p class="sub">과제, 자습, 단어 암기를 바꾸면 각 레벨에 도달하는 때가 어떻게 달라지는지 계산합니다.</p>';
 if(A.kind==='reg'){
  var p=Math.min(1,mean(A.pos.P)/A.target);
  var cnt=A.inLevel&&A.prior?'등록된 '+NAMES[A.cur]+' 과제 '+A.inLevel+'회와 그 전에 낸 '+A.prior+'회로':A.inLevel?'등록된 '+NAMES[A.cur]+' 과제 '+A.inLevel+'회로':A.prior?'그 전에 낸 '+NAMES[A.cur]+' 과제 '+A.prior+'회로':'';
  h+='<div class="ach-pos"><b>현재 '+levelName(A.cur)+'</b> · '+(cnt?cnt+' 과제 기준의 '+pct(p)+'%를 채웠습니다.':'등록된 '+NAMES[A.cur]+' 과제가 아직 없어 과정을 지금 시작하는 것으로 계산합니다.')
   +(cnt?'<div class="ach-bar" role="img" aria-label="과제 기준 '+pct(p)+'%"><i style="width:'+pct(p)+'%"></i></div>':'')+vocPos(A.cur)+'</div>';
 }else if(A.kind==='gram'){
  h+='<div class="ach-pos"><b>현재 문법 과정</b> · '+(A.gram.due?'16회 가운데 '+A.gram.due+'회까지 진행한 것으로 계산합니다.':'과정을 지금 시작하는 것으로 계산합니다.')+vocPos(0)+'</div>';
 }else{
  h+='<div class="ach-st"><b>어느 과정부터 계산할지 고르십시오.</b><div class="tabs" id="ach-st" role="group" aria-label="시작 과정">';
  START.forEach(function(s,i){h+='<button type="button" class="tab" data-i="'+i+'" aria-selected="'+(i===state.start)+'">'+s[1]+'</button>';});
  h+='</div></div>';
 }
 function ctl(id,nm,max,step,val,sm){return '<label for="ach-'+id+'"><span class="hd"><span>'+nm+'</span><output id="ach-'+id+'o" for="ach-'+id+'"></output></span><input type="range" id="ach-'+id+'" min="'+(id==='r'?30:0)+'" max="'+max+'" step="'+step+'" value="'+val+'"><small>'+sm+'</small></label>';}
 var wk=A.weak==null?'':AN[A.weak];
 h+='<div id="ach-res" aria-live="polite"></div>';
 h+='<div class="ach-ctl">'
  +ctl('h','과제 이행률',100,1,v.h,'매주 나오는 과제 가운데 내는 비율입니다.')
  +ctl('s','과제 정답률',100,1,v.s,'낸 과제의 평균 점수입니다.')
  +(wk?ctl('a','가장 낮은 영역 · '+wk,100,1,v.a,'영역 하나하나가 48%를 채워야 레벨에 도달한 것으로 봅니다.'):'')
  +ctl('e','추가 자습 (주)',Math.max(E_MAX,def.e),15,v.e,'수업, 과제, 단어 암기 밖에서 하는 듣기, 읽기, 복습 시간입니다.')
  +ctl('w','단어 암기 (주)',Math.max(W_MAX,def.w),7,v.w,'Vokalab에서 '+(Vk?'앞으로 ':'')+'한 주에 외우는 단어 수입니다.')
  +ctl('r','단어 기억 비율',100,1,v.r,'외운 단어를 며칠 뒤 복습에서 다시 맞히는 비율입니다.')
  +'</div>';
 h+='<div class="ach-act"><button type="button" class="btn" id="ach-rs">'+(has?'내 기록 값으로':'처음 값으로')+'</button></div>';
 h+='<p class="note" style="margin-top:14px">'+(has?'처음 값은 내 기록에서 가져왔습니다. 점수의 변화, 영역마다의 차이, 시험 점수처럼 여기에서 바꾸지 않는 값도 기록에 있는 대로 계산합니다.':'처음 값은 과제의 80%를 내고 80%를 맞히는 경우입니다.')
  +(V.how?'':' 단어 기록이 없어 단어 암기는 주 '+W_DEF+'개로 두었습니다.')+' 학습량으로 계산한 예상이고, 같은 학습량으로도 결과는 사람마다 다릅니다.</p>';
 h+='</section>';
 h+='<details class="card ach-d"><summary>계산 기준</summary><ul>'
  +'<li><b>과정 기간.</b> A2 '+LV[0].wk+'주, B1 '+LV[1].wk+'주, B2 '+LV[2].wk+'주이고 한 주에 한 챕터를 합니다. 과제의 80%를 내고 80%를 맞히며 단어를 하루 '+Math.round(W_DEF/7)+'개씩 외우면 이 기간에 도달하는 것으로 계산합니다. 더 많이 하면 빨라지고 덜 하면 늦어집니다.</li>'
  +'<li>한 레벨에 도달했다고 보는 때는 아래 네 가지를 모두 채운 때입니다.</li>'
  +'<li><b>과제.</b> 그 과정에서 얻은 과제 점수(이행률 × 정답률)의 합이 과정 기간에 나오는 과제의 '+pct(TH)+'% 이상입니다. 점수가 더 높으면 과정 중간에 채우고, 낮으면 과정을 더 들어야 합니다. 영역을 빼고 낸 과제는 낸 영역만큼만 셉니다.</li>'
  +'<li><b>영역별 점수.</b> 문법, 어휘, 독해, 듣기, 문장 만들기, 작문 하나하나가 과정 기간에 나오는 과제의 '+pct(TH*X.amin)+'% 이상입니다. 과제의 80%를 내고 그 영역을 60% 맞힌 값이며, 60%는 Goethe와 telc 시험의 합격선입니다. 말하기 점수가 있으면 말하기도 봅니다.</li>'
  +'<li><b>필수 단어.</b> 기억하는 단어와 수업·과제에서 익힌 단어를 더한 수가 A2 '+ko(LV[0].vn)+'개, B1 '+ko(LV[1].vn)+'개, B2 '+ko(LV[2].vn)+'개 이상입니다. 하루 '+Math.round(W_DEF/7)+'개씩 외우는 학생이 과정 기간을 마칠 때 아는 단어의 '+pct(X.fit)+'%입니다. 시험용 단어 전체는 A2까지 '+ko(LV[0].vt)+'개, B1까지 '+ko(LV[1].vt)+'개, B2까지 '+ko(LV[2].vt)+'개입니다. 기억하는 단어는 외운 단어에 단어 기억 비율을 곱한 수이고, 복습에서 다시 맞힌 단어는 모두 기억하는 것으로 셉니다. 더 높은 단어장을 하고 있으면 그 아래 단어장은 끝낸 것으로 봅니다.</li>'
  +'<li><b>학습 시간.</b> 수업, 과제, 단어 암기, 자습 시간을 더한 값이 레벨마다 정한 최소 학습 시간 이상입니다. 같은 학생이 과정 기간에 공부하는 시간의 '+pct(X.fit)+'%입니다.</li>'
  +'<li><b>시험 점수.</b> 지금 과정과 같은 레벨의 모의고사, 독해 · 듣기 훈련, 말하기 평가 점수가 있으면 그 영역에서 지금까지 채운 만큼을 시험 점수와 섞어 고칩니다. 60%면 그 영역을 다 채운 것, 30%면 과정을 막 시작한 것으로 봅니다. 시험을 많이 볼수록, 최근에 볼수록 크게 반영합니다('+pct(X.omax)+'%까지).</li>'
  +'<li><b>추가 자습.</b> 자습을 하면 그 영역의 과제 점수가 그만큼 빨리 쌓이는 것으로 계산합니다. 한 주에 쌓이는 점수는 한 챕터 분량까지입니다.</li>'
  +'<li><b>시작 위치.</b> B1, B2 과정은 그 과정에 들어올 때 이전 레벨의 필수 단어와 최소 학습 시간을 채운 것으로 봅니다. 다만 단어 기록으로 보아 이전 레벨의 단어장을 아직 하고 있으면 남은 단어도 외워야 하는 것으로 계산합니다.</li>'
  +'<li><b>예상과 범위.</b> 앞으로의 과제, 점수, 단어, 자습이 지금과 달라지는 200가지 경우를 계산해 가운데 값을 예상으로 쓰고, 이른 쪽과 늦은 쪽 10%를 뺀 것을 범위로 보여 줍니다. 기록이 고르고 많을수록 범위가 좁아집니다.</li>'
  +'<li>한 주에 한 챕터를 하고 수업은 주 2회(80분 + 50분), 문법 과정은 2개월(주 2회)로 계산합니다. 쉬는 주는 넣지 않았습니다.</li>'
  +'</ul></details>';
 pane.innerHTML=h;
 function q(id){return pane.querySelector('#'+id);}
 function pos(){return A.pos||{start:START[state.start][0],g0:0,W:0,Vk:Vk};}
 var IDS=['h','s','e','w','r'].concat(wk?['a']:[]);
 function draw(){
  IDS.forEach(function(i){v[i]=+q('ach-'+i).value;});
  q('ach-ho').textContent=v.h+'%'; q('ach-so').textContent=v.s+'%'; q('ach-eo').textContent=v.e+'분'; q('ach-ro').textContent=v.r+'%'; if(wk) q('ach-ao').textContent=v.a+'%';
  q('ach-wo').textContent=v.w+'개'+(v.w>0?' (하루 '+Math.round(v.w/7)+'개)':'');
  var ps=pos(), P=run(A,ps,v), cur=A.cur!=null?A.cur:ps.start, why='', g={}, ks=[], bad=false, cap=false;
  P.lv.forEach(function(x){if(!x.ok){bad=true;return;} if(x.t>1e-6){var n=gateName(x);if(!g[n]){g[n]={L:[],k:x.gate};ks.push(n);}g[n].L.push(NAMES[x.i]);} if(x.cap&&v.e>0&&x.gate==='p'&&x.t>1e-6) cap=true;});
  if(bad||!P.lv.length) why='과제 점수가 0이면 도달 시점이 나오지 않습니다. 과제 이행률과 정답률을 올려 보십시오.';
  else if(ks.length){
   why=ks.map(function(n,i){return lvJosa(g[n].L.join('·'))+' '+(i===ks.length-1?josa(n,'이','가'):n);}).join(', ')+' 가장 늦게 채워집니다.';
   ks.forEach(function(n){var l=g[n].L.join('·'), k=g[n].k;
    if(k==='a') why+=' '+(n===wk+' 점수'?wk+' 점수를':n.replace(/ 점수$/,'')+' 점수나 과제 이행률을')+' 올리면 '+l+' 도달이 빨라집니다.';
    if(k==='v') why+=' 단어 암기나 단어 기억 비율을 늘리면 '+l+' 도달이 빨라집니다.';
    if(k==='h') why+=' 추가 자습이나 단어 암기를 늘리면 '+l+' 도달이 빨라집니다.';
   });
   if(cap) why+=' 한 주에 쌓이는 과제 점수가 한 챕터 분량에 닿은 과정은 자습을 더 늘려도 빨라지지 않습니다.';
  }
  q('ach-res').innerHTML=tilesHtml(P,cur)+(why?'<p class="ach-why">'+esc(why)+'</p>':'');
 }
 IDS.forEach(function(i){function f(){state.on=true;draw();} q('ach-'+i).addEventListener('input',f);q('ach-'+i).addEventListener('change',f);});
 q('ach-rs').addEventListener('click',function(){IDS.forEach(function(i){q('ach-'+i).value=def[i];});state.on=false;draw();});
 var stb=q('ach-st');
 if(stb) stb.addEventListener('click',function(e){
  var b=e.target.closest('.tab'); if(!b) return;
  state.start=+b.dataset.i; stb.querySelectorAll('.tab').forEach(function(x){x.setAttribute('aria-selected',x===b?'true':'false');}); draw();
 });
 draw();
}

window.HAAchieve={topHtml:topHtml,render:render,reset:reset,touched:touched,analyze:analyze,project:project,forecast:forecast,bindTop:bindTop,reqs:reqs,C:C,X:X,_setNow:function(t){NOW=t;},_mine:mine,_par:parOf,_run:run,_rows:rowsOf,_tips:tipsOf,_words:wordsOf,_vokaWords:vokaParse,_plain:plainHtml};
})();
