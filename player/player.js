/* Pushdeck Player: painel flutuante, arrastavel, com letras sincronizadas.
   API (para a proxima fase: upload e YouTube):
   PDPlayer.setQueue([{title,artist,cover,src,lyrics}], inicio=0, tocar=false)
   PDPlayer.add(faixa, tocar=false) | play() | pause() | toggle() | next() | prev() | show() | hide()
   lyrics: texto LRC ("[00:12.50] linha") ou texto simples (distribuido pela duracao) ou [{t,text}] */
(function(){
'use strict';
const LH=20,BOX=74,POSK='pd_player_pos',MINK='pd_player_min';
const IC={prev:'<path d="M6 6h2v12H6zM20 6v12L9.5 12z"/>',next:'<path d="M16 6h2v12h-2zM4 6l10.5 6L4 18z"/>',play:'<path d="M8 5v14l11-7z"/>',pause:'<path d="M6 5h4v14H6zM14 5h4v14h-4z"/>',min:'<path d="M5 11h14v2H5z"/>',note:'<path d="M12 3v10.55A4 4 0 1014 17V7h4V3z"/>'};
const svg=p=>`<svg viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`;
const PREVIEW=['Suas músicas','aparecem aqui','com a letra passando','em fade, assim','♪'];
const A=new Audio();A.preload='metadata';
let Q=[],cur=-1,lyr=[],untimed=false,ai=-2,raf=0,pv=0,seeking=false,root;
const $=(s)=>root.querySelector(s);
const cfgOn=()=>{try{return JSON.parse(localStorage.pd_cfg||'{}').player!==false}catch(e){return true}};
const mmss=s=>{s=Math.max(0,s|0);return (s/60|0)+':'+String(s%60).padStart(2,'0')};

function parseLyrics(l){
 if(Array.isArray(l))return {lines:l.map(x=>({t:+x.t||0,text:String(x.text||'')})).sort((a,b)=>a.t-b.t),untimed:false};
 const out=[];let any=false;
 String(l||'').split(/\r?\n/).forEach(row=>{const ts=[...row.matchAll(/\[(\d+):(\d+(?:[.:]\d+)?)\]/g)];
  if(ts.length){any=true;const tx=row.replace(/\[[^\]]*\]/g,'').trim();ts.forEach(m=>out.push({t:+m[1]*60+parseFloat(m[2].replace(':','.')),text:tx}))}
  else if(!/^\[[a-z]+:[^\]]*\]\s*$/i.test(row)&&row.trim())out.push({t:0,text:row.trim()})});
 if(any)return {lines:out.filter(x=>x.t>0||x.text||true).sort((a,b)=>a.t-b.t),untimed:false};
 return {lines:out,untimed:out.length>0}}

function spread(){if(!untimed||!lyr.length)return;const d=isFinite(A.duration)&&A.duration>0?A.duration:lyr.length*4;
 lyr.forEach((x,i)=>x.t=i/lyr.length*d)}

function drawLines(lines){const box=$('.pl-lines');
 box.innerHTML=lines.map(x=>`<div class="pl-l">${String(x.text||'♪').replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]))}</div>`).join('');
 ai=-2;box.style.transition='none';mark(-1);void box.offsetWidth;box.style.transition=''}

function mark(i){const box=$('.pl-lines');if(!box)return;ai=i;
 box.style.transform=`translateY(${BOX/2-LH/2-i*LH}px)`;
 const ls=box.children;for(let k=0;k<ls.length;k++){const d=Math.abs(k-i);ls[k].className='pl-l'+(d===0?' d0':d===1?' d1':d===2?' d2':'')}}

function tick(){const t=A.currentTime||0,d=A.duration;
 if(!seeking){const p=isFinite(d)&&d>0?Math.min(1,t/d):0;$('.pl-fill').style.width=p*100+'%';$('.pl-knob').style.left=p*100+'%';$('.pl-time').textContent=mmss(t);$('.pl-end').textContent=isFinite(d)?mmss(d):'0:00'}
 if(lyr.length){let i=-1;for(let k=0;k<lyr.length;k++){if(lyr[k].t<=t+.2)i=k;else break}if(i!==ai)mark(i)}
 if(!A.paused)raf=requestAnimationFrame(tick)}

function setPlayUI(){root.classList.toggle('pl-play',!A.paused&&cur>=0);
 if('mediaSession'in navigator)navigator.mediaSession.playbackState=A.paused?'paused':'playing'}

