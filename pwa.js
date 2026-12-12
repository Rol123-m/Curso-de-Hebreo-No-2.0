(()=>{'use strict';
let deferred=null,registration=null,reloading=false,observer=null;
const $=(s,r=document)=>r.querySelector(s);
function ensureUI(){
 const top=$('.gp-top');
 if(!top)return;
 let actions=$('#gp-pwa-actions');
 if(!actions){actions=document.createElement('div');actions.id='gp-pwa-actions';actions.className='gp-pwa-actions';actions.innerHTML='<button type="button" id="gp-install-app" class="gp-pwa-install" hidden><span aria-hidden="true">⇩</span> Instalar aplicación</button><button type="button" id="gp-update-app" class="gp-pwa-update" hidden>Actualizar</button>';top.append(actions);}
 const install=$('#gp-install-app'),update=$('#gp-update-app');
 if(install&&!install.dataset.bound){install.dataset.bound='1';install.addEventListener('click',async()=>{if(deferred){deferred.prompt();const result=await deferred.userChoice;if(result?.outcome==='accepted')install.hidden=true;deferred=null;return;}const ios=/iphone|ipad|ipod/i.test(navigator.userAgent);alert(ios?'Para instalar: pulsa Compartir en Safari y selecciona «Añadir a pantalla de inicio».':'Para instalar: abre el menú del navegador y elige «Instalar aplicación» o «Añadir a pantalla de inicio».');});}
 if(update&&!update.dataset.bound){update.dataset.bound='1';update.addEventListener('click',async()=>{try{if(!registration){registration=await navigator.serviceWorker?.getRegistration('./');}if(registration){await registration.update();if(registration.waiting){registration.waiting.postMessage({type:'SKIP_WAITING'});update.textContent='Aplicando actualización…';}else{update.textContent='Ya está actualizado';setTimeout(()=>{if(update.isConnected)update.textContent='Actualizar';},2200);}}}catch(e){update.textContent='Reintentar actualización';}});}
 if(install&&!window.matchMedia('(display-mode: standalone)').matches&&navigator.standalone!==true)install.hidden=false;
 if(update&&registration?.waiting&&navigator.serviceWorker.controller)update.hidden=false;
}
function showUpdate(){const b=$('#gp-update-app');if(b){b.hidden=false;b.textContent='Nueva versión · Actualizar';}}
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();deferred=e;ensureUI();const b=$('#gp-install-app');if(b)b.hidden=false;});
window.addEventListener('appinstalled',()=>{deferred=null;const b=$('#gp-install-app');if(b)b.hidden=true;});
window.addEventListener('online',()=>document.body.classList.remove('gp-offline'));
window.addEventListener('offline',()=>document.body.classList.add('gp-offline'));
if(!navigator.onLine)document.body.classList.add('gp-offline');
if('serviceWorker'in navigator){window.addEventListener('load',async()=>{try{registration=await navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'});ensureUI();if(registration.waiting&&navigator.serviceWorker.controller)showUpdate();registration.addEventListener('updatefound',()=>{const worker=registration.installing;if(!worker)return;worker.addEventListener('statechange',()=>{if(worker.state==='installed'&&navigator.serviceWorker.controller)showUpdate();});});await registration.update().catch(()=>{});setInterval(()=>registration?.update().catch(()=>{}),30*60*1000);}catch(e){console.warn('PWA:',e);}});navigator.serviceWorker.addEventListener('controllerchange',()=>{if(!reloading&&navigator.serviceWorker.controller){reloading=true;location.reload();}});}
if('MutationObserver'in window){observer=new MutationObserver(()=>ensureUI());observer.observe(document.documentElement,{childList:true,subtree:true});}
document.addEventListener('DOMContentLoaded',ensureUI);ensureUI();
})();