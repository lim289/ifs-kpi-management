import test from 'node:test'
import assert from 'node:assert/strict'
import {gateway} from '../cloudflare/worker.js'
const site='https://unit.example.test'
const backend='https://source.example.test'
test('edge fails closed without config or on redirect and rejects off-site forms',async()=>{
 const req=new Request(site+'/api/session')
 const never=()=>{throw Error('unexpected upstream call')}
 for(const origin of [undefined,site,'http://source.example.test',backend+'/invalid'])
  assert.equal((await gateway(req,origin,never)).status,503)
 assert.equal((await gateway(req,backend,async()=>Response.redirect(backend+'/auth'))).status,502)
 assert.equal((await gateway(req,backend,async()=>new Response('Sign in',{headers:{'Content-Type':'text/html'}}))).status,502)
 for(const origin of ['https://elsewhere.test','null','']){
  const post=new Request(site+'/api/login',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:'{}'})
  assert.equal((await gateway(post,backend,never)).status,403)
 }
})
test('manifest and offline assets work without forwarding browser cookies',async()=>{
 for(const path of ['/','/index.html','/sw.js','/app.webmanifest','/offline.html','/icon-192.png','/icon-512.png','/app.js','/model.js','/styles.css']){
  const r=await gateway(new Request(site+path,{headers:{Cookie:'other=fixture'}}),backend,async(url,opts)=>{
   assert.equal(url,backend+path)
   assert.equal(opts.headers.has('Cookie'),false)
   return new Response('fixture',{headers:{'Set-Cookie':'other=fixture','Content-Type':'text/plain'}})
  })
  assert.equal(r.status,200)
  assert.equal(r.headers.has('Set-Cookie'),false)
  assert.match(r.headers.get('cache-control'),/no-store/)
 }
})

test('loopback disconnect during multipart transfer and after storage, then replay one file ID',async()=>{
 const {createServer}=await import('node:http')
 const {once}=await import('node:events')
 const stored=new Map(),id=crypto.randomUUID(),bytes=new Uint8Array(1024*1024).fill(71)
 let attempt=0,partial=0
 const server=createServer(async(req,res)=>{
  req.on('error',()=>{})
  if(++attempt===1){
   req.once('data',chunk=>{partial=chunk.length;req.socket.destroy()})
   return
  }
  const chunks=[]
  for await(const part of req)chunks.push(part)
  const form=await new Response(Buffer.concat(chunks),{headers:{'Content-Type':req.headers['content-type']}}).formData()
  const key=form.get('id')
  if(!stored.has(key))stored.set(key,new Uint8Array(await form.get('file').arrayBuffer()))
  if(attempt===2){req.socket.destroy();return}
  res.writeHead(200,{'Content-Type':'application/json'})
  res.end(JSON.stringify({id:key}))
 })
 server.listen(0,'127.0.0.1')
 await once(server,'listening')
 try{
  const send=(_,opts)=>fetch('http://127.0.0.1:'+server.address().port+'/api/upload',{...opts,duplex:'half'})
  const submit=()=>{
   const body=new FormData()
   body.append('id',id);body.append('file',new File([bytes],'test.bin'))
   return gateway(new Request(site+'/api/upload',{method:'POST',headers:{Origin:site},body}),backend,send)
  }
  assert.equal((await submit()).status,502)
  assert(partial>0&&partial<bytes.length);assert.equal(stored.size,0)
  assert.equal((await submit()).status,502);assert.equal(stored.size,1)
  const last=await submit()
  assert.equal(last.status,200);assert.equal((await last.json()).id,id)
  assert.equal(attempt,3);assert.equal(stored.size,1);assert.deepEqual(stored.get(id),bytes)
 }finally{server.closeAllConnections();server.close()}
})

test('gateway retains only supported lifetimes, including opt-in and logout',async()=>{
 for(const [input,expected] of [[43200,43200],[2592000,2592000],[9000000,43200]]){
  const response=await gateway(new Request(site+'/api/login',{method:'POST',headers:{Origin:site,'Content-Type':'application/json'},body:'{}'}),backend,async()=>Response.json({ok:true},{headers:{'Set-Cookie':'ifs_session='+'x'.repeat(43)+'; Path=/; Max-Age='+input}}));
  assert.equal(response.headers.get('Set-Cookie'),'ifs_session='+'x'.repeat(43)+'; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age='+expected);
 }
 const session=await gateway(new Request(site+'/api/session'),backend,async()=>Response.json({},{headers:{'X-IFS-Session-Days':'30'}}));
 assert.equal(session.headers.get('X-IFS-Session-Days'),'30');
 const out=await gateway(new Request(site+'/api/logout',{method:'POST',headers:{Origin:site,'Content-Type':'application/json'},body:'{}'}),backend,async()=>Response.json({ok:true}));
 assert.match(out.headers.get('Set-Cookie'),/Max-Age=0$/);
});
