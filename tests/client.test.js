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
