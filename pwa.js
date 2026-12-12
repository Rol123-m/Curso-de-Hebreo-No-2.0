(()=>{'use strict';
let deferred=null,reg=null,reloading=false;
const $=(s,r=document)=>r.querySelector(s);
function makeButton(id,label,cls){let b=document.createElement('button');b.id=id;b.type='button';b.className=cls;b.textContent=label;return b;}
function mount(){
 if($('#vps-pwa-tools'))return;
 const host=$('.user-actions')||$('.login-header')||$('.footer-info')||document.body;
 const wrap=document.createElement('div');wrap.id='vps-pwa-tools';wrap.className='vps-pwa-tools';
 const install=makeButton('vps-install-app','＋ Instalar aplicación','vps-pwa-btn');
 const update=makeButton('vps-update-app','↻ Buscar actualizaciones','vps-pwa-btn vps-pwa-secondary');
 const status=document.createElement('span');status.className='vps-pwa-status';status.setAttribute('aria-live','polite');
 install.hidden=false;wrap.append(install,update,status);host.prepend(wrap);
 install.addEventListener('click',async()=>{if(!deferred){status.textContent='Para instalar: usa “Añadir a pantalla de inicio” en el menú del navegador.';return;}deferred.prompt();const choice=await deferred.userChoice;status.textContent=choice?.outcome==='accepted'?'Aplicación instalada.':'Puedes instalarla cuando quieras.';deferred=null;install.hidden=true;});
 update.addEventListener('click',async()=>{update.disabled=true;status.textContent='Comprobando…';try{if(reg){await reg.update();if(reg.waiting){status.textContent='Actualización lista.';reg.waiting.postMessage({type:'SKIP_WAITING'});}else status.textContent='Ya tienes la versión más reciente.';}else status.textContent='Actualización automática activada.';}catch(e){status.textContent='No se pudo comprobar ahora. Inténtalo más tarde.';}finally{update.disabled=false;}});
}
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();deferred=e;mount();const b=$('#vps-install-app');if(b)b.hidden=false;});
window.addEventListener('appinstalled',()=>{deferred=null;const b=$('#vps-install-app');if(b)b.hidden=true;const s=$('.vps-pwa-status');if(s)s.textContent='Instalación completada.';});
if('serviceWorker'in navigator){window.addEventListener('load',async()=>{try{reg=await navigator.serviceWorker.register('./sw.js');if(reg.waiting){mount();const s=$('.vps-pwa-status');if(s)s.textContent='Hay una actualización lista.';}reg.addEventListener('updatefound',()=>{const w=reg.installing;if(!w)return;w.addEventListener('statechange',()=>{if(w.state==='installed'&&navigator.serviceWorker.controller){mount();const s=$('.vps-pwa-status');if(s)s.textContent='Nueva versión disponible. Pulsa “Buscar actualizaciones”.';}});});mount();}catch(e){console.warn('PWA no disponible:',e);}});navigator.serviceWorker.addEventListener('controllerchange',()=>{if(!reloading){reloading=true;location.reload();}});}
document.addEventListener('DOMContentLoaded',mount);new MutationObserver(mount).observe(document.documentElement,{childList:true,subtree:true});
})();