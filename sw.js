const CACHE='lenguas-biblicas-shell-v1';
const CORE=['./','./index.html','./semana.html','./styles.css','./style.css','./app.js','./semana.js','./supabase-client.js','./icon-lenguas.svg','./manifest.webmanifest'];
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(c=>c.addAll(CORE.filter(Boolean).map(x=>new Request(x,{cache:'reload'}))).catch(()=>{}))));
self.addEventListener('activate',event=>event.waitUntil((async()=>{const keys=await caches.keys();await Promise.all(keys.filter(k=>k.startsWith('lenguas-biblicas-')&&k!==CACHE).map(k=>caches.delete(k)));await self.clients.claim();})()));
self.addEventListener('message',event=>{if(event.data?.type==='SKIP_WAITING')self.skipWaiting();});
self.addEventListener('fetch',event=>{
 const req=event.request,url=new URL(req.url);
 if(req.method!=='GET'||url.origin!==self.location.origin)return;
 if(req.mode==='navigate'){event.respondWith((async()=>{try{const fresh=await fetch(req);const c=await caches.open(CACHE);c.put(req,fresh.clone());return fresh;}catch(_){return (await caches.match(req))||(await caches.match('./index.html'));}})());return;}
 event.respondWith((async()=>{const cached=await caches.match(req);const network=fetch(req).then(res=>{if(res.ok){const copy=res.clone();caches.open(CACHE).then(c=>c.put(req,copy));}return res;}).catch(()=>cached);return cached||network;})());
});