// Cache only a static network-error screen. Never store user pages, API data or evidence.
const CACHE='ifs-offline-v1';
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const response=await fetch('/offline.html',{credentials:'omit',cache:'no-store'});
 if(!response.ok||response.redirected||!(await response.clone().text()).includes('ifs-offline-page'))throw Error('Offline page unavailable');
 await (await caches.open(CACHE)).put('/offline.html',response);
 await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(const name of await caches.keys())if(name.startsWith('ifs-offline-')&&name!==CACHE)await caches.delete(name);
 await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
 const r=event.request,url=new URL(r.url);
 if(r.method!=='GET'||r.mode!=='navigate'||url.origin!==self.location.origin||!['/','/index.html'].includes(url.pathname))return;
 event.respondWith(fetch(r).catch(async()=>await caches.match('/offline.html')||Response.error()));
});
