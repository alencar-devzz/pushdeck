/* Pushdeck Busca: mini modal aberto pelo botao de lupa do player.
   Campo de busca + menu "YouTube / Arquivos de música" + resultados. Toque num resultado para tocar.
   PDSearch.open() | close() | toggle() */
(function(){
'use strict';
const SRC='pd_ps_src';
const IC={search:'<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',x:'<path d="M7 7l10 10M17 7L7 17"/>',note:'<path d="M12 3v10.55A4 4 0 1014 17V7h4V3z"/>'};
const svg=p=>`<svg viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`;
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const mmss=s=>{s=Math.max(0,s|0);return (s/60|0)+':'+String(s%60).padStart(2,'0')};
const buzz=n=>{try{window.buzz&&window.buzz(n)}catch(e){}};
const toast=(m,e)=>{try{window.toast&&window.toast(m,e)}catch(x){}};
const ytOn=()=>{try{return JSON.parse(localStorage.pd_cfg||'{}').ytsearch!==false}catch(e){return true}};
let root,inp,sel,res,list=[],tk=0,tm=0,ht=0,built=false;

function build(){if(built)return;built=true;
 root=document.createElement('div');root.id='ps';root.className='ps-out';root.hidden=true;root.setAttribute('role','dialog');root.setAttribute('aria-label','Buscar músicas');
 root.innerHTML=`<div class="ps-h"><label class="ps-in">${svg(IC.search)}<input type="search" placeholder="Buscar músicas" enterkeyhint="search" autocomplete="off" autocapitalize="off" spellcheck="false"></label><button type="button" class="ps-x" title="Fechar" aria-label="Fechar busca">${svg(IC.x)}</button></div>
  <div class="ps-dd"><select aria-label="Onde buscar"></select></div><div class="ps-res"></div>`;
 document.body.append(root);
 inp=root.querySelector('input');sel=root.querySelector('select');res=root.querySelector('.ps-res');
 root.querySelector('.ps-x').onclick=()=>{buzz(6);close()};
 sel.onchange=()=>{try{localStorage[SRC]=sel.value}catch(e){}buzz(6);run(true)};
 inp.addEventListener('input',()=>{clearTimeout(tm);tm=setTimeout(()=>run(),sel.value==='yt'?500:120)});
 inp.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();clearTimeout(tm);run(true);inp.blur()}else if(e.key==='Escape')close()});
 res.addEventListener('click',e=>{const it=e.target.closest('.ps-it');if(!it)return;buzz(8);pick(+it.dataset.i)});
 document.addEventListener('pointerdown',e=>{if(root.hidden||root.classList.contains('ps-out'))return;if(e.target.closest('#ps,.pl-sr'))return;close()},true);
 addEventListener('keydown',e=>{if(e.key==='Escape'&&!root.hidden)close()});
 addEventListener('resize',()=>{if(!root.hidden)place()})}

function opts(){const y=ytOn();let v=sel.value;
 sel.innerHTML=(y?'<option value="yt">YouTube</option>':'')+'<option value="files">Arquivos de música</option>';
 let want=v||(()=>{try{return localStorage[SRC]}catch(e){return ''}})()||(y?'yt':'files');
 if(want==='yt'&&!y)want='files';sel.value=want}

function place(){const p=document.getElementById('pl'),W=Math.min(320,innerWidth-16);root.style.width=W+'px';
 const r=p&&!p.hidden?p.getBoundingClientRect():{left:innerWidth-W-12,top:innerHeight-300,bottom:innerHeight-80,width:W},h=root.offsetHeight;
 let x=Math.max(8,Math.min(r.left+(r.width-W)/2,innerWidth-W-8)),y,below;
 const room=r.top-8,roomB=innerHeight-r.bottom-8;
 below=roomB>=h||roomB>room;
 y=below?r.bottom+8:r.top-8-h;y=Math.max(8,Math.min(y,innerHeight-h-8));
 root.classList.toggle('ps-below',below);root.style.translate=x+'px '+y+'px'}

function open(){build();clearTimeout(ht);opts();
 if(root.hidden){root.hidden=false;root.classList.add('ps-out');inp.value=inp.value}
 place();void root.offsetWidth;root.classList.remove('ps-out');run(true);
 setTimeout(()=>{try{inp.focus({preventScroll:true})}catch(e){}},120)}
function close(){if(!built||root.hidden)return;root.classList.add('ps-out');inp.blur();clearTimeout(ht);ht=setTimeout(()=>{root.hidden=true},260)}
const isOpen=()=>built&&!root.hidden&&!root.classList.contains('ps-out');

function msg(h){res.innerHTML=`<div class="ps-msg">${h}</div>`;if(!root.hidden)place()}
function show(items,sub){list=items;
 res.innerHTML=items.map((m,i)=>`<div class="ps-it" data-i="${i}" role="button" tabindex="0"><div class="ps-c${m.cover?' has':''}"${m.cover?` style="background-image:url('${esc(m.cover)}')"`:''}>${svg(IC.note)}</div><div class="ps-m"><b>${esc(m.title)}</b><small>${esc(sub(m))}</small></div></div>`).join('');
 res.scrollTop=0;place()}

async function run(now){const q=inp.value.trim(),my=++tk,src=sel.value;
 if(src==='files'){
  if(!window.PDMusic)return msg('Biblioteca indisponível');
  try{const r=await PDMusic.search(q);if(my!==tk)return;
   if(!r.length)return msg(q?'Nenhuma música encontrada nos seus arquivos':'Você ainda não enviou músicas.<br>Envie na aba Música.');
   show(r,m=>[m.artist,m.dur?mmss(m.dur):''].filter(Boolean).join(' · '))}
  catch(e){if(my===tk)msg('Erro ao ler os arquivos')}
  return}
 if(q.length<2)return msg('Digite o nome da música ou cole um link do YouTube');
 if(!window.PDLavalink)return msg('Busca do YouTube indisponível');
 if(!PDLavalink.ok())return msg('Servidor Lavalink não configurado.<br>Edite <b>music/lavalink.js</b>.');
 msg('<span class="ps-spin"></span>Buscando…');
 try{const r=await PDLavalink.search(q);if(my!==tk)return;
  if(!r.length)return msg('Nada encontrado no YouTube');
  show(r,m=>[m.artist,m.dur?mmss(m.dur):'ao vivo'].filter(Boolean).join(' · '))}
 catch(e){if(my===tk)msg(esc(e.message||'Falha na busca'))}}

function pick(i){const m=list[i];if(!m||!window.PDPlayer)return;
 if(sel.value==='files'){PDMusic.play(list,i);return}
 const q=list.map(x=>({id:'yt:'+x.id,yt:x.id,title:x.title,artist:x.artist,cover:x.cover,src:'https://www.youtube.com/watch?v='+x.id,lyrics:''}));
 PDPlayer.setQueue(q,i,true);if(!PDPlayer.open)PDPlayer.show()}

window.PDSearch={open,close,toggle:()=>isOpen()?close():open(),get isOpen(){return isOpen()}};
/* a chave "Buscar no YouTube" mexe nas opções do menu na hora */
addEventListener('change',e=>{const t=e.target;if(t&&t.dataset&&t.dataset.cfg==='ytsearch'&&built&&!root.hidden){const was=sel.value;opts();if(sel.value!==was)run(true)}});
})();
