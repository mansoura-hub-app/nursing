const V="hub-v15";
const SHELL=["./","index.html","app.js","style.css","config.js","supabase.js","manifest.webmanifest","logo.js"];
self.addEventListener("install",e=>{e.waitUntil(caches.open(V).then(c=>c.addAll(SHELL)));self.skipWaiting()});
self.addEventListener("activate",e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==V).map(x=>caches.delete(x)))));self.clients.claim()});
self.addEventListener("fetch",e=>{
  const u=new URL(e.request.url);
  if(e.request.method!=="GET"||u.origin!==location.origin)return;
  e.respondWith(fetch(e.request).then(r=>{const c=r.clone();caches.open(V).then(x=>x.put(e.request,c));return r}).catch(()=>caches.match(e.request)));
});
self.addEventListener("push",e=>{let d={};try{d=e.data.json()}catch(_){d={title:"Nursing",body:e.data?e.data.text():""}}
  e.waitUntil(self.registration.showNotification(d.title||"Nursing",{body:d.body||"",tag:d.tag||undefined,dir:"rtl",lang:"ar",data:{url:d.url||"./"}}))});
self.addEventListener("notificationclick",e=>{e.notification.close();const u=new URL((e.notification.data&&e.notification.data.url)||"./",self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({type:"window",includeUncontrolled:true}).then(l=>{for(const c of l){if(c.url.startsWith(self.registration.scope)&&"focus"in c)return c.focus()}return self.clients.openWindow(u)}))});
