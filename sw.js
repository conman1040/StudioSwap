/* Studio Swap background helper. Keep this file next to index.html; it never needs changing.
   When the page is closed while something is still running, Chrome wakes this helper for a few minutes so the work can go on.
   It runs the same engine as the page, which the page leaves on this device each time it opens. */
const saved=key=>new Promise(done=>{
  const r=indexedDB.open('studioswap',1);
  r.onupgradeneeded=()=>{r.result.createObjectStore('kv');r.result.createObjectStore('c')};
  r.onerror=()=>done(null);
  r.onsuccess=()=>{const d=r.result,q=d.transaction('kv').objectStore('kv').get(key);q.onsuccess=()=>{d.close();done(q.result)};q.onerror=()=>{d.close();done(null)}};
});
let engine=null,pageIsBack=false;
async function carryOn(){
  const e=await saved('engine');if(!e||!e.src)return;
  pageIsBack=false;engine=(0,eval)(e.src)({sw:true});
  const r=await engine.background(165000);engine=null;
  if((r.state==='done'||r.state==='signin')&&self.Notification&&Notification.permission==='granted'){
    const open=(await self.clients.matchAll({type:'window'})).some(c=>c.visibilityState==='visible');
    if(!open)await self.registration.showNotification('Studio Swap',{body:r.text,tag:'ss-done'});
  }
  /* not finished: failing here makes Chrome wake this helper again later */
  if(r.state==='later'&&!pageIsBack)throw new Error('More to do');
}
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('sync',e=>{if(e.tag==='ss-job')e.waitUntil(carryOn())});
self.addEventListener('message',e=>{if(e.data&&e.data.t==='stand-down'){pageIsBack=true;if(engine&&engine.bg.stop)engine.bg.stop()}});
self.addEventListener('notificationclick',e=>{
  e.notification.close();
  e.waitUntil((async()=>{const l=await self.clients.matchAll({type:'window',includeUncontrolled:true});if(l[0])return l[0].focus();return self.clients.openWindow('./')})());
});
