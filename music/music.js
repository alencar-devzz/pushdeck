/* Pushdeck Musica (parte 1): biblioteca de arquivos de musica para o player.
   Guarda os arquivos no IndexedDB ('pushdeck-music'), le tags ID3 (titulo, artista, capa, letra) e
   aceita .lrc com o mesmo nome da musica. Toca pelo PDPlayer.
   API (para a busca, proxima parte):
   PDMusic.all() -> Promise<[meta]> | PDMusic.search(texto) -> Promise<[meta]> | PDMusic.play(lista, inicio)
   PDMusic.ytEnabled() -> bool (chave "Buscar no YouTube") | PDMusic.wipe() */
(function(){
'use strict';
const DB='pushdeck-music',AUD=/\.(mp3|m4a|aac|flac|ogg|oga|opus|wav|weba|webm|mka)$/i,LRC=/\.lrc$/i;
const IC={note:'<path d="M12 3v10.55A4 4 0 1014 17V7h4V3z"/>',del:'<path d="M5 7h14M10 11v6M14 11v6M6 7l1 12a2 2 0 002 2h6a2 2 0 002-2l1-12M9 7V4h6v3"/>'};
const $=s=>document.querySelector(s);
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const mmss=s=>{s=Math.max(0,s|0);return (s/60|0)+':'+String(s%60).padStart(2,'0')};
const fmt=n=>n<1024?n+' B':n<1048576?(n/1024).toFixed(1)+' KB':n<1073741824?(n/1048576).toFixed(1)+' MB':(n/1073741824).toFixed(2)+' GB';
const toast=(m,e)=>{try{window.toast&&window.toast(m,e)}catch(x){}};
const buzz=n=>{try{window.buzz&&window.buzz(n)}catch(x){}};
const norm=s=>String(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase();
const cmp=(a,b)=>String(a.title).localeCompare(String(b.title),'pt-BR',{sensitivity:'base'});

/* ---------- IndexedDB: 'meta' (dados leves) e 'blob' (o arquivo) ---------- */
let dbp=null;
function open(){return dbp||(dbp=new Promise((ok,no)=>{try{const q=indexedDB.open(DB,1);
 q.onupgradeneeded=()=>{q.result.createObjectStore('meta',{keyPath:'id',autoIncrement:true});q.result.createObjectStore('blob')};
 q.onsuccess=()=>ok(q.result);q.onerror=()=>no(q.error||new Error('IndexedDB indisponível'))}catch(e){no(e)}}))}
const req=r=>new Promise((ok,no)=>{r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
async function tx(stores,mode,fn){const d=await open(),t=d.transaction(stores,mode),done=new Promise((ok,no)=>{t.oncomplete=()=>ok();t.onerror=t.onabort=()=>no(t.error||new Error('Falha ao gravar'))});
 const r=await fn(...[].concat(stores).map(s=>t.objectStore(s)));await done;return r}
const dbAll=()=>tx('meta','readonly',m=>req(m.getAll()));
const dbBlob=id=>tx('blob','readonly',b=>req(b.get(id)));
const dbAdd=(meta,blob)=>tx(['meta','blob'],'readwrite',async(m,b)=>{const id=await req(m.add(meta));await req(b.put(blob,id));return id});
const dbPut=meta=>tx('meta','readwrite',m=>req(m.put(meta)));
const dbDel=ids=>tx(['meta','blob'],'readwrite',(m,b)=>{ids.forEach(id=>{m.delete(id);b.delete(id)})});

/* ---------- tags ID3v2 (titulo, artista, capa, letra) ---------- */
function decode(u,enc){
 try{if(enc===1||enc===2){let be=enc===2,i=0;if(u[0]===0xFF&&u[1]===0xFE){i=2;be=false}else if(u[0]===0xFE&&u[1]===0xFF){i=2;be=true}
   return new TextDecoder(be?'utf-16be':'utf-16le').decode(u.subarray(i))}
  return new TextDecoder(enc===3?'utf-8':'iso-8859-1').decode(u)}catch(e){return ''}}
const clean=s=>s.replace(/\0+$/,'').replace(/\0/g,' / ').trim();
function endOf(u,from,enc){const w=(enc===1||enc===2)?2:1;
 for(let i=from;i+w<=u.length;i+=w){if(w===1?u[i]===0:(u[i]===0&&u[i+1]===0))return i}return u.length}
async function readTags(file){
 const out={};
 try{const h=new Uint8Array(await file.slice(0,10).arrayBuffer());
  if(h[0]!==0x49||h[1]!==0x44||h[2]!==0x33)return out;
  const ver=h[3],size=((h[6]&127)<<21)|((h[7]&127)<<14)|((h[8]&127)<<7)|(h[9]&127);
  if(ver<3||ver>4)return out;
  const u=new Uint8Array(await file.slice(10,10+Math.min(size,16*1048576)).arrayBuffer());
  let p=0;
  if(h[5]&0x40){const ex=ver===4?(((u[0]&127)<<21)|((u[1]&127)<<14)|((u[2]&127)<<7)|(u[3]&127)):((u[0]<<24|u[1]<<16|u[2]<<8|u[3])+4);p=ex}
  while(p+10<=u.length){
   const id=String.fromCharCode(u[p],u[p+1],u[p+2],u[p+3]);if(!/^[A-Z0-9]{4}$/.test(id))break;
   const sz=ver===4?(((u[p+4]&127)<<21)|((u[p+5]&127)<<14)|((u[p+6]&127)<<7)|(u[p+7]&127)):((u[p+4]<<24|u[p+5]<<16|u[p+6]<<8|u[p+7])>>>0);
   const b=u.subarray(p+10,p+10+sz);p+=10+sz;if(!sz||!b.length)continue;
   const enc=b[0];
   if(id==='TIT2')out.title=clean(decode(b.subarray(1),enc));
   else if(id==='TPE1')out.artist=clean(decode(b.subarray(1),enc));
   else if(id==='USLT'&&!out.lyrics){const s=endOf(b,4,enc),w=(enc===1||enc===2)?2:1;out.lyrics=decode(b.subarray(s+w),enc).replace(/\0+$/,'').trim()}
   else if(id==='APIC'&&!out.cover){const m=endOf(b,1,0);const mime=decode(b.subarray(1,m),0)||'image/jpeg';
    const s=endOf(b,m+2,enc),w=(enc===1||enc===2)?2:1,data=b.subarray(s+w);
    if(data.length>100)out.cover=new Blob([data],{type:/^image\//.test(mime)?mime:'image/jpeg'})}}
 }catch(e){}
 return out}
/* reduz a capa para 192px (JPEG) e devolve como data URL, para o catalogo ficar leve */
function thumb(blob){return new Promise(ok=>{if(!blob)return ok('');const u=URL.createObjectURL(blob),im=new Image();
 im.onload=()=>{try{const S=192,c=document.createElement('canvas');c.width=c.height=S;const x=c.getContext('2d'),m=Math.min(im.width,im.height),sx=(im.width-m)/2,sy=(im.height-m)/2;
  x.drawImage(im,sx,sy,m,m,0,0,S,S);ok(c.toDataURL('image/jpeg',.82))}catch(e){ok('')}URL.revokeObjectURL(u)};
 im.onerror=()=>{URL.revokeObjectURL(u);ok('')};im.src=u})}
function duration(file){return new Promise(ok=>{const a=new Audio(),u=URL.createObjectURL(file);let done=false;
 const fin=d=>{if(done)return;done=true;clearTimeout(tm);a.removeAttribute('src');a.load();URL.revokeObjectURL(u);ok(isFinite(d)&&d>0?d:0)};
 const tm=setTimeout(()=>fin(0),5000);a.preload='metadata';a.onloadedmetadata=()=>fin(a.duration);a.onerror=()=>fin(0);a.src=u})}
const baseOf=n=>n.replace(/\.[^.]+$/,'').trim();
function fromName(n){let b=baseOf(n).replace(/_/g,' ').replace(/^\d{1,3}\s*[-.)]\s*/,'').trim(),m=b.match(/^(.+?)\s+[-–]\s+(.+)$/);
 return m?{artist:m[1].trim(),title:m[2].trim()}:{title:b||n,artist:''}}

/* ---------- estado e tela ---------- */
let metas=[],curId=null,playing=false,urls=[],busy=false;
const L=()=>$('#mu-list');
function stat(){const n=metas.length,sz=metas.reduce((a,m)=>a+(m.size||0),0),el=$('#mu-stat');if(!el)return;
 el.textContent=n?`${n} música${n>1?'s':''} · ${fmt(sz)}`:'Nenhuma música enviada ainda';
 $('#mu-actions').hidden=!n;
 if(navigator.storage&&navigator.storage.estimate)navigator.storage.estimate().then(e=>{if(e&&e.quota&&n)el.textContent+=` · aparelho: ${fmt(e.usage||0)} de ${fmt(e.quota)} (aprox.)`}).catch(()=>{})}
function draw(){const box=L();if(!box)return;
 metas.sort(cmp);
 box.innerHTML=metas.length?metas.map(m=>`<div class="mu-it${m.id===curId?' on':''}${m.id===curId&&playing?' pl':''}" data-id="${m.id}" role="button" tabindex="0">
  <div class="mu-c${m.cover?' has':''}"${m.cover?` style="background-image:url('${m.cover}')"`:''}><svg viewBox="0 0 24 24" aria-hidden="true">${IC.note}</svg><i><s></s><s></s><s></s></i></div>
  <div class="mu-m"><b>${esc(m.title)}</b><small>${esc([m.artist,m.dur?mmss(m.dur):'',fmt(m.size),m.lyrics?'letra':''].filter(Boolean).join(' · '))}</small></div>
  <button type="button" class="mu-del" data-del="${m.id}" title="Excluir" aria-label="Excluir ${esc(m.title)}"><svg viewBox="0 0 24 24">${IC.del}</svg></button></div>`).join('')
  :'<div class="empty">Toque em "Adicionar músicas" para enviar arquivos de áudio (MP3, M4A, FLAC, OGG, WAV…). Um arquivo .lrc com o mesmo nome adiciona a letra sincronizada.</div>';
 stat()}
function mark(){const box=L();if(!box)return;box.querySelectorAll('.mu-it').forEach(e=>{const on=+e.dataset.id===curId;e.classList.toggle('on',on);e.classList.toggle('pl',on&&playing)})}
async function refresh(){try{metas=await dbAll()}catch(e){metas=[];toast('Não foi possível abrir a biblioteca de músicas',1)}draw()}

/* ---------- envio ---------- */
function prog(p){const b=$('#mu-prog');if(!b)return;b.hidden=p<0;if(p>=0)b.firstChild.style.width=Math.round(p*100)+'%'}
async function addFiles(list){
 if(busy)return toast('Aguarde o envio atual terminar',1);
 const fs=[...list],au=fs.filter(f=>AUD.test(f.name)||/^audio\//.test(f.type)),lr=fs.filter(f=>LRC.test(f.name));
 if(!au.length&&!lr.length)return toast('Escolha arquivos de áudio (MP3, M4A, FLAC, OGG, WAV…)',1);
 busy=true;let ok=0,dup=0,fail=0,lrcN=0;
 try{if(navigator.storage&&navigator.storage.persist)navigator.storage.persist().catch(()=>{})}catch(e){}
 try{
  for(let i=0;i<au.length;i++){const f=au[i];prog(i/Math.max(1,au.length+lr.length));
   if(metas.some(m=>m.name===f.name&&m.size===f.size)){dup++;continue}
   try{const tg=await readTags(f),nm=fromName(f.name),dur=await duration(f),cover=await thumb(tg.cover);
    const meta={name:f.name,base:norm(baseOf(f.name)),title:tg.title||nm.title,artist:tg.artist||nm.artist,size:f.size,type:f.type||'audio/mpeg',dur,cover,lyrics:tg.lyrics||'',added:Date.now()};
    meta.id=await dbAdd(meta,f);metas.push(meta);ok++}
   catch(e){fail++;if(e&&e.name==='QuotaExceededError'){toast('Sem espaço no aparelho para guardar mais músicas',1);break}}}
  for(let i=0;i<lr.length;i++){const f=lr[i];prog((au.length+i)/Math.max(1,au.length+lr.length));
   const b=norm(baseOf(f.name)),m=metas.find(x=>x.base===b);
   if(!m){toast('Sem música correspondente para '+f.name,1);continue}
   try{m.lyrics=(await f.text()).replace(/^﻿/,'');await dbPut(m);lrcN++}catch(e){fail++}}
 }finally{busy=false;prog(-1)}
 draw();
 const p=[];if(ok)p.push(ok+' música'+(ok>1?'s':'')+' adicionada'+(ok>1?'s':''));if(lrcN)p.push(lrcN+' letra'+(lrcN>1?'s':''));if(dup)p.push(dup+' já existia'+(dup>1?'m':''));if(fail)p.push(fail+' com erro');
 if(p.length)toast(p.join(' · '),!ok&&!lrcN);if(ok)buzz([20,40,20])}

/* ---------- tocar ---------- */
function freeUrls(){urls.forEach(u=>{try{URL.revokeObjectURL(u)}catch(e){}});urls=[]}
async function play(list,start){
 if(!window.PDPlayer)return toast('Player indisponível',1);
 list=(list||[]).filter(Boolean);if(!list.length)return;
 try{const blobs=await Promise.all(list.map(m=>dbBlob(m.id)));
  const q=[];let st=0;
  list.forEach((m,i)=>{if(!blobs[i])return;if(i===start)st=q.length;const u=URL.createObjectURL(blobs[i]);q.push({id:m.id,title:m.title,artist:m.artist,cover:m.cover||'',lyrics:m.lyrics||'',src:u,_u:u})});
  if(!q.length)return toast('Arquivo não encontrado',1);
  freeUrls();urls=q.map(x=>x._u);
  PDPlayer.setQueue(q,st,true);
  if(!PDPlayer.open)PDPlayer.show()}
 catch(e){toast('Não foi possível tocar: '+(e.message||e),1)}}
const api={
 all:async()=>{if(!metas.length)await refresh();return metas.slice().sort(cmp)},
 search:async q=>{const all=await api.all(),t=norm(q).split(/\s+/).filter(Boolean);
  return t.length?all.filter(m=>{const h=norm(m.title+' '+m.artist+' '+m.name);return t.every(x=>h.includes(x))}):all},
 play,
 ytEnabled:()=>{try{return JSON.parse(localStorage.pd_cfg||'{}').ytsearch!==false}catch(e){return true}},
 async wipe(){freeUrls();try{(await open()).close()}catch(e){}dbp=null;
  return new Promise(ok=>{try{const q=indexedDB.deleteDatabase(DB);q.onsuccess=q.onerror=q.onblocked=()=>ok()}catch(e){ok()}})}};
window.PDMusic=api;

/* ---------- eventos ---------- */
function bind(){
 const f=$('#mu-file'),root=$('#t-musica');if(!f||!root)return;
 $('#mu-add').onclick=()=>{buzz(6);f.click()};
 f.onchange=()=>{const l=[...f.files];f.value='';if(l.length)addFiles(l)};
 $('#mu-playall').onclick=()=>{buzz(8);play(metas.slice().sort(cmp),0)};
 $('#mu-shuffle').onclick=()=>{buzz(8);const a=metas.slice();for(let i=a.length-1;i>0;i--){const j=Math.random()*(i+1)|0;[a[i],a[j]]=[a[j],a[i]]}play(a,0)};
 $('#mu-clear').onclick=async()=>{if(!metas.length)return;
  const ok=window.dlg?await dlg({title:'Apagar todas as músicas?',text:'Remove os '+metas.length+' arquivos enviados deste aparelho. Não dá para desfazer.',ok:'Apagar tudo',danger:true}):confirm('Apagar todas as músicas?');
  if(!ok)return;try{await dbDel(metas.map(m=>m.id));metas=[];draw();toast('Biblioteca limpa')}catch(e){toast('Falha ao apagar',1)}};
 L().addEventListener('click',async e=>{
  const d=e.target.closest('[data-del]');
  if(d){e.stopPropagation();const id=+d.dataset.del,m=metas.find(x=>x.id===id);if(!m)return;
   const ok=window.dlg?await dlg({title:'Excluir música?',text:m.title+(m.artist?' · '+m.artist:''),ok:'Excluir',danger:true}):true;if(!ok)return;
   try{await dbDel([id]);metas=metas.filter(x=>x.id!==id);draw();buzz(8)}catch(x){toast('Falha ao excluir',1)}return}
  const it=e.target.closest('.mu-it');if(!it)return;buzz(6);
  const s=metas.slice().sort(cmp),i=s.findIndex(x=>x.id===+it.dataset.id);
  if(+it.dataset.id===curId&&window.PDPlayer){PDPlayer.toggle();return}
  play(s,i)});
 L().addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target.classList.contains('mu-it')){e.preventDefault();e.target.click()}});
 /* arrastar e soltar (computador) */
 const dz=$('#mu-drop');let dc=0;
 ['dragenter','dragover'].forEach(n=>dz.addEventListener(n,e=>{if(!e.dataTransfer||![...e.dataTransfer.types].includes('Files'))return;e.preventDefault();if(n==='dragenter')dc++;dz.classList.add('over')}));
 dz.addEventListener('dragleave',()=>{if(--dc<=0){dc=0;dz.classList.remove('over')}});
 dz.addEventListener('drop',e=>{e.preventDefault();dc=0;dz.classList.remove('over');if(e.dataTransfer&&e.dataTransfer.files.length)addFiles(e.dataTransfer.files)});
 /* acompanha o player (faixa atual e tocando/pausado) */
 addEventListener('pdplayer',e=>{const d=e.detail||{};curId=d.track&&d.track.id!=null?d.track.id:null;playing=!!d.playing;mark()});
 refresh()}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',bind);else bind();
})();
