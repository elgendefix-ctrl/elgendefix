const CACHE_NAME='elgendefix-pwa-v2';
const CORE=['./','./index.html','./manifest.json','./icon.svg','./styles.css'];
self.addEventListener('install',event=>{event.waitUntil(caches.open(CACHE_NAME).then(cache=>cache.addAll(CORE)).then(()=>self.skipWaiting()));});
self.addEventListener('activate',event=>{event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key!==CACHE_NAME).map(key=>caches.delete(key)))).then(()=>self.clients.claim()));});
self.addEventListener('fetch',event=>{
 const req=event.request;
 if(req.method!=='GET'||new URL(req.url).origin!==self.location.origin)return;
 event.respondWith(fetch(req).then(response=>{
  if(response&&response.ok){const copy=response.clone();caches.open(CACHE_NAME).then(cache=>cache.put(req,copy));}
  return response;
 }).catch(()=>caches.match(req).then(cached=>cached||caches.match('./index.html'))));
});
self.addEventListener('push',event=>{
 let data={title:'ELGANDE T FIX',body:'لديك إشعار جديد',link:'index.html'};
 try{if(event.data)data={...data,...event.data.json()};}catch(_e){if(event.data)data.body=event.data.text();}
 event.waitUntil(self.registration.showNotification(data.title,{
  body:data.body,icon:'./icon.svg',badge:'./icon.svg',tag:data.id||'elgendefix-notification',
  data:{link:data.link||'index.html'},dir:'rtl',lang:'ar',renotify:false
 }));
});
self.addEventListener('notificationclick',event=>{
 event.notification.close();
 const link=event.notification.data?.link||'index.html';
 const target=new URL(link,self.location.origin).href;
 event.waitUntil(clients.matchAll({type:'window',includeUncontrolled:true}).then(list=>{
  for(const client of list){if(client.url.startsWith(self.location.origin)&&'focus'in client){client.navigate(target);return client.focus();}}
  return clients.openWindow(target);
 }));
});