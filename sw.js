/* Studio Swap background helper (7.4). Keep this file next to index.html.
   It does two things: it makes sure the newest index.html is the one that opens, and it carries on with work while the page is away.
   When the page is hidden, asleep or closed while something is still running, Chrome wakes this helper so the work can go on.
   It runs the same engine as the page, which the page leaves on this device each time it opens.
   Each turn lasts just under three minutes. While the Studio Swap tab still exists (even asleep in the background) the helper books its own next turn,
   so it keeps going until the job is done. Once the tab is closed Chrome allows only a few more turns. */
const TURN=150000,MOST=400;
const saved=key=>new Promise(done=>{
  const r=indexedDB.open('studioswap',1);
  r.onupgradeneeded=()=>{r.result.createObjectStore('kv');r.result.createObjectStore('c')};
  r.onerror=()=>done(null);
  r.onsuccess=()=>{const d=r.result,q=d.transaction('kv').objectStore('kv').get(key);q.onsuccess=()=>{d.close();done(q.result)};q.onerror=()=>{d.close();done(null)}};
});
let engine=null,pageIsBack=false,told=0,top=0;
const windows=()=>self.clients.matchAll({type:'window',includeUncontrolled:true});
const onScreen=async()=>(await windows()).some(c=>c.visibilityState==='visible');
const notify=async(body,tag)=>{try{if(self.Notification&&Notification.permission==='granted'&&!(await onScreen()))await self.registration.showNotification('Studio Swap',{body,tag:tag||'ss-done'})}catch(e){}};
/* the page shows how far the helper has got, whenever it is awake to see it */
const progress=(f,t,h)=>{if(f>top)top=f;const now=Date.now();if(now-told<900)return;told=now;windows().then(l=>l.forEach(c=>c.postMessage({t:'prog',f,x:t||'',h:h||''}))).catch(()=>{})};
async function carryOn(ev){
  /* While the page is working, the helper simply waits in line behind it: the moment the page is closed or put to sleep, it is already there to carry on. */
  pageIsBack=false;top=0;const e=await saved('engine');if(!e||!e.src||pageIsBack)return;
  engine=(0,eval)(e.src)({sw:true,hook:{progress}});
  let r;try{r=await engine.background(TURN)}finally{engine=null}
  if(r.state==='done'||r.state==='signin')return notify(r.text);
  if(r.state==='idle'||pageIsBack)return;
  /* More to do, or still waiting for the page to let go. The tag remembers the turn number, how far the last turn got, and how many turns went by without getting further. */
  const was=String(ev&&ev.tag||'').split('-'),n=(+was[2]||0)+1,before=+was[3]||0,now=r.state==='wait'?before:Math.round(top*1e4),stuck=r.state==='wait'?+was[4]||0:now>before?0:(+was[4]||0)+1;
  /* With the tab still there, the next turn can be booked from here and starts right away. */
  if(r.state!=='trouble'&&n<MOST&&stuck<3){try{await self.registration.sync.register('ss-job-'+n+'-'+now+'-'+stuck);return}catch(x){}}
  /* The tab is gone, something went wrong, or the turns are too short for this job: failing here makes Chrome try again later, a couple of times at most. */
  if(!ev||ev.lastChance||n>=MOST||stuck>=3)return notify('Paused part way. Open Studio Swap and it carries on where it was.','ss-wait');
  throw new Error('More to do');
}
self.addEventListener('install',()=>self.skipWaiting());
/* A new helper has arrived, so the site was updated. Pages still open on an older copy are reloaded, unless something is running in them. Newer pages answer with their version; the older ones don't know the question. */
const ask=c=>new Promise(done=>{const m=new MessageChannel(),t=setTimeout(()=>done(null),4000);m.port1.onmessage=e=>{clearTimeout(t);done(e.data&&e.data.v||null)};try{c.postMessage({t:'who'},[m.port2])}catch(x){clearTimeout(t);done(null)}});
async function freshPages(){
  for(const c of await windows()){
    if(/[?&](code|error|state|oauth_token|oauth_verifier|denied)=/.test(c.url)||await ask(c))continue;
    const j=await saved('job');if(j&&j.state==='run')return;
    c.navigate(c.url).catch(()=>{});
  }
}
/* The reload goes through this helper, which can't answer before its start is over. So the start must not wait for the reload. */
self.addEventListener('activate',e=>{const on=self.clients.claim();e.waitUntil(on);on.then(freshPages).catch(()=>{})});
/* Opening the page always asks the site first, so an old copy kept by the browser can't linger. Without a connection the kept copy is used. */
self.addEventListener('fetch',e=>{
  const r=e.request;if(r.mode!=='navigate'||r.method!=='GET'||new URL(r.url).origin!==self.location.origin)return;
  e.respondWith(fetch(r.url,{cache:'no-cache'}).then(x=>x.redirected?Response.redirect(x.url):x).catch(()=>fetch(r.url,{cache:'force-cache'})));
});
self.addEventListener('sync',e=>{if(/^ss-job/.test(e.tag))e.waitUntil(carryOn(e))});
self.addEventListener('message',e=>{if(e.data&&e.data.t==='stand-down'){pageIsBack=true;if(engine&&engine.bg.stop)engine.bg.stop()}});
self.addEventListener('notificationclick',e=>{
  e.notification.close();
  e.waitUntil((async()=>{const l=await windows();if(l[0])return l[0].focus();return self.clients.openWindow('./')})());
});