function load(i,go){if(i<0||i>=Q.length)return;cur=i;const t=Q[i];
 root.classList.remove('pl-empty');clearInterval(pv);
 $('.pl-tt').innerHTML=`<b></b><span></span>`;$('.pl-tt b').textContent=t.title||'Sem título';$('.pl-tt span').textContent=t.artist?' · '+t.artist:'';
 const has=!!t.cover;['.pl-cover','.pl-bub i'].forEach(s=>{const e=$(s);e.classList.toggle('has',has);e.style.backgroundImage=has?`url("${t.cover}")`:''});
 const L=parseLyrics(t.lyrics);lyr=L.lines;untimed=L.untimed;
 if(lyr.length){spread();drawLines(lyr)}else{lyr=[];drawLines([{text:'Sem letra para esta música'}]);mark(0)}
 A.src=t.src||'';$('.pl-fill').style.width='0';$('.pl-knob').style.left='0';$('.pl-time').textContent='0:00';$('.pl-end').textContent='0:00';
 if('mediaSession'in navigator&&window.MediaMetadata)navigator.mediaSession.metadata=new MediaMetadata({title:t.title||'',artist:t.artist||'',artwork:t.cover?[{src:t.cover}]:[]});
 if(go)A.play().catch(()=>{});setPlayUI()}

function preview(){root.classList.add('pl-empty');lyr=[];let k=0;
 $('.pl-tt').innerHTML='<b>Nenhuma música</b><span> · fila vazia</span>';
 drawLines(PREVIEW.map(text=>({text})));mark(0);clearInterval(pv);
 pv=setInterval(()=>{if(root.hidden||cur>=0)return;k=(k+1)%PREVIEW.length;mark(k)},2200)}

const api={
 setQueue(list,start,go){Q=(list||[]).filter(x=>x&&x.src);if(!Q.length){cur=-1;A.removeAttribute('src');A.load();preview();setPlayUI();return}load(Math.min(start|0,Q.length-1),!!go)},
 add(t,go){if(!t||!t.src)return;Q.push(t);if(cur<0||go)load(Q.length-1,!!go)},
 play(){if(cur>=0)A.play().catch(()=>{})},pause(){A.pause()},toggle(){A.paused?api.play():api.pause()},
 next(){if(cur<Q.length-1)load(cur+1,true);else if(Q.length){A.currentTime=0;A.pause()}},
 prev(){if(A.currentTime>3||cur<=0){A.currentTime=0;if(!A.paused)tick()}else load(cur-1,true)},
 show(){root.hidden=false;clamp()},hide(){root.hidden=true;A.pause()},get open(){return !root.hidden}};
window.PDPlayer=api;

/* ---------- posicao e arrasto ---------- */
let X=0,Y=0,sat=0;
function size(){return [root.offsetWidth,root.offsetHeight]}
function place(){root.style.transform=`translate3d(${X}px,${Y}px,0)`}
function clamp(){const [w,h]=size(),m=6;X=Math.min(Math.max(m,X),innerWidth-w-m);Y=Math.min(Math.max(sat+m,Y),innerHeight-h-m);place()}
function save(){try{localStorage[POSK]=JSON.stringify([X/Math.max(1,innerWidth),Y/Math.max(1,innerHeight)])}catch(e){}}
function initPos(){let p=null;try{p=JSON.parse(localStorage[POSK])}catch(e){}
 if(p){X=p[0]*innerWidth;Y=p[1]*innerHeight}else{const [w,h]=size();X=innerWidth-w-12;Y=innerHeight-h-96}clamp()}
function drag(){let s=null;
 root.addEventListener('pointerdown',e=>{if(e.button>0||e.target.closest('button,.pl-bar'))return;
  s={x:e.clientX,y:e.clientY,X,Y,moved:false,id:e.pointerId};root.setPointerCapture(e.pointerId)});
 root.addEventListener('pointermove',e=>{if(!s||e.pointerId!==s.id)return;const dx=e.clientX-s.x,dy=e.clientY-s.y;
  if(!s.moved&&Math.hypot(dx,dy)<5)return;if(!s.moved){s.moved=true;root.classList.add('pl-drag')}
  X=s.X+dx;Y=s.Y+dy;clamp()});
 const end=e=>{if(!s||e.pointerId!==s.id)return;root.classList.remove('pl-drag');
  if(s.moved)save();else if(root.classList.contains('pl-mini'))setMini(false);s=null};
 root.addEventListener('pointerup',end);root.addEventListener('pointercancel',end)}
function setMini(m){const [w0,h0]=size();root.classList.toggle('pl-mini',m);try{localStorage[MINK]=m?'1':'0'}catch(e){}
 const [w1,h1]=size();X+=(w0-w1)/2;Y+=(h0-h1)/2;/* mantem o centro no mesmo lugar */
 clamp();save()}

