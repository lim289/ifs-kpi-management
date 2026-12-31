import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {createHash} from 'node:crypto';
import * as M from '../web/model.js';
const src=fs.readFileSync('web/app.js','utf8');
const catalog=JSON.parse(fs.readFileSync('web/catalog.private.json','utf8'));
test('client export produces 77 active rows, honors filters and file permissions',async()=>{
 const state=M.initial(catalog,false),actor=state.accounts.find(a=>a.role==='unit');
 let result;
 const ctx={s:state,actor,M,Blob,year:2027,page:'dashboard',unitFilter:'',query:'',statusFilter:'',download:b=>result=b};
 const code=src.split('\n').filter(x=>/^(const (unit|num|allItems)=|function (filtered|exportReport|fmtTarget)\()/.test(x)).join('\n');
 vm.runInNewContext(code+'\nexportReport()',ctx);
 const csv=Buffer.from(await result.arrayBuffer()).toString('utf8');
 assert(csv.startsWith('\uFEFF'));assert.equal(csv.split('\r\n').length,78);assert(csv.includes('Giới hạn quyền xem'));
 ctx.page='list';ctx.unitFilter=actor.unitId;vm.runInNewContext('exportReport()',ctx);
 const filtered=await result.text();assert.equal(filtered.split('\r\n').length,12);assert(!filtered.includes('Giới hạn quyền xem'));
});
test('directory backup writes completion marker only after independent read-back',async()=>{
 const data=Buffer.from('QA evidence'),id=crypto.randomUUID(),files=new Map(),status={};
 const f={id,filename:id+'.bin',name:'QA',size:data.length,sha256:createHash('sha256').update(data).digest('base64url')};
 const page={files:[f],next:null,total:1,bytes:data.length};
 let corrupt=true;
 const folder={getFileHandle:async name=>({createWritable:async()=>({write:async value=>files.set(name,value),close:async()=>{}}),getFile:async()=>corrupt?new Blob(['corrupt']):new Blob([files.get(name)])})};
 const ctx={actor:{id:'owner',role:'owner'},crypto,window:{showDirectoryPicker:async()=>({getDirectoryHandle:async()=>folder})},$:()=>status,api:async path=>path==='backup/offline'?{payload:'encrypted-data',revision:2,sha256:'test',files:[[id,f.sha256]]}:page,fetch:async()=>new Response(data),btoa};
 const fn=vm.runInNewContext(src.slice(src.indexOf('async function copyEvidence()'),src.indexOf('async function downloadFile('))+'\ncopyEvidence',ctx);
 await assert.rejects(fn());assert(!files.has('complete.json'));
 corrupt=false;await fn();assert.equal(JSON.parse(files.get('complete.json')).total,1);assert.equal(files.get('data.ifsbak'),'encrypted-data');
});

test('lost upload and report acknowledgements reuse IDs and skip acknowledged files',async()=>{
 const files=[new File(['one'],'1.txt'),new File(['two'],'2.txt')];
 const uploads=[],reports=[],f={},ctx={files,f,k:{id:'QA'},M,FormData,values:[1],s:{reports:[]},pendingReports:new WeakMap(),d:new Map(),$:()=>({}),
 api:async(_,body)=>{uploads.push(body.get('id'));if(uploads.length===2)throw TypeError('upload acknowledgement lost')},
 mutate:async(_,body)=>{reports.push(body.id);if(reports.length===1)throw TypeError('commit acknowledgement lost')}};
 const start=src.indexOf('const sig=JSON.stringify(files.map');
 const submit=vm.runInNewContext('(async()=>{'+src.slice(start,src.indexOf("tab='history';await persist",start))+'})',ctx);
 await assert.rejects(submit(),/upload acknowledgement/);
 await assert.rejects(submit(),/commit acknowledgement/);
 await submit();
 assert.equal(uploads.length,3);assert.equal(uploads[1],uploads[2]);assert.notEqual(uploads[0],uploads[1]);
 assert.equal(reports.length,2);assert.equal(reports[0],reports[1]);
});

test('sign-in is username and password only',()=>{
 const form=src.split("const loginForm=")[1].split('</form>')[0];
 assert.deepEqual([...form.matchAll(/name="([^"]+)"/g)].map(m=>m[1]),['username','password']);
 assert(!src.includes('credential.activation'));
});

test('draft scoped to account and KPI, excludes files, blocks stale data, clears on signout',()=>{
 const store=new Map(),sessionStorage={getItem:k=>store.get(k),setItem:(k,v)=>{store.set(k,v);sessionStorage[k]=v;},removeItem:k=>{store.delete(k);delete sessionStorage[k];}};
 const ctx={sessionStorage,s:{reports:[]},actor:{id:'user1'},M,btn:()=>'',document:{createElement:()=>({})}};
 vm.runInNewContext(src.slice(src.indexOf('function clearDrafts'),src.indexOf('function draftRisk')),ctx);
 const k={id:'r',year:2027,metrics:[]};
 function open(k){
  const notes={name:'notes',value:''},submit={disabled:false},note={after(){}};
  const f={dataset:{},insertAdjacentHTML(){},querySelectorAll:q=>{assert(q.includes(':not([type=file])'));return [notes];},querySelector:q=>q.includes('submit')?submit:note,addEventListener:(e,cb)=>f.save=cb};
  ctx.bindDraft(f,k);return {f,notes,submit};
 }
 const a=open(k);a.notes.value='nháp';a.f.save();assert.equal(open(k).notes.value,'nháp');
 assert.equal(open({...k,id:'other'}).notes.value,'');
 ctx.actor.id='user2';assert.equal(open(k).notes.value,'');ctx.actor.id='user1';
 ctx.s.reports.push({id:'new',kpiId:k.id});assert(open(k).submit.disabled);
 ctx.clearDrafts();assert.equal(store.size,0);
});
test('management workbook has three sheets, respects selection, stores formula-like text literally',async()=>{
 const s=M.initial(catalog,false);let result;
 const ctx={s,M,actor:{role:'dev'},year:2027,Blob,TextEncoder,download:b=>result=b};
 vm.runInNewContext(src.slice(src.indexOf('function managementButton'),src.indexOf('function dashboard')),ctx);
 const items=s.kpis.filter(k=>k.unitId===s.units[0].id);
 assert.equal(ctx.summaryRows(items).length,2);
 ctx.managementExport(items,[['Tên'],...items.map(()=>['=1+1 & <a>'])]);
 const data=Buffer.from(await result.arrayBuffer());assert.equal(data.readUInt32LE(),0x04034b50);
 assert(data.includes('sheet3.xml'));assert(data.includes('=1+1 &amp; &lt;a&gt;'));assert(!data.includes('<f>'));
});
test('rendered login, Dev, institute and unit screens omit private identity and history links',()=>{
 const app={},state=M.initial(catalog,false);
 state.drive={connected:true};state.accounts=state.accounts.filter(a=>a.role!=='owner');
 const ctx={M,state,navigator:{},setInterval(){},window:{addEventListener(){}},document:{addEventListener(){},getElementById(){},querySelector:q=>q==='#app'?app:q==='#overlay'?{}:null}};
 vm.createContext(ctx);
 vm.runInContext(src.slice(src.indexOf('const $='),src.lastIndexOf('networkStatus();start();')),ctx);
 vm.runInContext("gate('Login','',loginForm)",ctx);
 const hidden=/Owner|Chủ sở hữu|Nhật ký hoạt động|signin-with-chatgpt|Sao lưu và khôi phục/i;
 assert.doesNotMatch(app.innerHTML,hidden);
 for(const role of ['dev','institute','unit']){
  ctx.user=state.accounts.find(a=>a.role===role);
  vm.runInContext("s=state;actor=user;page='dashboard';render()",ctx);
  assert.doesNotMatch(app.innerHTML,hidden);
  assert.equal(app.innerHTML.includes('Báo cáo Excel'),role!=='unit');
  if(role==='dev'){
   vm.runInContext("page='admin';render()",ctx);
   assert.doesNotMatch(app.innerHTML,hidden);assert.match(app.innerHTML,/Cấp tài khoản/);
  }
 }
});
