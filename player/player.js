/* Pushdeck Player: painel flutuante, arrastavel, com letras sincronizadas e vidro estilo iOS.
   API (para a proxima fase: upload e YouTube):
   PDPlayer.setQueue([{title,artist,cover,src,lyrics}], inicio=0, tocar=false)
   PDPlayer.add(faixa, tocar=false) | play() | pause() | toggle() | next() | prev() | show() | hide() | setEnabled(bool)
   Faixa do YouTube: {yt:'ID do video',title,artist,cover,src:'(qualquer url)'} toca pelo player do YouTube embutido.
   Evento 'pdplayer' (window): detail={track,playing}, a cada troca de faixa ou play/pause.
   lyrics: texto LRC ("[00:12.50] linha") ou texto simples (distribuido pela duracao) ou [{t,text}] */
(function(){
'use strict';
const LH=20,BOX=74,POSK='pd_player_pos',MINK='pd_player_min',FW=320,MW=58,MG=8,RING=166.5;
const IC={prev:'<path d="M6 6h2v12H6zM20 6v12L9.5 12z"/>',next:'<path d="M16 6h2v12h-2zM4 6l10.5 6L4 18z"/>',play:'<path d="M8 5v14l11-7z"/>',pause:'<path d="M6 5h4v14H6zM14 5h4v14h-4z"/>',x:'<path d="M7 7l10 10M17 7L7 17"/>',note:'<path d="M12 3v10.55A4 4 0 1014 17V7h4V3z"/>',search:'<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>'};
const svg=p=>`<svg viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`;
const PREVIEW=['Suas músicas','aparecem aqui','com a letra passando','em fade, assim','· · ·'];
const AU=new Audio();AU.preload='metadata';let A=AU;
/* motor do YouTube: imita a parte do <audio> que o painel usa (currentTime, duration, paused, play, pause, eventos) */
const YA=new EventTarget();let yp=null,yrdy=false,yq=null,ypz=true,yon=false,ymeta=false,yapi=null;YA.msg='';
const yev=n=>{if(yon)YA.dispatchEvent(new Event(n))};
Object.defineProperties(YA,{
 currentTime:{get(){try{return yp&&yrdy?yp.getCurrentTime()||0:0}catch(e){return 0}},set(v){try{yp&&yrdy&&yp.seekTo(v,true)}catch(e){}}},
 duration:{get(){try{const d=yp&&yrdy?yp.getDuration():0;return d>0?d:NaN}catch(e){return NaN}}},
 paused:{get(){return ypz}}});
YA.play=()=>{try{if(yq)yq.go=true;if(yp&&yrdy)yp.playVideo()}catch(e){}return Promise.resolve()};
YA.pause=()=>{try{if(yq)yq.go=false;if(yp&&yrdy)yp.pauseVideo()}catch(e){}};
YA.stop=()=>{yon=false;yq=null;ypz=true;try{if(yp&&yrdy)yp.stopVideo()}catch(e){}};
function yApi(){return yapi||(yapi=new Promise((ok,no)=>{if(window.YT&&YT.Player)return ok();const prev=window.onYouTubeIframeAPIReady;
 window.onYouTubeIframeAPIReady=()=>{try{prev&&prev()}catch(e){}ok()};
 const s=document.createElement('script');s.src='https://www.youtube.com/iframe_api';s.onerror=()=>{yapi=null;no(new Error('YouTube indisponível (sem internet?)'))};document.head.append(s)}))}
function yGo(id,go){if(go)yp.loadVideoById(id);else yp.cueVideoById(id)}
YA.load=(id,go)=>{yon=true;ymeta=false;ypz=!go;yq={id,go:!!go};
 yApi().then(()=>{if(!yq||yq.id!==id)return;
  if(yp){if(yrdy)yGo(id,yq.go);return}
  const box=document.createElement('div');box.style.cssText='position:fixed;left:-9999px;top:0;width:200px;height:200px;pointer-events:none';const inner=document.createElement('div');box.append(inner);document.body.append(box);
  const pv={playsinline:1,controls:0,disablekb:1,fs:0,rel:0,autoplay:go?1:0};if(/^https?:$/.test(location.protocol))pv.origin=location.origin;
  yp=new YT.Player(inner,{width:200,height:200,videoId:id,playerVars:pv,events:{
   onReady:()=>{yrdy=true;if(yq&&yq.id!==id)yGo(yq.id,yq.go)},
   onStateChange:e=>{if(!yon)return;const st=e.data;
    if(st===1){ypz=false;if(!ymeta){ymeta=true;yev('loadedmetadata')}yev('play')}
    else if(st===2){ypz=true;yev('pause')}
    else if(st===0){ypz=true;yev('ended')}},
   onError:e=>{ypz=true;YA.msg=[101,150,153].includes(e.data)?'Este vídeo não permite tocar fora do YouTube':'Não foi possível tocar este vídeo';yev('error');yev('pause')}}})
 }).catch(e=>{ypz=true;YA.msg=e.message||'YouTube indisponível';yev('error');yev('pause')})};
function useEng(t,go){const n=t.yt?YA:AU;if(n!==A){try{A.pause()}catch(e){}A=n}
 if(t.yt){AU.pause();YA.load(t.yt,go)}else{YA.stop();AU.src=t.src||''}}
let Q=[],cur=-1,lyr=[],untimed=false,ai=-2,raf=0,pv=0,ht=0,seeking=false,root,E={};
let X=0,Y=0,Dx=0,Dy=0,W=FW,H=215,fullH=215,mini=false,sat=0;
const $=s=>root.querySelector(s);
const cl=(v,a,b)=>Math.min(Math.max(a,v),b);
const cfgOn=()=>{try{return JSON.parse(localStorage.pd_cfg||'{}').player!==false}catch(e){return true}};
const mmss=s=>{s=Math.max(0,s|0);return (s/60|0)+':'+String(s%60).padStart(2,'0')};
const esc=s=>String(s).replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));

