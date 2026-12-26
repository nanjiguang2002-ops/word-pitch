(async()=>{
'use strict'
const $=id=>document.getElementById(id),base=new URL('./',location.href)
const parent=new URLSearchParams(location.search).get('r')==='p',role=parent?'parent':'student',slot='pitch.085.'+role
const roleTitle=parent?'妈妈看板':'单词主场',hash=new URLSearchParams(location.hash.slice(1))
const save=(k,v)=>{try{localStorage.setItem(k,v)}catch{}}
const read=k=>{try{return localStorage.getItem(k)||''}catch{return ''}}
const key=hash.get('k')||read(slot),familiar=!!key&&read(slot)===key
const valid=u=>/^https:\/\/[a-z0-9-]+\.trycloudflare\.com$/.test(u||'')
const entry=document.querySelector('meta[name=host]').content
let url=read('pitch.route')||entry,session,sw
const path=base.pathname+'live/'+role
const info=(title,note,retry=true)=>{$('status').textContent=title;$('note').textContent=note;$('retry').hidden=!retry}
const wait=ms=>new Promise((_,reject)=>setTimeout(()=>reject(Error('timeout')),ms))
$('who').textContent=parent?'家长端':'学生端'
$('retry').onclick=()=>location.reload()
window.addEventListener('hashchange',()=>location.reload())
document.title=roleTitle
document.querySelector('meta[name="apple-mobile-web-app-title"]').content=roleTitle
const link=(rel,href)=>{const el=document.createElement('link');el.rel=rel;el.href=href;document.head.appendChild(el);return el}
const icon=new URL(role+'.png',base).href
link('apple-touch-icon',icon);link('icon',icon)
const main=new URL(parent?'?r=p':'?r=s',base)
const start=new URL(main)
if(/^[\w-]{43}$/.test(key))start.hash='k='+key
const data={id:main.href,name:roleTitle,short_name:roleTitle,start_url:start.href,scope:base.href,display:'standalone',background_color:'#08111d',theme_color:'#09111e',icons:[{src:icon,sizes:'512x512',type:'image/png',purpose:'any'}]}
link('manifest','data:application/manifest+json;charset=utf-8,'+encodeURIComponent(JSON.stringify(data)))
const failed=()=>info('链接已失效','请使用 Mac 上重新复制的专属链接。',false)
if(window.self!==window.top)return
if(!valid(url))url=entry
if(!valid(url))return info('连接暂未就绪','请稍后重试。')
async function getRoute(){
 const u=new URL('index.html',base);u.searchParams.set('address',Date.now())
 const r=await fetch(u,{cache:'no-store',credentials:'omit',redirect:'error'})
 const v=/<meta name="host" content="([^"]+)"/.exec(await r.text())?.[1]
 if(!valid(v))throw Error()
 return v
}
if(/^\d{9}$/.test(hash.get('join')||'')){
 try{url=await getRoute()}catch{}
 location.replace(url+(parent?'/parent':'/')+'#join='+hash.get('join'))
 return
}
if(!/^[\w-]{43}$/.test(key))return info('请打开专属链接','首次使用请从微信打开对应的专属链接。用 Safari 或 Chrome 添加到主屏幕后，日常点图标即可进入。',false)
async function derive(url){
 const enc=new TextEncoder(),k=await crypto.subtle.importKey('raw',enc.encode(key),{name:'HMAC',hash:'SHA-256'},false,['sign'])
 const a=await crypto.subtle.sign('HMAC',k,enc.encode('field7-v1|'+url+'|'+role))
 return {url,auth:Array.from(new Uint8Array(a),v=>v.toString(16).padStart(2,'0')).join('')}
}
async function send(p,opts={}){
 return fetch(session.url+'/_play/'+role+p,{...opts,headers:{...(opts.headers||{}),Authorization:'Bearer '+session.auth},credentials:'omit',redirect:'error',cache:'no-store',referrerPolicy:'no-referrer'})
}
async function attach(){
 if(!sw)return
 const ch=new MessageChannel()
 await Promise.race([wait(3000),new Promise(done=>{
  ch.port1.onmessage=()=>done(true)
  sw.postMessage({role,action:'connect',session},[ch.port2])
 })])
}
async function request(p,opts={}){
 const prior=session.url
 let r
 try{r=await send(p,opts);if(r.status<500&&r.status!==404&&r.status!==403&&r.status!==401)return r}catch{}
 if(!navigator.onLine)throw Error()
 const fresh=await getRoute()
 if(fresh===prior){if(r)return r;throw Error()}
 session=await derive(fresh)
 const check=await send('/access')
 if(!check.ok)return check
 save('pitch.route',fresh)
 await attach()
 return p==='/access'?check:send(p,opts)
}
function forget(){
 sw?.postMessage({role,action:'forget'})
 if(read(slot)===key)localStorage.removeItem(slot)
}
function cancel(){
 forget()
 location.replace(main.href)
}
function script(name){return new Promise((ok,bad)=>{
 const s=document.createElement('script');s.src=path+'/'+name
 s.onload=ok;s.onerror=bad;document.head.append(s)
})}
async function direct(){
 const r=await request('/open',{method:'POST'})
 if(!r.ok)throw Error()
 const {once}=await r.json()
 if(!/^[\w-]{43}$/.test(once))throw Error()
 location.replace(session.url+'/_open#'+once)
}
async function install(){
 if(!navigator.serviceWorker)throw Error()
 const api=navigator.serviceWorker
 api.addEventListener('message',e=>{if(e.data?.action==='request')e.ports[0]?.postMessage(e.data.role===role?session:null)})
 await api.register(new URL('pitch-sw.js',base).href,{scope:base.pathname,updateViaCache:'none'})
 await api.ready
 if(!api.controller)await new Promise(ok=>api.addEventListener('controllerchange',ok,{once:true}))
 sw=api.controller
 await attach()
}
try{
 session=await derive(url)
 let checked
 try{
  checked=await Promise.race([request('/access'),wait(familiar?3600:12000)])
 }catch{if(!familiar)throw Error()}
 if(checked?.status===401){forget();failed();return}
 if(checked?.ok){save(slot,key);save('pitch.route',session.url)}
 else if(!familiar)throw Error()
 try{await Promise.race([install(),wait(6500)])}catch{await direct();return}
 window.pitch={role,path,api:request,cancel}
 const sheet=link('stylesheet',path+'/style.css')
 await Promise.all([new Promise((ok,bad)=>{sheet.onload=ok;sheet.onerror=bad}),script('words.js'),fetch(path+'/scan.js')])
 $('boot-style').remove()
 await script('app.js')
 window.addEventListener('online',()=>request('/access').then(r=>{if(r.status===401)cancel()}).catch(()=>{}))
}catch{
 if(!$('status'))return
 info('暂时连不上词本','请稍后重新打开原来的链接。电脑刚重启时，地址更新可能需要几分钟。')
}
})()
