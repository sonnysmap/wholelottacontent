const V='wlc-aa08c99a47';const FILES=["./", "index.html", "style.css", "app.js", "look.js", "ig.js", "yt.js", "tt.js", "clip.js", "mgr.js", "home.js", "config.js", "vendor.js", "seed.js", "lock.js", "vault.js", "manifest.webmanifest", "icon-192.png", "icon-512.png", "icon-maskable.png", "apple-touch-icon.png", "wlc-mask.png", "logo.jpg", "wall.jpg", "ig-mask.png", "yt-mask.png", "home-mask.png", "grain.png", "fonts/figtree.woff2", "fonts/narrow.woff2", "fonts/vt323.woff2"];
self.addEventListener('install',e=>{e.waitUntil(caches.open(V).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==V).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{const r=e.request;if(r.method!=='GET'||new URL(r.url).origin!==location.origin||r.url.endsWith('.mp4'))return;
 e.respondWith(caches.open(V).then(async c=>{const hit=await c.match(r,{ignoreSearch:true})||(r.mode==='navigate'?await c.match('index.html'):null);
  const net=fetch(r).then(res=>{if(res.ok)c.put(r,res.clone());return res}).catch(()=>null);
  return hit||await net||new Response('Offline',{status:503})}))});