function parseLyrics(l){
 if(Array.isArray(l))return {lines:l.map(x=>({t:+x.t||0,text:String(x.text||'')})).sort((a,b)=>a.t-b.t),untimed:false};
 const out=[];let any=false;
 String(l||'').split(/\r?\n/).forEach(row=>{const ts=[...row.matchAll(/\[(\d+):(\d+(?:[.:]\d+)?)\]/g)];
  if(ts.length){any=true;const tx=row.replace(/\[[^\]]*\]/g,'').trim();ts.forEach(m=>out.push({t:+m[1]*60+parseFloat(m[2].replace(':','.')),text:tx}))}
  else if(!/^\[[a-z]+:[^\]]*\]\s*$/i.test(row)&&row.trim())out.push({t:0,text:row.trim()})});
 if(any)return {lines:out.sort((a,b)=>a.t-b.t),untimed:false};
 return {lines:out,untimed:out.length>0}}

function spread(){if(!untimed||!lyr.length)return;const d=isFinite(A.duration)&&A.duration>0?A.duration:lyr.length*4;
 lyr.forEach((x,i)=>x.t=i/lyr.length*d)}

function drawLines(lines){const box=E.lines;
 box.innerHTML=lines.map(x=>`<div class="pl-l">${esc(x.text||'· · ·')}</div>`).join('');
 ai=-2;box.style.transition='none';mark(-1);void box.offsetWidth;box.style.transition=''}

function mark(i){const box=E.lines;if(!box)return;ai=i;
 box.style.transform=`translateY(${BOX/2-LH/2-i*LH}px)`;
 const ls=box.children;for(let k=0;k<ls.length;k++){const d=Math.abs(k-i);ls[k].className='pl-l'+(d===0?' d0':d===1?' d1':d===2?' d2':'')}}

function tick(){const t=A.currentTime||0,d=A.duration,p=isFinite(d)&&d>0?Math.min(1,t/d):0;
 if(!seeking){E.fill.style.width=p*100+'%';E.knob.style.left=p*100+'%';E.time.textContent=mmss(t);E.end.textContent=isFinite(d)?mmss(d):'0:00'}
 if(mini)E.ring.style.strokeDashoffset=RING*(1-p);
 if(lyr.length){let i=-1;for(let k=0;k<lyr.length;k++){if(lyr[k].t<=t+.2)i=k;else break}if(i!==ai)mark(i)}
 if(!A.paused)raf=requestAnimationFrame(tick)}

function setPlayUI(){root.classList.toggle('pl-play',!A.paused&&cur>=0);
 try{dispatchEvent(new CustomEvent('pdplayer',{detail:{track:cur>=0?Q[cur]:null,playing:!A.paused&&cur>=0}}))}catch(e){}
 if('mediaSession'in navigator)navigator.mediaSession.playbackState=A.paused?'paused':'playing'}

