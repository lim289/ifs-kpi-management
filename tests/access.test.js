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
test('install prompt survives a remount, offline and exit warnings reflect actual state',()=>{
 const src=readFileSync('web/app.js','utf8'),handlers={},status={};
 let button={},prevented=0;
 const ctx={navigator:{onLine:false},window:{addEventListener:(k,f)=>handlers[k]=f},document:{getElementById:id=>id==='install-ifs'?button:status},actor:null};
 vm.runInNewContext(src.slice(src.indexOf('let installEvent;'),src.indexOf('const installHelp=')),ctx);
 const event={preventDefault(){prevented++}};
 handlers.beforeinstallprompt(event);
 button={hidden:true};vm.runInNewContext('enableInstall()',ctx);assert.equal(button.hidden,false);
 handlers.appinstalled();assert.equal(button.hidden,true);
 handlers.offline();assert.equal(status.hidden,false);
 ctx.navigator.onLine=true;handlers.online();assert.equal(status.hidden,true);
 handlers.beforeunload(event);assert.equal(prevented,1);
 vm.runInNewContext('sendingReport=true',ctx);handlers.beforeunload(event);assert.equal(prevented,2);
});
test('open menu closes without swallowing logout on resize',async()=>{
 const src=readFileSync('web/app.js','utf8');
 let closed=false,action;
 const ctx={sendingReport:false,interactionBusy:0,$:s=>s==='.sidebar.open'?{classList:{remove:()=>closed=true}}:null,run:a=>action=a};
 const handler=vm.runInNewContext('(async e=>{'+src.slice(src.indexOf(' const menu=$(\'.sidebar.open\');'),src.indexOf(' if(b.tagName==='))+' run(a)})',ctx);
 await handler({target:{closest:sel=>sel==='[data-action]'?{dataset:{action:'logout'}}:null}});
 assert.ok(closed);assert.equal(action,'logout');
});
