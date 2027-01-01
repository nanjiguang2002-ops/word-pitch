const V='pitch-085a',root=new URL(self.registration.scope)
const cacheName=r=>V+'-'+r
const shell=['index.html','launch.js','student.png','parent.png']
const channels=new Map()
self.addEventListener('install',e=>e.waitUntil((async()=>{
 const cache=await caches.open(V)
 await cache.addAll(shell.map(p=>new URL(p,root).href))
 await self.skipWaiting()
})()))
const release='20270101-1'
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 const open=await self.clients.matchAll({type:'window',includeUncontrolled:true})
 await self.clients.claim()
 for(const client of open){
  if(!client.url.startsWith(root.href))continue
  const role=new URL(client.url).searchParams.get('r')==='p'?'parent':'student'
  const c=await caches.open(cacheName(role))
  const old=await c.match(new URL('live/'+role+'/app.js',root).href)
  if(old&&old.headers.get('X-Pitch-Release')!==release){const next=new URL(client.url);next.searchParams.set('refreshApp',release);client.navigate(next.href).catch(()=>{})}
 }
})()))
function channel(role,owner){
 if(channels.has(role))return Promise.resolve(channels.get(role))
 return (async()=>{
  const clients=await self.clients.matchAll({type:'window'})
  const client=clients.find(c=>c.id===owner)||clients.find(c=>c.url.startsWith(root.href)&&((new URL(c.url).searchParams.get('r')==='p')===(role==='parent')))
  if(!client)throw Error()
  const ch=new MessageChannel()
  return new Promise((resolve,reject)=>{
   const t=setTimeout(reject,3500)
   ch.port1.onmessage=e=>{clearTimeout(t);if(!e.data)return reject();channels.set(role,e.data);resolve(e.data)}
   client.postMessage({action:'request',role},[ch.port2])
  })
 })()
}
async function load(role,p,owner){
 const session=await channel(role,owner)
 const c=await caches.open(cacheName(role))
 const key=new URL('live/'+role+p,root).href
 const saved=await c.match(key)
 if(saved&&(p!=="/app.js"||saved.headers.get("X-Pitch-Release")===release))return saved
 let r
 try{r=await fetch(session.url+'/_play/'+role+p,{headers:{Authorization:'Bearer '+session.auth},credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer'})}
 catch(err){if(saved)return saved;throw err}
 if(r.status>=500&&saved)return saved
 if(!r.ok)return new Response('',{status:r.status})
 const out=new Response(await r.arrayBuffer(),{headers:{'Content-Type':r.headers.get('Content-Type'),'Cache-Control':'private,no-store','X-Content-Type-Options':'nosniff','X-Pitch-Release':release}})
 try{await c.put(key,out.clone())}catch{}
 return out
}
self.addEventListener('message',e=>{
 const {role,action,session,files}=e.data||{}
 if(!['parent','student'].includes(role)||!e.source?.url.startsWith(root.href))return
 if(action==='connect'){
  channels.set(role,session);e.ports[0]?.postMessage(true)
 }else if(action==='forget'){
  channels.delete(role);e.waitUntil(caches.delete(cacheName(role)))
 }else if(Array.isArray(files)){
  const list=files.filter(s=>/^[a-f0-9]{18}$/.test(s)).slice(0,50)
  async function task(){while(list.length)try{await load(role,'/voice/'+list.shift()+'.mp3',e.source.id)}catch{return}}
  e.waitUntil(Promise.all([task(),task()]))
 }
})
self.addEventListener('fetch',e=>{
 const req=e.request,u=new URL(req.url)
 if(req.method!=='GET'||u.origin!==root.origin||!u.pathname.startsWith(root.pathname))return
 const file=u.pathname.slice(root.pathname.length)||'index.html'
 if(shell.includes(file)&&!u.searchParams.has('address')){
  e.respondWith((async()=>{
   const key=new URL(file,root).href,cache=await caches.open(V),old=await cache.match(key)
   if(old)return old
   return fetch(req)
  })())
  return
 }
 const m=/^live\/(student|parent)(\/(?:voice\/[a-f0-9]{18}\.mp3|ocr\/[a-z0-9.-]+|(?:app|scan|words|extra)\.js|style\.css|sources\.txt))$/.exec(file)
 if(!m)return
 e.respondWith((async()=>{
  try{
   const r=await load(m[1],m[2],e.clientId)
   const range=/^bytes=(\d+)-(\d*)$/.exec(req.headers.get('Range')||'')
   if(!range||!r.ok||!file.endsWith('.mp3'))return r
   const a=await r.arrayBuffer(),from=Number(range[1]),to=range[2]?Math.min(Number(range[2]),a.byteLength-1):a.byteLength-1
   if(from>to)return new Response(null,{status:416})
   return new Response(a.slice(from,to+1),{status:206,headers:{'Content-Range':'bytes '+from+'-'+to+'/'+a.byteLength,'Accept-Ranges':'bytes','Content-Type':'audio/mpeg','Content-Length':String(to-from+1)}})
  }catch{return new Response('',{status:503})}
 })())
})