function load(i,go){if(i<0||i>=Q.length)return;cur=i;const t=Q[i];
 root.classList.remove('pl-empty');clearInterval(pv);
 E.tt.innerHTML='<b></b><span></span>';E.tt.firstChild.textContent=t.title||'Sem título';E.tt.lastChild.textContent=t.artist?' · '+t.artist:'';
 const has=!!t.cover;['.pl-cover','.pl-bub i'].forEach(s=>{const e=$(s);e.classList.toggle('has',has);e.style.backgroundImage=has?`url("${String(t.cover).replace(/"/g,'%22')}")`:''});
 const L=parseLyrics(t.lyrics);lyr=L.lines;untimed=L.untimed;
 if(lyr.length){spread();drawLines(lyr)}else{lyr=[];drawLines([{text:'Sem letra para esta música'}]);mark(0)}
 useEng(t,go);E.fill.style.width='0';E.knob.style.left='0';E.time.textContent='0:00';E.end.textContent='0:00';E.ring.style.strokeDashoffset=RING;
 if('mediaSession'in navigator&&window.MediaMetadata)navigator.mediaSession.metadata=new MediaMetadata({title:t.title||'',artist:t.artist||'',artwork:t.cover?[{src:t.cover}]:[]});
 if(go)A.play().catch(()=>{});setPlayUI()}

function preview(){root.classList.add('pl-empty');lyr=[];let k=0;
 E.tt.innerHTML='<b>Nenhuma música</b><span> · fila vazia</span>';
 drawLines(PREVIEW.map(text=>({text})));mark(0);clearInterval(pv);
 pv=setInterval(()=>{if(root.hidden||cur>=0)return;k=(k+1)%PREVIEW.length;mark(k)},2200)}

/* ---------- mostrar / esconder (com animacao) ---------- */
function show(){clearTimeout(ht);
 if(root.hidden){root.hidden=false;measure();if(!mini)applySize();place();void root.offsetWidth}
 root.classList.remove('pl-out')}
function hide(){A.pause();root.classList.add('pl-out');clearTimeout(ht);ht=setTimeout(()=>{root.hidden=true},260)}

const api={
 setQueue(list,start,go){Q=(list||[]).filter(x=>x&&x.src);if(!Q.length){cur=-1;YA.stop();A=AU;AU.removeAttribute('src');AU.load();preview();setPlayUI();return}load(Math.min(start|0,Q.length-1),!!go)},
 add(t,go){if(!t||!t.src)return;Q.push(t);if(cur<0||go)load(Q.length-1,!!go)},
 play(){if(cur>=0)A.play().catch(()=>{})},pause(){A.pause()},toggle(){A.paused?api.play():api.pause()},
 next(){if(cur<Q.length-1)load(cur+1,true);else if(Q.length){A.currentTime=0;A.pause()}},
 prev(){if(A.currentTime>3||cur<=0){A.currentTime=0;if(!A.paused)tick()}else load(cur-1,true)},
 show,hide,setEnabled(on){on?show():hide()},get open(){return !root.hidden&&!root.classList.contains('pl-out')}};
window.PDPlayer=api;

/* ---------- tamanho e posicao ---------- */
function measure(){const h=E.full.offsetHeight;if(h>40)fullH=h}
function dims(m){return m?[MW,MW]:[FW,fullH]}
function applySize(){const d=dims(mini);W=d[0];H=d[1];root.style.width=W+'px';root.style.height=H+'px'}
function bounds(w,h){return {x0:MG,x1:Math.max(MG,innerWidth-w-MG),y0:sat+MG,y1:Math.max(sat+MG,innerHeight-h-MG)}}
/* resistencia elastica quando o dedo passa da borda */
const rub=cl;
function place(rx,ry,free){if(rx===undefined){rx=X;ry=Y}const b=bounds(W,H);
 Dx=free?rub(rx,b.x0,b.x1):cl(rx,b.x0,b.x1);Dy=free?rub(ry,b.y0,b.y1):cl(ry,b.y0,b.y1);
 root.style.translate=Dx+'px '+Dy+'px'}
