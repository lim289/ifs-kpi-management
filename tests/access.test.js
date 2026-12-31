import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {createWorker} from '../worker/backend.js';

test('anonymous shell has no catalog, reports, file, backup or administrative API access',async()=>{
 const origin='https://example.test',worker=createWorker({'/index.html':{content:'shell',type:'text/html'}},{});
 const env={DB:{},OWNER_EMAIL:'admin@example.test'};
 for(const path of ['state','revision','backup/list','backup/evidence','evidence/private','backup/download/file','mutate','upload','qa','init','activate','backup/restore','backup/create','drive/config','drive/health','drive/start','backup/drill']){
  const method=/^(state|revision|backup\/list|backup\/evidence|evidence\/|backup\/download)/.test(path)?'GET':'POST';
  const r=await worker.fetch(new Request(origin+'/api/'+path,{method,headers:{Origin:origin}}),env);
  assert.ok([401,403].includes(r.status),path+' '+r.status);
  assert.equal(r.headers.get('Cache-Control'),'no-store');
 }
 for(const path of ['/catalog.private.json','/catalog-lock.json','/worker/backend.js','/web/catalog.private.json']){
  assert.equal((await worker.fetch(new Request(origin+path),env)).status,404);
 }
});
test('offline shell intercepts only start-page navigation',()=>{
 const handlers={},self={location:{origin:'https://example.test'},addEventListener:(k,f)=>handlers[k]=f};
 vm.runInNewContext(readFileSync('web/sw.js','utf8'),{self,URL,fetch:()=>Promise.resolve('network')});
 for(const url of ['/api/state','/api/evidence/file','/api/login','/signin-with-chatgpt','https://another.test/','/','/index.html']){
  let intercepted=false;
  handlers.fetch({request:{url:new URL(url,self.location.origin).href,method:'GET',mode:'navigate'},respondWith:()=>{intercepted=true}});
  assert.equal(intercepted,['/','/index.html'].includes(url));
 }
});
