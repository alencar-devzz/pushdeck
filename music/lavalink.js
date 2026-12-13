/* Pushdeck Lavalink: cliente de busca (REST v4) para o player.
   ============ CONFIGURAÇÃO ============
   Já vem com um servidor Lavalink v4 público. Adicione o(s) seu(s) abaixo se quiser. Se houver mais de um, o app tenta na ordem até um responder.
   - host:     endereço do servidor, sem http:// (ex.: 'lavalink.meudominio.com')
   - port:     porta (443 para https, 80 para http, ou a do seu servidor, ex.: 2333)
   - secure:   true = https | false = http
   - password: a senha do application.yml do Lavalink (lavalink.server.password)
   O servidor precisa ter o plugin youtube-source (já vem nas versões atuais do Lavalink v4).
   Nota: o Lavalink só ENCONTRA as músicas (busca e informações); o áudio toca pelo player do YouTube dentro do app,
   porque o Lavalink envia áudio apenas para o Discord, não para navegadores.
   Dentro do APK a busca vai pelo HTTP nativo (sem CORS). No navegador/PWA o servidor precisa liberar CORS e usar https. */
(function(){
'use strict';
const CONFIG=window.PD_LAVALINK=Object.assign({
 nodes:[
  /* servidor público gratuito (lista AjieDev/Free-Lavalink); pode ficar fora do ar ou lento a qualquer hora */
  {host:'lavalinkv4.serenetia.com',port:443,secure:true,password:'https://dsc.gg/ajidevserver'}
  /* para usar o seu próprio, adicione outro nó aqui (o app tenta na ordem):
  ,{host:'COLOQUE-SEU-HOST-AQUI',port:443,secure:true,password:'sua-senha'} */
 ],
 source:'ytsearch',   /* 'ytsearch' (YouTube) ou 'ytmsearch' (YouTube Music) */
 limit:15,            /* máximo de resultados */
 timeout:9000         /* ms por servidor */
},window.PD_LAVALINK||{});

const nodes=()=>(CONFIG.nodes||[]).filter(n=>n&&n.host&&!/^COLOQUE/i.test(n.host));
const native=()=>{try{return !!(window.Capacitor&&Capacitor.isNativePlatform&&Capacitor.isNativePlatform())}catch(e){return false}};
const YT_ID=/^[\w-]{11}$/;

async function get(n,path){
 const url=(n.secure?'https':'http')+'://'+n.host+(n.port?':'+n.port:'')+path,headers={Authorization:String(n.password||'')};
 if(native()){const H=window.Capacitor.Plugins&&window.Capacitor.Plugins.CapacitorHttp;
  if(H){const r=await H.request({url,method:'GET',headers,connectTimeout:CONFIG.timeout,readTimeout:CONFIG.timeout});
   if(r.status===401)throw new Error('Senha do Lavalink recusada');if(r.status>=400)throw new Error('Lavalink respondeu '+r.status);
   return typeof r.data==='string'?JSON.parse(r.data):r.data}}
 const c=new AbortController(),t=setTimeout(()=>c.abort(),CONFIG.timeout);
 try{const r=await fetch(url,{headers,signal:c.signal,cache:'no-store'});
  if(r.status===401)throw new Error('Senha do Lavalink recusada');if(!r.ok)throw new Error('Lavalink respondeu '+r.status);return await r.json()}
 catch(e){if(e.name==='AbortError')throw new Error('Lavalink demorou demais');throw e}
 finally{clearTimeout(t)}}

function conv(t){const i=(t&&t.info)||{};if(!/youtube/i.test(i.sourceName||'')||!YT_ID.test(i.identifier||''))return null;
 return {id:i.identifier,title:i.title||'Sem título',artist:i.author||'',cover:i.artworkUrl||('https://i.ytimg.com/vi/'+i.identifier+'/mqdefault.jpg'),dur:i.isStream?0:Math.round((i.length||0)/1000),uri:i.uri||''}}

/* busca por texto ou cola de link do YouTube; devolve [{id,title,artist,cover,dur}] */
async function search(q){
 q=String(q||'').trim();if(!q)return [];
 const list=nodes();if(!list.length)throw new Error('Configure o servidor Lavalink em music/lavalink.js');
 const id=/^https?:\/\//i.test(q)?q:(CONFIG.source||'ytsearch')+':'+q;
 let err;
 for(const n of list){
  try{const j=await get(n,'/v4/loadtracks?identifier='+encodeURIComponent(id)),d=j&&j.data;
   if(!j)throw new Error('Resposta vazia');
   if(j.loadType==='error')throw new Error((d&&d.message)||'Falha na busca');
   let a=j.loadType==='track'?[d]:j.loadType==='playlist'?(d.tracks||[]):j.loadType==='search'?d:[];
   return (a||[]).map(conv).filter(Boolean).slice(0,CONFIG.limit||15)}
  catch(e){err=e}}
 throw new Error(err&&err.message==='Failed to fetch'?'Não foi possível falar com o Lavalink (rede/CORS)':(err&&err.message)||'Falha na busca')}
window.PDLavalink={ok:()=>nodes().length>0,search,config:CONFIG};
})();