function save(){try{localStorage[POSK]=JSON.stringify([X/Math.max(1,innerWidth),Y/Math.max(1,innerHeight)])}catch(e){}}
function initPos(){let p=null;try{p=JSON.parse(localStorage[POSK])}catch(e){}
 if(p&&isFinite(p[0])&&isFinite(p[1])){X=p[0]*innerWidth;Y=p[1]*innerHeight}else{X=innerWidth-W-12;Y=innerHeight-H-96}place()}

/* abre/fecha com animacao: tamanho e posicao animam juntos, o centro fica no mesmo lugar */
function setMini(m){if(m===mini)return;const cx=Dx+W/2,cy=Dy+H/2;mini=m;
 root.classList.toggle('pl-mini',m);try{localStorage[MINK]=m?'1':'0'}catch(e){}
 if(!m)measure();
 applySize();
 /* mantem o canto superior esquerdo no lugar (sem pular); ao abrir, a animacao nasce da bolinha */
 X=Dx;Y=Dy;place();save();tick();
 root.style.transformOrigin=m?'50% 50%':Math.round(cx-Dx)+'px '+Math.round(cy-Dy)+'px';
 root.classList.remove('pl-swap');void root.offsetWidth;root.classList.add('pl-swap')}

function drag(){let s=null,fr=0,rx=0,ry=0;
 const paint=()=>{fr=0;place(rx,ry,true)};
 root.addEventListener('pointerdown',e=>{if(e.button>0||s||e.target.closest('button,.pl-bar'))return;
  s={x:e.clientX,y:e.clientY,X:Dx,Y:Dy,moved:false,id:e.pointerId};rx=Dx;ry=Dy;root.classList.add('pl-press');
  try{root.setPointerCapture(e.pointerId)}catch(_){}});
 root.addEventListener('pointermove',e=>{if(!s||e.pointerId!==s.id)return;const dx=e.clientX-s.x,dy=e.clientY-s.y;
  if(!s.moved){if(Math.hypot(dx,dy)<5)return;s.moved=true;root.classList.add('pl-drag');root.classList.remove('pl-press')}
  rx=s.X+dx;ry=s.Y+dy;if(!fr)fr=requestAnimationFrame(paint)});
 const end=e=>{if(!s||e.pointerId!==s.id)return;if(fr){cancelAnimationFrame(fr);fr=0}
  root.classList.remove('pl-drag','pl-press');
  if(s.moved){X=rx;Y=ry;place();X=Dx;Y=Dy;save()}else if(mini&&e.type==='pointerup')setMini(false);
  s=null};
 root.addEventListener('pointerup',end);root.addEventListener('pointercancel',end)}

/* ---------- barra de progresso ---------- */
function seekBar(){const bar=$('.pl-bar');
 const at=e=>{const r=bar.getBoundingClientRect(),p=cl((e.clientX-r.left)/r.width,0,1);
  E.fill.style.width=p*100+'%';E.knob.style.left=p*100+'%';
  if(isFinite(A.duration)){E.time.textContent=mmss(p*A.duration);return p*A.duration}return null};
 bar.addEventListener('pointerdown',e=>{if(cur<0)return;seeking=true;bar.classList.add('on');try{bar.setPointerCapture(e.pointerId)}catch(_){}at(e);e.stopPropagation()});
 bar.addEventListener('pointermove',e=>{if(seeking)at(e)});
 const up=e=>{if(!seeking)return;const t=at(e);seeking=false;bar.classList.remove('on');if(t!==null)A.currentTime=t;tick()};
 bar.addEventListener('pointerup',up);bar.addEventListener('pointercancel',()=>{seeking=false;bar.classList.remove('on')})}

