/* ==========================================================================
   earth-3d.js — 트리비움 AI 3D 지구-위성 히어로 (독립 모듈 · 의존성 0)
   --------------------------------------------------------------------------
   · 외부 웹(index.html)의 홈 화면 전용. 홈이 아닌 탭에서는
     TriviumOrbit.setActive(false) 로 캔버스를 숨기고 requestAnimationFrame을 멈춥니다.
   · 공개 API: window.TriviumOrbit
       setActive(bool)  화면 표시/정지         pause(bool)  사용자 일시정지
       reset()          시점 초기화            active       현재 표시 상태
       ids · update(id,{role,job,state,tx,rx}) · pulse(id,'tx'|'rx') · useLive()/useDemo()
   · 교체 방법: 이 파일을 통째로 다른 렌더러로 바꾸되 아래 DOM 계약만 지키면 됩니다.
       #trivium .stage 안의 [data-sky] · [data-space] · [data-globe] 캔버스,
       .nodes(위성 버튼 .sat) · dialog(팀 목록/상세) · .pause/.reset/.full 버튼.
       index.html의 <script src="earth-3d.js"></script> 한 줄만 그대로 두면 됩니다.
   ========================================================================== */
(() => {
'use strict';
const root = document.querySelector('#trivium');
const $ = selector => root.querySelector(selector);
const stage = $('.stage'), dialog = $('dialog');
const sky = $('[data-sky]'), fx = $('[data-space]'), globe = $('[data-globe]');
const ctx = fx.getContext('2d'), planet = globe.getContext('2d',{alpha:false});
const TAU = 2*Math.PI, sin = Math.sin, cos = Math.cos;
const clamp = (v,min,max) => Math.min(max,Math.max(min,v));
const mix = (a,b,t) => a+(b-a)*t;
function random(seed){
  return () => ((seed = Math.imul(1664525,seed)+1013904223|0)>>>0) / 4294967296;
}
// 이 배열에서 위성 이름, 역할, 설명, 강조색을 교체할 수 있습니다.
const TEAM = [
  ['chatgpt','ChatGPT','실행 · 콘텐츠 설계','기획·설교·교육과정·코드·문서·이미지·조사. 사이트 1차와 표·Deep Research까지 맡습니다.','97,239,218'],
  ['claude','클로드','원고 · 설계 · 검수','긴 한국어 원고·문체 통일·논리 검토·hwpx 보조. 글과 설계의 기준입니다.','255,147,99'],
  ['manus','마누스','병렬 조사 · 실행','멀티스텝 조사와 병렬 Wide Research. 작은 버전 먼저 맡기고 결과는 피클이 검수합니다.','162,180,234'],
  ['genspark','젠스파크','디자인 마감 · 슬라이드','딥리서치 종합과 슬라이드·표·문서 디자인 마감. 크레딧을 아껴 필요한 때만 씁니다.','132,162,255'],
  ['moduai','모두의 AI','국내 행정 · 조회','증명서·KTX·국민연금·민원 조회와 간단한 HWP 수정. 무료 국내 행정 전용입니다.','96,213,255'],
  ['lovable','러버블','최종 발행 · 앱','로그인·DB가 필요한 앱의 최종 발행 1회. 정적 페이지는 GitHub Pages로 아끼고, 반복 수정은 크레딧을 씁니다.','255,119,168'],
  ['suno','수노','찬양 · 합창 · BGM','가사와 분위기에 맞는 곡·합창·배경음악을 만듭니다. 다운로드는 월 25곡 한도.','255,148,83'],
  ['fish','피쉬 오디오','한국어 낭독 기준','80일 성경낭독 복제본이 모든 낭독의 기준 목소리입니다. 15초 복제, 한국어 네이티브.','76,212,255'],
  ['eleven','일레븐랩스','영어 더빙 · 비교 테이프','감정 표현·영어·다국어 더빙과 비교 테이프용. 한국어 기준은 피쉬 오디오입니다.','189,173,255'],
  ['muse','메타 뮤즈','예비 · 영상 시각화','주간 무료 한도 안에서 쓰는 예비 도구입니다. 영상 시각화 후보로 둡니다.','93,155,255']
];
// 위성 기본 상태: 이번 구축에서 실제로 자체 분석에 응한 5곳은 송수신 중, 나머지 5곳은 대기 중
const STATES = ['active','active','active','active','active','idle','idle','idle','idle','idle'];
// 작은 화면에서도 알아보기 쉽게 그린 위성별 벡터 기호. 각 기호의 viewBox는 0 0 48 48.
const MARKS = [
  '<g fill="none" stroke="#fff" stroke-width="2.95" stroke-linejoin="round" stroke-linecap="round">' +
    [0,60,120,180,240,300].map(a => '<path transform="rotate('+a+' 24 24)" d="M18.65 27.09V13.89l9.1-5.26a9.2 9.2 0 0 1 12.88 11.97"/>').join('') + '</g>',
  '<g fill="#ff9067">' +
    [21,18.4,20,21,18,20,21,19,20,21,18.6,21,20.8,19.2,21,20.6,18.7,21,20.2,19].map((r,i) =>
      '<path transform="rotate('+(i*18+(i%3-1)*2)+' 24 24)" d="M22.95 25 22.53 '+(25-r)+'l2.94-0.8L25.05 25Z"/>').join('') + '</g>',
  '<g stroke="#fff" stroke-width="3.2" fill="none" stroke-linecap="round" stroke-linejoin="round" transform="rotate(-12 24 24)"><path d="M17 34c-1-3-8-10-9-13-1-3.9 3-5 5.3-2.5L17 23V7a3.2 3.2 0 0 1 6.4 0v11-4a3.15 3.15 0 0 1 6.3 0v5-3a3.1 3.1 0 0 1 6.2 0v5-2a3 3 0 0 1 6 0v6c0 4-2 6.5-3 9Zm0 0h22v7H17Z"/><path d="M33 38h1" stroke-width="2.2"/></g>',
  '<path fill="#f5fbff" fill-rule="evenodd" d="M22 3h4c0 11 8 19 19 19v4c-11 0-19 8-19 19h-4c0-11-8-19-19-19v-4c11 0 19-8 19-19Zm2 12c-2 4-5 7-9 9 4 2 7 5 9 9 2-4 5-7 9-9-4-2-7-5-9-9Z"/>',
  '<path d="M7 35V19a8.5 8.5 0 0 1 17 0v10" stroke="#69f4d6" stroke-width="8.5" stroke-linecap="round" fill="none"/><path d="M24 29V19a8.5 8.5 0 0 1 17 0v16" stroke="#67b8ff" stroke-width="8.5" stroke-linecap="round" fill="none"/><circle cx="24" cy="29" r="4.25" fill="#a8fff6"/>',
  '<defs><linearGradient id="trv-heart" x1=".24" y1=".1" x2=".67" y2=".97"><stop stop-color="#ff902e"/><stop offset=".33" stop-color="#ff5256"/><stop offset=".58" stop-color="#fb56bb"/><stop offset=".82" stop-color="#a074ff"/><stop offset="1" stop-color="#568fff"/></linearGradient></defs><path fill="url(#trv-heart)" d="M5 43V15a10.7 10.7 0 0 1 21.4 0v2.5c8.8-7.3 22 2.2 16 12.6C37 39 27 43 14 43Z"/>',
  '<defs><linearGradient id="trv-suno" x1="4" y1="9" x2="44" y2="36" gradientUnits="userSpaceOnUse"><stop stop-color="#ffd952"/><stop offset=".31" stop-color="#ff8740"/><stop offset=".67" stop-color="#ff4495"/><stop offset="1" stop-color="#b868ff"/></linearGradient></defs><path fill="none" stroke="url(#trv-suno)" stroke-width="5.5" stroke-linecap="round" d="M6 20v13M14.9 11v27M24 8v32M33 10v26M42 15v14"/>',
  '<path fill="#54e6ff" fill-rule="evenodd" d="M3 11c5.8.7 9.5 4.3 11.6 8C20 8 36 8 46 24 36 40 20 40 14.6 29 12.5 32.7 8.8 36.3 3 37c3-9 3-17 0-26Zm16 11a1.45 1.45 0 0 0-2.9 0v4a1.45 1.45 0 0 0 2.9 0Zm5.5-4a1.45 1.45 0 0 0-2.9 0v12a1.45 1.45 0 0 0 2.9 0Zm5.5 2a1.45 1.45 0 0 0-2.9 0v8a1.45 1.45 0 0 0 2.9 0Zm9 2a2.4 2.4 0 1 0-4.8 0 2.4 2.4 0 0 0 4.8 0Z"/>',
  '<path fill="#fff" d="M12 6h8.5v36H12zm15.5 0H36v36h-8.5z"/>',
  '<defs><linearGradient id="trv-meta" x1="0" y1=".8" x2="1" y2=".4"><stop stop-color="#366dff"/><stop offset=".52" stop-color="#42beff"/><stop offset="1" stop-color="#3988ff"/></linearGradient></defs><path stroke="url(#trv-meta)" stroke-width="5.4" fill="none" d="M24 23C20 16 17 12 13.5 12 8 12 4 22 4 29c0 8.5 7.8 9 12 5 3-3.5 5-8 8-12 3-5 6-10 10.5-10C40 12 44 21 44 29c0 5-2.5 7.5-6 7.5C32 36.5 29 30 24 23Z"/>'
];

const icon = (i,prefix) => '<svg class="icon" aria-hidden="true" viewBox="0 0 48 48">'+MARKS[i].replaceAll('trv-',prefix+'-')+'</svg>';
const states = {active:'송수신 중',idle:'대기 중',offline:'연결 끊김'};
const nodes = TEAM.map(([id,name,role,job,rgb],i)=>{
  const el = document.createElement('button');
  el.type='button';el.className='sat';
  el.style.setProperty('--rgb',rgb);
  el.setAttribute('aria-label',name+' 역할과 통신 상태');
  el.setAttribute('aria-haspopup','dialog');
  el.innerHTML='<span class="disc"><span class="sphere">'+icon(i,'sat')+'<i class="dot"></i></span></span><span class="name">'+name+'</span>';
  $('.nodes').append(el);
  const li=document.createElement('li');
  li.innerHTML='<button type="button" class="row">'+icon(i,'list')+'<b>'+name+'</b><span class="cap"></span><i class="dot"></i></button>';
  $('.team').append(li);
  li.querySelector('.cap').textContent=role;
  li.querySelector('button').addEventListener('click',()=>showDetail(i));
  el.addEventListener('click',e=>{if(e.detail===0 || !skipClick) showDetail(i)});
  return {i,id,name,role,job,rgb,el,li,disc:el.querySelector('.disc'),label:el.querySelector('.name'),track:[1,2,0,2,0,1,2,0,2,0][i],
    state:STATES[i],tx:0,rx:0,phase:[.23,.693,.81,.315,.156,.736,.332,.167,.81,.687][i],period:3.4+(i*17%9)*.29,
    x:0,y:0,z:0,s:1,packets:[]};
});

let W=0,H=0,CX=0,CY=0,A=0,B=0,R=0,D=0,ratio=1,compact=false,portrait=0,tight=false;
let angle=0,pitch=0,longitude=0,clock=0,velocity=0,returning=null,selection=-1,drag=null,skipClick=false;
let twinkles=[],planes=[],mapReady=false,dirty=true,onscreen=true;
const reduce=matchMedia('(prefers-reduced-motion: reduce)');
let paused=reduce.matches,demo=true,active=true;
const rand=random(91333);
const table=Float32Array.from({length:65536},()=>rand());
function noise(x,y){
  const X=Math.floor(x),Y=Math.floor(y),i=X&255,j=Y&255,k=(i+1)&255,h=(j+1)&255;
  x-=X;y-=Y;x=x*x*(3-2*x);y=y*y*(3-2*y);
  return mix(mix(table[(j<<8)+i],table[(j<<8)+k],x),mix(table[(h<<8)+i],table[(h<<8)+k],x),y);
}
function fbm(x,y,n){
  let s=0,w=.52;
  for(let k=0;k<n;k++){
    s+=w*noise(x,y);
    const u=x*1.71-y*1.13+16.2;
    y=x*1.13+y*1.71+31.4;x=u;w*=.5;
  }
  return s;
}
function canvas(w,h=w){
  const c=document.createElement('canvas');c.width=w;c.height=h;return c;
}
function glow(c,x,y,r,stops){
  const g=c.createRadialGradient(x,y,0,x,y,r);
  for(let i=0;i<stops.length;i+=2)g.addColorStop(stops[i],stops[i+1]);
  c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2);
}
function sprite(rgb){
  const c=canvas(96),g=c.getContext('2d');
  glow(g,48,48,48,[0,'#fff',.042,'#fff',.1,'rgba('+rgb+',.95)',.24,'rgba('+rgb+',.43)',.5,'rgba('+rgb+',.13)',1,'rgba('+rgb+',0)']);
  return c;
}
const star=sprite('137,190,255'),blue=sprite('54,177,255'),violet=sprite('168,97,255'),warm=sprite('255,191,122');
function shine(c,img,x,y,r,a=1){
  c.globalAlpha=a;c.drawImage(img,x-r,y-r,r*2,r*2);c.globalAlpha=1;
}
function streak(c,x,y,w,h,col){
  c.save();c.translate(x,y);c.scale(w,h);glow(c,0,0,1,[0,'#ffffff',.12,col,.6,col+'36',1,col+'00']);c.restore();
}
// 성운과 별은 크기 변경 때만 그립니다. 노이즈로 얇은 가스층과 어두운 먼지 띠를 만듭니다.
function paintSky(){
  const pr=Math.min(devicePixelRatio||1,2,2400/W);
  sky.width=W*pr;sky.height=H*pr;
  const c=sky.getContext('2d',{alpha:false});
  c.setTransform(pr,0,0,pr,0,0);
  const w=Math.round(Math.min(940,W*.67)),h=Math.round(Math.min(680,H*.67));
  const dust=canvas(w,h),dc=dust.getContext('2d'),data=dc.createImageData(w,h),p=data.data;
  const rnd=random(784142);
  for(let j=0,f=0;j<h;j++)for(let i=0;i<w;i++){
    const x=i/w-.5,y=j/h-.5,u=x*W/Math.max(H,W*.65),v=y;
    const k=fbm(u*3.1+5.3,v*3.7+9,4)-.47;
    const m=v+u*.47+k*.39-.055+.04*sin(12*u);
    const band=Math.exp(-Math.abs(m)*9.3);
    const n=fbm(5*u+10+k,6*v+40+k*1.5,7);
    const veils=Math.max(0,n-.22)*Math.max(0,.91-Math.abs(k)*2.15);
    const cloud=band*(.095+veils*veils*10.4)*(.7+.65*noise(15*u,19*v));
    const vgn=clamp(1.29-1.42*(x*x+y*y)-.32*Math.abs(y),.36,1);
    const l=clamp(.46+1.7*u+.55*k-.6*v,0,1);
    const q=Math.exp(-(x*x*10+y*y*11));
    const grain=rnd()*(2.3+cloud*3.5);
    p[f++]=2+(3+4*q+cloud*(20+l*44))*vgn+grain;
    p[f++]=4+(7+13*q+cloud*(42-l*14))*vgn+grain;
    p[f++]=12+(14+32*q+cloud*(93+l*17))*vgn+grain;
    p[f++]=255;
  }
  dc.putImageData(data,0,0);c.drawImage(dust,0,0,W,H);
  c.globalCompositeOperation='lighter';twinkles=[];
  const count=W*H/254;
  for(let i=0;i<count*2;i++){
    const x=rnd()*W, a=rnd();
    const y=i<count?rnd()*H:CY-(x-CX)*.41+(rnd()+rnd()+rnd()-1.5)*H*.31;
    if(y<0||y>H)continue;
    if(a>.981&&(y<90||y>H-95))continue;
    const mag=Math.pow(a,14),sz=(.23+.58*mag)*Math.min(1.18,1/pr+.21);
    const t=rnd(),img=t>.94?warm:t>.7?violet:star;
    c.globalAlpha=(.15+.50*rnd()+mag*.29)*(i<count?1:.5);
    c.fillStyle=t<.56?'#a2c6f8':t>.94?'#ffdfa6':'#e4e4ff';
    c.beginPath();c.arc(x,y,sz,0,TAU);c.fill();
    if(i<count&&a>.989)shine(c,img,x,y,2.5+8*mag,.38+rnd()*.4);
    if(i<count&&a>.997){
      const r=6+mag*8;
      if(a>.999){c.globalAlpha=.65;streak(c,x,y,r,.65,'#93beff');streak(c,x,y,.6,r*.84,'#93beff')}
      twinkles.push({x,y,r,img,k:rnd()*TAU});
    }
  }
  c.globalAlpha=1;
  // 지구 대기권 뒤로 비치는 빛
  glow(c,CX,CY,R*2.2,[0,'#1847ad78',.38,'#165acc73',.46,'#217eff70',.51,'#006fff47',.62,'#004df424',1,'#005aff00']);
  glow(c,CX-R*.55,CY-R*.71,R*1.23,[0,'#2693f7b0',.22,'#118bf793',.55,'#1272eb39',1,'#0857ff00']);
  c.globalCompositeOperation='source-over';
}
// 지리 자료는 Natural Earth v4.1.0 (public domain, QGIS 일반화)에서 만든 1비트 해륙 마스크입니다.
// 위성사진이나 지도 서버를 쓰지 않습니다. 구름, 바다, 야간 조명은 절차적으로 만듭니다.
const mask=new Image();
const mapW=2048,mapH=1024;
let tex,uv,lighting,lut,pixels,out32,lastShift=-1,lastPitch=99;
const cities=[[-74,41],[-87,42],[-122,38],[-118,34],[-97,31],[-82,31],[-78,37],[-99,19],[-46,-23],[-43,-22],[-58,-34],[-70,-33],[-1,52],[10,49],[2,48],[13,45],[4,52],[25,55],[37,56],[30,30],[32,1],[4,6],[29,-26],[39,23],[50,28],[55,25],[72,31],[77,29],[74,20],[79,14],[88,23],[90,24],[98,17],[105,22],[100,14],[106,11],[103,2],[110,-7],[119,15],[120,24],[114,23],[121,31],[118,33],[117,37],[116,40],[111,35],[104,30],[108,32],[126,37],[128,36],[139,36],[135,35],[131,34],[142,43],[130,45],[151,-34],[145,-38],[174,-37]];
function buildEarth(){
  const im=canvas(mapW,mapH),gc=im.getContext('2d',{willReadFrequently:true});
  gc.drawImage(mask,0,0,mapW,mapH);
  const coast=gc.getImageData(0,0,mapW,mapH).data;
  gc.fillStyle='#000';gc.fillRect(0,0,mapW,mapH);gc.globalCompositeOperation='lighter';
  for(const [lon,lat] of cities)glow(gc,(lon+180)*mapW/360,(90-lat)*mapH/180,56,[0,'#eee',.24,'#969696',1,'#000']);
  const density=gc.getImageData(0,0,mapW,mapH).data;
  const rnd=random(842);
  const clouds=canvas(1024,512),cc=clouds.getContext('2d'),v=cc.createImageData(1024,512);
  for(let y=0,f=0;y<512;y++)for(let x=0;x<1024;x++){
    const u=x/52,b=y/39;
    const warp=noise(u*1.1,b)*2;
    const a=fbm(u+.78*warp,b+warp,6);
    v.data[f++]=clamp((a-.395)*415,0,218);
    v.data[f++]=noise(u*4,b*5)*180+noise(u*10,b*10)*70;
    v.data[f++]=0;v.data[f++]=255;
  }
  cc.putImageData(v,0,0);gc.globalCompositeOperation='source-over';gc.drawImage(clouds,0,0,mapW,mapH);
  const surface=gc.getImageData(0,0,mapW,mapH).data;
  tex=new Uint8Array(mapW*mapH);
  for(let i=0,j=0;i<tex.length;i++,j+=4){
    const terrain=surface[j+1],mist=surface[j],land=coast[j];
    const edge=coast[j+4]!==land||coast[j-4]!==land||coast[j+8192]!==land||coast[j-8192]!==land;
    const grain=rnd(),city=density[j]/255;
    const base=(land?45+terrain*.19+grain*25:10+terrain*.07+grain*6);
    const cloud=mist*(.34+.32*grain);
    let tone=Math.min(189,base+cloud+(edge?26:0));
    if(land && city>.03){
      const light=Math.pow(grain,3.4)*city*(.91+terrain/153)*(edge?2.7:1);
      tone+=city*16;
      if(light>.42)tone=192+Math.min(63,(light-.36)*66);
    }
    tex[i]=Math.min(255,tone);
  }
  // 명암과 표면 색의 조합을 미리 계산해 회전 시 조회합니다.
  lut=new Uint32Array(1024*256);
  const rgb=new Uint8ClampedArray(lut.buffer);
  for(let l=0;l<1024;l++)for(let t=0;t<256;t++){
    const i=(l*256+t)*4,s=(l&31)/31,e=(l>>5)/31;
    const v=t>=192?81:t,a=s*(v*1.02+15);
    const light=t>=192?(t-191)/64:0;
    rgb[i]=2+.075*v+a*.52+e*54+light*246;
    rgb[i+1]=9+.26*v+a*.98+e*152+light*201;
    rgb[i+2]=26+.49*v+a*1.24+s*68+e*282+light*148;
    rgb[i+3]=255;
  }
  mapReady=true;dirty=true;requestTick();
}
function projectEarth(){
  const size=globe.width,n=size*size,r=size/2;
  if(!uv||uv.length!==n){
    pixels=planet.createImageData(size,size);out32=new Uint32Array(pixels.data.buffer);
    uv=new Uint32Array(n);lighting=new Uint32Array(n);
  }
  const lat=.18+pitch*.4,b=sin(lat),a=cos(lat);
  for(let y=0,k=0;y<size;y++)for(let x=0;x<size;x++,k++){
    const X=(x-r+.5)/r,Y=(r-y-.5)/r,d=X*X+Y*Y;
    if(d>1){uv[k]=0;lighting[k]=0;continue}
    const Z=Math.sqrt(1-d),h=Y*a+Z*b;
    const v=clamp(Math.floor((.5-Math.asin(clamp(h,-1,1))/Math.PI)*mapH),0,mapH-1);
    const u=(Math.atan2(X,Z*a-Y*b)/TAU+.5)*mapW;
    uv[k]=(v<<11)|(u&2047);
    const light=clamp(.27-.55*X+.60*Y-.18*Z,0,1);
    const rim=Math.pow(1-Z,3.04)*(.81+light*.69);
    lighting[k]=(Math.round(light*31)+32*Math.round(Math.min(1,rim)*31))<<8;
  }
  lastPitch=pitch;lastShift=-1;
}
function paintEarth(){
  if(!mapReady)return;
  if(Math.abs(lastPitch-pitch)>.009||!uv||uv.length!==globe.width**2)projectEarth();
  const move=(Math.round((.296+longitude/TAU)*mapW)+mapW)&2047;
  if(lastShift===move)return;
  lastShift=move;
  for(let i=0,l=out32.length;i<l;i++){
    const index=uv[i];
    out32[i]=lut[lighting[i]+tex[(index&~2047)|((index+move)&2047)]];
  }
  planet.putImageData(pixels,0,0);
  network(move);
}
// 3차원 구면 위에 도시 사이 통신을 그립니다. 뒷면으로 넘어간 선과 점은 숨깁니다.
const links=[[1,0],[2,0],[4,0],[4,3],[7,9],[7,14],[9,13],[14,20],[16,11],[18,12],[21,11],[22,15],[23,25],[24,27],[27,29],[26,31],[29,34],[30,38],[31,38],[34,40],[35,43],[36,32],[37,43],[40,43],[42,47],[43,48],[45,50],[47,50],[47,55],[40,55],[54,56],[10,11],[9,10],[55,56],[50,52],[26,33],[19,23]];
function network(move){
  const r=globe.width/2,lat=.18+pitch*.4;
  const a=sin(lat),b=cos(lat);
  const coords=cities.map(([lon,y])=>{
    const t=lon*TAU/360-move*TAU/mapW,l=y*TAU/360,m=cos(t)*cos(l);
    return [sin(t)*cos(l),m*a-sin(l)*b,m*b+sin(l)*a];
  });
  planet.save();planet.translate(r,r);
  planet.globalCompositeOperation='lighter';
  planet.lineWidth=r*.0032;
  for(const pair of links){
    const p=coords[pair[0]],q=coords[pair[1]];
    if(!p||!q||p[2]<.06||q[2]<.06)continue;
    const d=Math.hypot(p[0]-q[0],p[1]-q[1],p[2]-q[2]);
    if(d>1.27||d<.12)continue;
    const x=(p[0]+q[0])/2,y=(p[1]+q[1])/2,z=(p[2]+q[2])/2;
    const k=(1+.18*d)/Math.hypot(x,y,z);
    planet.beginPath();planet.moveTo(p[0]*r,p[1]*r);planet.quadraticCurveTo(x*k*r,y*k*r,q[0]*r,q[1]*r);
    planet.strokeStyle='rgba(82,191,255,'+Math.min(.56,Math.min(p[2],q[2])*.8)+')';
    planet.stroke();
  }
  for(let i=0;i<coords.length;i++){
    const [x,y,z]=coords[i];
    if(z<.08)continue;
    const bright=(i%3===0||i===47);
    const radius=r*(bright?.064:.032);
    shine(planet,bright?blue:star,x*r,y*r,radius,Math.min(z*3,.9));
    planet.fillStyle=bright?'#afeeff':'#97caffde';
    planet.beginPath();planet.arc(x*r,y*r,r*(bright?.0075:.0041),0,TAU);planet.fill();
  }
  planet.restore();
}
// 궤도면을 화면에 투영합니다. z가 큰 위성은 가까이 보이게 합니다.
// 작은 세로 화면에서는 궤도를 세워 열 개의 터치 영역과 지구 사이에 공간을 둡니다.
function layout(){
  const rect=stage.getBoundingClientRect();
  if(rect.width<1||rect.height<1||(rect.width===W&&rect.height===H))return;
  W=rect.width;H=rect.height;compact=W<=660;tight=H<=560&&W>H;
  portrait=clamp((1.5-W/H)/.82,0,1);
  CX=W*.5;CY=H*(compact&&!tight?.47:.492);
  A=Math.min(W*.407,H*.84);
  B=Math.min(H*.319,W*.655);
  if(compact&&!tight){
    A=Math.min((W-86)*.5,W*.396);B=Math.min((H-259)*.477,W*.667);
    if(H<740)B=Math.min((H-210)*.465,W*.65);
  }else if(tight){
    A=Math.min(W*.396,H*.84);B=H*.334;
  }
  R=Math.min(A*mix(.28,.516,portrait),B*mix(.527,.48,portrait));
  if(tight||W<760&&W>H)R=Math.min(R,B*.45);
  D=Math.max(compact?(W<355?35:46):44,Math.min(A*.205,B*.219,92));
  if(tight)D=Math.max(32,Math.min(B*.24,49));
  const label=tight?11:clamp(D*.25,compact?(W<355?10.5:12.5):14,19);
  ratio=Math.max(.65,Math.min(devicePixelRatio||1,compact?2:1.6,2140/W,1500/H));
  fx.width=Math.round(W*ratio);fx.height=Math.round(H*ratio);
  ctx.setTransform(fx.width/W,0,0,fx.height/H,0,0);
  globe.width=globe.height=Math.round(clamp(2*R*Math.max(1.24,ratio),150,570));
  lastShift=-1;lastPitch=99;
  for(const e of [$('.world'),$('.identity')]){e.style.left=CX+'px';e.style.top=CY+'px'}
  const vars={earth:R*2,title:R*.292,dia:D,label,gap:clamp(D*.175,7,15)};
  for(const key in vars)root.style.setProperty('--'+key,vars[key]+'px');
  paintSky();
  field=canvas(sky.width,sky.height);
  field.getContext('2d').drawImage(sky,0,0);
  updatePlanes();dirty=true;requestTick();
}
let field;
function updatePlanes(){
  const p=portrait,tilt=1+pitch*.049;
  planes=[
    [1,.965,-.143],[.826,.86,.246],[.682,.851,.13],[.753,.76,-.46]
  ].map(([a,b,s],i)=>({
    a:A*mix(a,[1,.93,.87,.91][i],p),
    b:B*mix(b,[.986,.90,.846,.81][i],p)*tilt,
    shear:B*(mix(s,[-.115,.145,.08,-.245][i],p)+pitch*.088),
    offset:A*p*[.095,-.10,-.06,.32][i]
  }));
  // 궤도와 미세한 입자를 정적 레이어에 보관합니다.
  if(field){
    const c=sky.getContext('2d');
    c.save();c.resetTransform();c.drawImage(field,0,0);c.restore();
    planes.forEach((p,i)=>orbit(c,p,i));
    const r=random(4820);
    for(let j=0;j<(compact?1000:2400);j++){
      const p=planes[j%3],theta=r()*TAU;
      const [x,y]=point(p,theta);
      const q=(r()+r()+r()-1.5)*.072;
      const rad=r()*.9+.35;
      c.fillStyle=(j%3===0?'#c4bdff':'#93d0ff');
      c.globalAlpha=(.18+.5*r())*(.48+.48*cos(4*theta+j%3))+.035;
      c.fillRect(x+(x-CX)*q,y+(y-CY)*q,rad,rad);
    }
    c.globalAlpha=1;
  }
}
function point(p,theta){
  const c=cos(theta),s=sin(theta);
  return [CX+p.a*c+p.offset*s,CY+p.b*s+p.shear*c];
}
function positions(){
  for(const n of nodes){
    const a=angle+(mix(208,202,portrait)+36*n.i)*TAU/360;
    const p=planes[n.track];if(!p)continue;
    const c=cos(a),s=sin(a);
    // 각 타원과 같은 방향의 반직선이 만나는 지점을 이용해 인접한 위성의 간격을 지킵니다.
    const u=A*c,v=B*s;
    const d=(p.a*p.b-p.shear*p.offset)/Math.hypot(u*p.b-v*p.offset,v*p.a-u*p.shear);
    const w=tight?1:mix(.9,.975,portrait);
    n.x=CX+mix(p.a*c+p.offset*s,d*u,w);n.y=CY+mix(p.b*s+p.shear*c,d*v,w);
    n.z=s*(1-portrait)+c*portrait;
    n.s=1+n.z*mix(.098,.042,portrait);
    const px=n.x-D/2,py=n.y-D/2;
    n.el.style.transform='translate3d('+px.toFixed(2)+'px,'+py.toFixed(2)+'px,0)';
    n.disc.style.transform='scale('+n.s.toFixed(3)+')';
    const dy=(n.s-1)*D*.5;
    const snap=devicePixelRatio||1;
    const deltaX=Math.round(px*snap)/snap-px, deltaY=Math.round((py+dy)*snap)/snap-py;
    n.label.style.transform='translate3d(calc(-50% + '+deltaX.toFixed(2)+'px),'+deltaY.toFixed(2)+'px,0)';
  }
}
function orbit(ctx,p,i){
  ctx.save();
  const path=new Path2D();
  path.ellipse(0,0,1,1,0,0,TAU);
  const projected=new Path2D();
  projected.addPath(path,{a:p.a,b:p.shear,c:p.offset,d:p.b,e:CX,f:CY});
  const g=ctx.createLinearGradient(CX-A,CY-B,CX+A,CY+B);
  const o=i===3?.38:1;
  g.addColorStop(0,'#6aa8ffbe');g.addColorStop(.24,'#9db8ff66');
  g.addColorStop(.52,'#a3c8ffb4');g.addColorStop(.8,'#c0b8ff88');g.addColorStop(1,'#7e8effd4');
  ctx.globalAlpha=o;ctx.lineWidth=1.15;ctx.strokeStyle=g;ctx.stroke(projected);
  ctx.lineWidth=3.8;ctx.globalAlpha=.16*o;ctx.stroke(projected);
  ctx.translate(CX,CY);ctx.scale(1.026,1.026);ctx.translate(-CX,-CY);
  ctx.setLineDash([1.5,6]);ctx.lineWidth=.8;ctx.globalAlpha=.6*o;ctx.stroke(projected);
  ctx.restore();
}
function trail(p,i){
  for(let k=0;k<4;k++){
    const t=i*1.09+k*1.595+clock*(.034+.012*i);
    const [x,y]=point(p,t);
    const r=clamp(D*.16,6,14);
    shine(ctx,(k+i)%3?star:violet,x,y,r*(k===0?1.56:.72),k===0?1:.8);
    ctx.fillStyle='#c0e6ff';ctx.beginPath();ctx.arc(x,y,k===0?1.7:1,0,TAU);ctx.fill();
  }
}
// 위성과 지구 사이의 이차 베지어 곡선을 따라 두 방향으로 펄스가 이동합니다.
function beam(n){
  const dx=n.x-CX,dy=n.y-CY,d=Math.hypot(dx,dy);
  const ux=dx/d,uy=dy/d;
  const r=R*.94,stop=d-D*n.s*.5;
  const x0=CX+ux*r,y0=CY+uy*r,x1=CX+ux*stop,y1=CY+uy*stop;
  const bend=(stop-r)*(.06+.035*n.z)*(n.i%2===0?-1:1);
  const mx=(x0+x1)/2-uy*bend,my=(y0+y1)/2+ux*bend;
  const active=selection===n.i||n.el===hovered;
  const tx=n.phase<.5;
  const isOn=n.state==='active';
  ctx.strokeStyle=!isOn?'#7095ba4d':active?'#c4e8ffd4':tx?'#66c6ff80':'#ac92ff8c';
  ctx.lineWidth=active?1.7:1.1;
  ctx.beginPath();ctx.moveTo(x0,y0);ctx.quadraticCurveTo(mx,my,x1,y1);ctx.stroke();
  if(!isOn)return;
  ctx.lineWidth=4.2;ctx.globalAlpha=.11;ctx.stroke();ctx.globalAlpha=1;
  function packet(f,isTx){
    const t=isTx?f:1-f;
    const x=x0+(x1-x0)*t-uy*bend*2*t*(1-t),y=y0+(y1-y0)*t+ux*bend*2*t*(1-t);
    const head=isTx?blue:violet;
    const b=isTx?'#42ceff':'#b580ff',fade=clamp(10*Math.min(f,1-f),0,1);
    const l=(isTx?1:-1)*Math.min(.34,96/Math.max(stop-r,2),f);
    const u=t-l,sx=x0+(x1-x0)*u-uy*bend*2*u*(1-u),sy=y0+(y1-y0)*u+ux*bend*2*u*(1-u);
    const g=ctx.createLinearGradient(sx,sy,x,y);
    g.addColorStop(0,b+'00');g.addColorStop(.72,b);g.addColorStop(1,'#f9fcff');
    ctx.globalAlpha=fade;
    ctx.beginPath();ctx.moveTo(sx,sy);ctx.quadraticCurveTo(sx+l*(mx-x0+u*(x1-2*mx+x0)),sy+l*(my-y0+u*(y1-2*my+y0)),x,y);
    ctx.strokeStyle=g;ctx.lineWidth=compact?1.55:2.35;ctx.stroke();
    ctx.globalAlpha=fade*.24;ctx.lineWidth=compact?4.1:6;ctx.stroke();
    const sz=clamp(D*.38,13,31)*(active?1.32:1);
    shine(ctx,head,x,y,sz,fade);
    shine(ctx,head,x,y,sz*.68,fade);
    ctx.globalAlpha=fade;ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(x,y,compact?1.35:2,0,TAU);ctx.fill();
    ctx.globalAlpha=1;
  }
  if(demo)packet((n.phase*2)%1,tx);
  else for(const p of n.packets)packet(p.t,p.tx);
}
function render(){
  if(!W||!H)return;
  positions();
  ctx.clearRect(0,0,W,H);
  for(const s of twinkles)shine(ctx,s.img,s.x,s.y,s.r,.32+.3*cos(clock*1.65+s.k));
  planes.forEach(trail);
  nodes.forEach(beam);
  const x=CX-R*.565,y=CY-R*.83;
  ctx.globalCompositeOperation='lighter';
  shine(ctx,star,x,y,R*.54,.95);
  streak(ctx,x,y,R*1.09,R*.016,'#a3dcff');
  streak(ctx,x,y,R*.39,R*.026,'#c6edff');
  shine(ctx,star,x,y,R*.15);
  ctx.globalCompositeOperation='source-over';
  paintEarth();
}
let hovered=null,focusInside=false;
// 화면(탭) 표시 제어 — 홈 화면이 아니면 캔버스를 숨기고 rAF 루프를 완전히 멈춥니다.
function setActive(value){
  value=!!value;
  if(value===active)return;
  active=value;
  if(!active){
    if(raf)cancelAnimationFrame(raf);
    raf=0;prev=0;velocity=0;returning=null;
  }else{
    prev=0;dirty=true;requestTick();
  }
}
function setPause(value){
  paused=value;
  const label=paused?'재생':'일시 정지';
  $('.pause').setAttribute('aria-label',label);$('.pause').title=label;
  $('[data-pause]').setAttribute('d',paused?'M6 3 21 12 6 21Z':'M5.5 4h4.3v16H5.5zm8.7 0h4.3v16h-4.3z');
  velocity=0;dirty=true;requestTick();
}
$('.pause').addEventListener('click',()=>setPause(!paused));
reduce.addEventListener('change',()=>setPause(reduce.matches));
function reset(){
  velocity=0;
  if(paused||reduce.matches){
    angle=longitude=pitch=0;returning=null;updatePlanes();
  }else returning={start:performance.now(),a:Math.atan2(sin(angle),cos(angle)),p:pitch,l:Math.atan2(sin(longitude),cos(longitude))};
  dirty=true;requestTick();$('.sr').textContent='처음 시점으로 돌아왔습니다.';
}
$('.reset').addEventListener('click',reset);
if(!document.fullscreenEnabled||!root.requestFullscreen){
  $('.full').hidden=true;$('.sep').hidden=true;
}
$('.full').addEventListener('click',async()=>{
  try{if(document.fullscreenElement===root)await document.exitFullscreen();else await root.requestFullscreen()}
  catch{$('.full').hidden=true;$('.sep').hidden=true;}
});
document.addEventListener('fullscreenchange',()=>{
  const full=document.fullscreenElement===root;
  const label=full?'전체 화면 종료':'전체 화면';
  $('.full').title=label;$('.full').setAttribute('aria-label',label);
  $('[data-full]').setAttribute('d',full?'M3 9h6V3m6 0v6h6m0 6h-6v6m-6 0v-6H3':'M3 9V4a1 1 0 0 1 1-1h5m6 0h5a1 1 0 0 1 1 1v5m0 6v5a1 1 0 0 1-1 1h-5M9 21H4a1 1 0 0 1-1-1v-5');
});
function updateStats(){
  if(selection<0)return;
  const n=nodes[selection];
  $('.stats').dataset.state=n.state;
  $('.stats strong span').textContent=states[n.state];
  $('[data-tx]').textContent=n.tx.toLocaleString('ko-KR');
  $('[data-rx]').textContent=n.rx.toLocaleString('ko-KR');
  $('[data-origin]').textContent=demo?'시뮬레이션 · 누적 건수':'외부 입력 · 누적 건수';
}
function detailContent(){
  const n=nodes[selection];
  $('.detailtitle h2').textContent=n.name;
  $('.detailtitle p').textContent=n.role;
  $('.job').textContent=n.job;
  $('.detailtitle .sphere').style.setProperty('--rgb',n.rgb);
  $('.detailtitle .sphere').innerHTML=icon(n.i,'detail');
  updateStats();
}
function panel(i){
  const all=i<0;
  selection=i;velocity=0;returning=null;hovered=null;
  for(const n of nodes)n.el.setAttribute('aria-expanded',String(n.i===i));
  $('.team').hidden=!all;$('.detail').hidden=all;
  $('#team-heading').textContent=all?'팀 목록':'위성 정보';
  if(!all)detailContent();
  dialog.classList.toggle('left',!all&&nodes[i].x>CX);
  if(!dialog.open)dialog.showModal();
  dialog.scrollTop=0;$('.close').focus({preventScroll:true});dirty=true;requestTick();
}
function showDetail(i){panel(i)}
$('.openlist').addEventListener('click',()=>panel(-1));
$('.back').addEventListener('click',()=>{const i=selection;panel(-1);nodes[i].li.firstChild.focus()});
$('.close').addEventListener('click',()=>dialog.close());
dialog.addEventListener('click',e=>{
  if(e.target!==dialog)return;
  const b=dialog.getBoundingClientRect();
  if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)dialog.close();
});
dialog.addEventListener('close',()=>{
  selection=-1;hovered=null;for(const n of nodes)n.el.setAttribute('aria-expanded','false');
  dirty=true;requestTick();
});
stage.addEventListener('pointerdown',e=>{
  if(drag||e.button!==0||!e.isPrimary)return;
  skipClick=false;velocity=0;returning=null;
  const target=e.target.closest('button')||stage;
  drag={x:e.clientX,y:e.clientY,a:angle,p:pitch,l:longitude,t:e.timeStamp,last:e.clientX,id:e.pointerId,target};
  target.setPointerCapture(e.pointerId);
});
stage.addEventListener('pointermove',e=>{
  if(!drag||drag.id!==e.pointerId)return;
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
  if(!skipClick&&Math.hypot(dx,dy)<5)return;
  skipClick=true;stage.classList.add('is-dragging');
  const speed=3.56/Math.min(W,980);
  angle=drag.a+dx*speed;longitude=drag.l+dx*speed;
  const nextPitch=clamp(drag.p+dy*2.3/H,-1,1);
  if(Math.abs(nextPitch-pitch)>.007){pitch=nextPitch;updatePlanes()}
  const dt=e.timeStamp-drag.t;
  if(dt>0)velocity=clamp((e.clientX-drag.last)*speed*1000/dt,-2.1,2.1);
  drag.last=e.clientX;drag.t=e.timeStamp;
  dirty=true;requestTick();
});
function release(e){
  if(!drag||drag.id!==e.pointerId)return;
  if(e.timeStamp-drag.t>85||paused||reduce.matches||e.type!=='pointerup')velocity=0;
  if(skipClick)drag.target.blur();
  drag=null;stage.classList.remove('is-dragging');dirty=true;requestTick();
}
for(const event of ['pointerup','pointercancel','lostpointercapture'])stage.addEventListener(event,release);
stage.addEventListener('pointerover',e=>{
  if(e.pointerType==='mouse'&&!drag){hovered=e.target.closest('.sat');dirty=true;requestTick()}
});
stage.addEventListener('pointerout',e=>{
  if(e.pointerType==='mouse'&&hovered&&!hovered.contains(e.relatedTarget)){hovered=null;dirty=true;requestTick()}
});
stage.addEventListener('focusin',e=>{focusInside=e.target.matches(':focus-visible')});
stage.addEventListener('focusout',()=>{focusInside=false});
stage.addEventListener('keydown',e=>{
  const current=nodes.findIndex(n=>n.el===e.target);
  if(current<0)return;
  if(e.key==='ArrowLeft'||e.key==='ArrowRight'||e.key==='ArrowUp'||e.key==='ArrowDown'){
    e.preventDefault();nodes[(current+(['ArrowLeft','ArrowUp'].includes(e.key)?9:1))%10].el.focus();
  }
});
/*
  실제 서비스에 연결할 때는 서버에서 확인한 결과만 전달하세요.
  window.TriviumOrbit.useLive()
  window.TriviumOrbit.update('chatgpt',{role:'강의 설계',job:'목차 작성 중',state:'active'})
  window.TriviumOrbit.pulse('chatgpt','tx')  // 피클 → 위성
  window.TriviumOrbit.pulse('chatgpt','rx')  // 위성 → 피클
  state는 active / idle / offline 중 하나입니다. 인증 키는 클라이언트에 저장하지 않습니다.
*/
function sync(n){
  n.el.dataset.state=n.li.dataset.state=n.state;
  n.li.querySelector('.cap').textContent=n.role;
  n.li.firstChild.setAttribute('aria-label',n.name+', '+n.role+', '+states[n.state]);
  if(selection===n.i)detailContent();dirty=true;requestTick();
}
function mode(isDemo){
  demo=isDemo;
  $('.mode span').textContent=demo?'시뮬레이션':'외부 입력';
  for(const n of nodes){
    n.tx=n.rx=0;n.packets.length=0;n.state=demo?STATES[n.i]:'idle';
    n.role=TEAM[n.i][2];n.job=TEAM[n.i][3];sync(n);
  }
}
window.TriviumOrbit=Object.freeze({
  ids:TEAM.map(t=>t[0]),useLive:()=>mode(false),useDemo:()=>mode(true),
  update(id,data={}){
    const n=nodes.find(n=>n.id===id);
    if(!n||!data)return false;
    if(demo)mode(false);
    if(Object.hasOwn(states,data.state))n.state=data.state;
    for(const key of ['role','job'])if(typeof data[key]==='string')n[key]=data[key];
    for(const key of ['tx','rx'])if(Number.isSafeInteger(data[key])&&data[key]>=0)n[key]=data[key];
    if(n.state!=='active')n.packets.length=0;
    sync(n);return true;
  },
  pulse(id,dir){
    const n=nodes.find(n=>n.id===id);
    if(!n||!['tx','rx'].includes(dir))return false;
    if(demo)mode(false);n[dir]++;n.state='active';
    if(!paused&&onscreen&&!document.hidden){
      if(n.packets.length>=8)n.packets.shift();
      n.packets.push({t:0,tx:dir==='tx'});
    }
    sync(n);return true;
  },
  pause:setPause,reset,setActive,
  get active(){return active}
});
let raf=0,prev=0;
function requestTick(){
  if(!raf&&active&&onscreen&&!document.hidden)raf=requestAnimationFrame(frame);
}
function frame(now){
  raf=0;if(!active||!onscreen||document.hidden)return;
  const dt=prev?clamp((now-prev)/1000,0,.06):0;prev=now;
  if(returning){
    const x=clamp((now-returning.start)/660,0,1),k=1-x*x*(3-2*x);
    angle=returning.a*k;longitude=returning.l*k;
    if(Math.abs(pitch-returning.p*k)>.007||x===1){pitch=returning.p*k;updatePlanes()}
    if(x===1)returning=null;
    dirty=true;
  }else if(!paused&&!drag&&!dialog.open&&!focusInside&&!hovered){
    angle+=dt*(TAU/142+velocity);longitude+=dt*(TAU/103+velocity);
    velocity*=Math.exp(-5.35*dt);
  }
  if(!paused){
    clock+=dt;
    for(const n of nodes){
      if(demo&&n.state==='active'){
        const half=n.phase<.5;
        n.phase+=dt/n.period;
        if(half&&n.phase>=.5){n.tx++;if(n.i===selection)updateStats()}
        if(n.phase>=1){n.phase--;n.rx++;if(n.i===selection)updateStats()}
      }else for(let j=n.packets.length-1;j>=0;j--){
        const p=n.packets[j];p.t+=dt/.95;if(p.t>=1)n.packets.splice(j,1);
      }
    }
  }
  if(W&&H&&(!paused||dirty)){render();dirty=false}
  if(!paused||returning)requestTick();else prev=0;
}
document.addEventListener('visibilitychange',()=>{prev=0;requestTick()});
new IntersectionObserver(entries=>{onscreen=entries[0].isIntersecting;prev=0;requestTick()}).observe(root);
new ResizeObserver(layout).observe(stage);
for(const n of nodes)sync(n);
active=!(document.getElementById('view-home')&&document.getElementById('view-home').classList.contains('hidden'));
setPause(paused);
layout();render();
mask.onload=buildEarth;
mask.src='data:image/png;base64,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';
})();