/* ---------- barra de progresso ---------- */
function seekBar(){const bar=$('.pl-bar');
 const at=e=>{const r=bar.getBoundingClientRect(),p=Math.min(1,Math.max(0,(e.clientX-r.left)/r.width));
  $('.pl-fill').style.width=p*100+'%';$('.pl-knob').style.left=p*100+'%';
  if(isFinite(A.duration)){$('.pl-time').textContent=mmss(p*A.duration);return p*A.duration}return null};
 bar.addEventListener('pointerdown',e=>{if(cur<0)return;seeking=true;bar.classList.add('on');bar.setPointerCapture(e.pointerId);at(e);e.stopPropagation()});
 bar.addEventListener('pointermove',e=>{if(seeking)at(e)});
 const up=e=>{if(!seeking)return;const t=at(e);seeking=false;bar.classList.remove('on');if(t!==null)A.currentTime=t;tick()};
 bar.addEventListener('pointerup',up);bar.addEventListener('pointercancel',()=>{seeking=false;bar.classList.remove('on')})}

function build(){
 root=document.createElement('div');root.id='pl';root.className='pl-empty pl-in';root.setAttribute('role','region');root.setAttribute('aria-label','Player de música');
 root.innerHTML=`<div class="pl-full">
  <div class="pl-top"><div class="pl-cover">${svg(IC.note)}</div><div class="pl-ly"><div class="pl-lines"></div></div></div>
  <div class="pl-meta"><div class="pl-tt"></div><button type="button" class="pl-min" title="Minimizar" aria-label="Minimizar">${svg(IC.min)}</button></div>
  <div class="pl-prog"><span class="pl-time">0:00</span><div class="pl-bar"><div class="pl-fill"></div><div class="pl-knob"></div></div><span class="pl-time pl-end">0:00</span></div>
  <div class="pl-ctl"><button type="button" class="pl-b pl-pv" title="Anterior" aria-label="Anterior">${svg(IC.prev)}</button>
   <button type="button" class="pl-b pl-pp" title="Tocar ou pausar" aria-label="Tocar ou pausar"><span class="i-pl">${svg(IC.play)}</span><span class="i-pa">${svg(IC.pause)}</span></button>
   <button type="button" class="pl-b pl-nx" title="Próxima" aria-label="Próxima">${svg(IC.next)}</button></div></div>
  <div class="pl-bub" title="Abrir player"><i>${svg(IC.note)}</i></div>`;
 document.body.append(root);
 const buzz=()=>{try{navigator.vibrate&&JSON.parse(localStorage.pd_cfg||'{}').haptic!==false&&navigator.vibrate(6)}catch(e){}};
 $('.pl-pp').onclick=()=>{buzz();api.toggle()};$('.pl-pv').onclick=()=>{buzz();api.prev()};$('.pl-nx').onclick=()=>{buzz();api.next()};
 $('.pl-min').onclick=()=>{buzz();setMini(true)};
 root.addEventListener('animationend',e=>{if(e.animationName==='pl-in')root.classList.remove('pl-in')});
 A.addEventListener('play',()=>{cancelAnimationFrame(raf);raf=requestAnimationFrame(tick);setPlayUI()});
 A.addEventListener('pause',()=>{cancelAnimationFrame(raf);tick();setPlayUI()});
 A.addEventListener('ended',()=>{cancelAnimationFrame(raf);if(cur<Q.length-1)load(cur+1,true);else{setPlayUI();tick()}});
 A.addEventListener('loadedmetadata',()=>{spread();tick()});
 A.addEventListener('error',()=>{if(cur>=0&&A.src)try{window.toast&&window.toast('Não foi possível tocar esta música',1)}catch(e){}});
 if('mediaSession'in navigator){const h=(a,f)=>{try{navigator.mediaSession.setActionHandler(a,f)}catch(e){}};
  h('play',api.play);h('pause',api.pause);h('previoustrack',api.prev);h('nexttrack',api.next)}
 const pr=document.createElement('div');pr.style.cssText='position:fixed;visibility:hidden;padding-top:env(safe-area-inset-top)';document.body.append(pr);sat=parseFloat(getComputedStyle(pr).paddingTop)||0;pr.remove();
 seekBar();drag();
 let mini=false;try{mini=localStorage[MINK]==='1'}catch(e){}root.classList.toggle('pl-mini',mini);
 initPos();preview();
 addEventListener('resize',clamp);addEventListener('orientationchange',()=>setTimeout(clamp,200));
 if(!cfgOn())root.hidden=true}

if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',build);else build();
})();
