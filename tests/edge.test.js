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