function build(){
 root=document.createElement('div');root.id='pl';root.className='pl-empty pl-out';root.setAttribute('role','region');root.setAttribute('aria-label','Player de música');
 root.innerHTML=`<div class="pl-full">
   <div class="pl-top"><div class="pl-cover">${svg(IC.note)}</div><div class="pl-ly"><div class="pl-lines"></div></div>
    <div class="pl-side"><button type="button" class="pl-min" title="Fechar" aria-label="Fechar player">${svg(IC.x)}</button>
     <button type="button" class="pl-sr" title="Buscar músicas" aria-label="Buscar músicas">${svg(IC.search)}</button></div></div>
   <div class="pl-tt"></div>
   <div class="pl-ctl"><button type="button" class="pl-b pl-pv" title="Anterior" aria-label="Anterior">${svg(IC.prev)}</button>
    <button type="button" class="pl-b pl-pp" title="Tocar ou pausar" aria-label="Tocar ou pausar"><span class="i-pl">${svg(IC.play)}</span><span class="i-pa">${svg(IC.pause)}</span></button>
    <button type="button" class="pl-b pl-nx" title="Próxima" aria-label="Próxima">${svg(IC.next)}</button></div>
   <div class="pl-prog"><span class="pl-time">0:00</span><div class="pl-bar"><div class="pl-fill"></div><div class="pl-knob"></div></div><span class="pl-time pl-end">0:00</span></div>
   <div class="pl-grip"></div></div>
  <div class="pl-bub" role="button" tabindex="0" title="Abrir player" aria-label="Abrir player"><svg class="pl-ring" viewBox="0 0 58 58" aria-hidden="true"><circle class="rt" cx="29" cy="29" r="26.5"/><circle class="rp" cx="29" cy="29" r="26.5"/></svg><i>${svg(IC.note)}</i></div>`;
 root.hidden=true;document.body.append(root);
 E={full:$('.pl-full'),lines:$('.pl-lines'),fill:$('.pl-fill'),knob:$('.pl-knob'),time:$('.pl-time'),end:$('.pl-end'),tt:$('.pl-tt'),ring:$('.rp')};
 const buzz=()=>{try{navigator.vibrate&&JSON.parse(localStorage.pd_cfg||'{}').haptic!==false&&navigator.vibrate(6)}catch(e){}};
 const onA=(n,f)=>{AU.addEventListener(n,f);YA.addEventListener(n,f)};
 $('.pl-pp').onclick=()=>{buzz();api.toggle()};$('.pl-pv').onclick=()=>{buzz();api.prev()};$('.pl-nx').onclick=()=>{buzz();api.next()};
 $('.pl-min').onclick=()=>{buzz();setMini(true)};
 $('.pl-sr').onclick=()=>{buzz();window.PDSearch&&PDSearch.toggle()};
 root.addEventListener('animationend',()=>root.classList.remove('pl-swap'));
 $('.pl-bub').addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();setMini(false)}});
 root.addEventListener('contextmenu',e=>e.preventDefault());
 onA('play',()=>{cancelAnimationFrame(raf);raf=requestAnimationFrame(tick);setPlayUI()});
 onA('pause',()=>{cancelAnimationFrame(raf);tick();setPlayUI()});
 onA('ended',()=>{cancelAnimationFrame(raf);if(cur<Q.length-1)load(cur+1,true);else{setPlayUI();tick()}});
 onA('loadedmetadata',()=>{spread();tick()});
 onA('error',e=>{if(cur>=0&&e.target===A&&(A===YA||A.src))try{window.toast&&window.toast(A===YA?YA.msg||'Não foi possível tocar este vídeo':'Não foi possível tocar esta música',1)}catch(x){}});
 if('mediaSession'in navigator){const h=(a,f)=>{try{navigator.mediaSession.setActionHandler(a,f)}catch(e){}};
  h('play',api.play);h('pause',api.pause);h('previoustrack',api.prev);h('nexttrack',api.next)}
 const pr=document.createElement('div');pr.style.cssText='position:fixed;visibility:hidden;padding-top:env(safe-area-inset-top)';document.body.append(pr);sat=parseFloat(getComputedStyle(pr).paddingTop)||0;pr.remove();
 seekBar();drag();
 const on=cfgOn();
 /* mede a altura do painel completo uma vez, com ele visivel mas ainda invisivel (opacity 0) */
 root.hidden=false;measure();
 try{mini=localStorage[MINK]==='1'}catch(e){}
 root.classList.toggle('pl-mini',mini);applySize();initPos();preview();
 if(!on)root.hidden=true;
 /* so liga as transicoes depois do primeiro quadro, para nao animar o carregamento */
 requestAnimationFrame(()=>requestAnimationFrame(()=>{root.classList.add('pl-ready');if(on)requestAnimationFrame(()=>root.classList.remove('pl-out'))}));
 if(document.fonts&&document.fonts.ready)document.fonts.ready.then(()=>{if(root.hidden)return;measure();if(!mini){applySize();place()}});
 addEventListener('resize',()=>place());
 addEventListener('orientationchange',()=>setTimeout(()=>{initPos()},250))}

if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',build);else build();
})();
