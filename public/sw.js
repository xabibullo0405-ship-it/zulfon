// Zulfon service worker: makes the app installable and lets the shell open without internet.
// Only same-origin GET files are cached. Supabase (another origin) is never touched, so login,
// data and photos always come live from the server.
const CACHE='zulfon-shell-v1';
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',event=>{
 event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));
});
self.addEventListener('fetch',event=>{
 const request=event.request,url=new URL(request.url);
 if(request.method!=='GET'||url.origin!==self.location.origin||url.pathname==='/sw.js')return;
 if(request.mode==='navigate'){
  // Network first so a new deploy is picked up; the cached page only serves offline.
  event.respondWith(fetch(request).then(response=>{const copy=response.clone();caches.open(CACHE).then(c=>c.put('/',copy));return response}).catch(()=>caches.match('/')));
  return;
 }
 // Hashed build files never change: cache first. Everything else: refresh in the background.
 const immutable=url.pathname.startsWith('/assets/');
 event.respondWith(caches.match(request).then(cached=>{
  const network=fetch(request).then(response=>{if(response.ok){const copy=response.clone();caches.open(CACHE).then(c=>c.put(request,copy))}return response}).catch(()=>cached);
  return immutable&&cached?cached:cached||network;
 }));
});
