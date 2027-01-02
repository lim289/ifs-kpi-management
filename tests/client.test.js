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
 const code=src.split('\n').filter(x=>/^(const (unit|num|allItems)=|function (filtered|exportReport|fmtTarget|metricValue)\()/.test(x)).join('\n');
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

test('cloud requires a private code, local login keeps two fields',()=>{
 const script=src.slice(src.indexOf('const online='),src.indexOf('const nameKey'))+';loginForm';
 for(const IFS_CLOUD of [false,true]){
  const form=vm.runInNewContext(script,{IFS_CLOUD});
  assert.deepEqual([...form.matchAll(/name="([^"]+)"/g)].map(m=>m[1]),IFS_CLOUD?['username','password','code']:['username','password']);
 }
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
 assert.equal(ctx.summaryRows(items).length,3);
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
  vm.runInContext("page='list';render()",ctx);
  assert.equal(app.innerHTML.includes('Thêm KPI'),role!=='unit');
  if(role==='institute')assert.doesNotMatch(app.innerHTML,/Cấp tài khoản|Quản trị hệ thống|Nhật ký hoạt động/);
  if(role==='dev'){
   vm.runInContext("page='admin';render()",ctx);
   assert.doesNotMatch(app.innerHTML,hidden);assert.match(app.innerHTML,/Cấp tài khoản/);
  }
 }
});

test('v0.20 name recall is optional, can be erased and handles disabled browser storage',()=>{
 const map=new Map(),ctx={localStorage:{getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)}};
 vm.runInNewContext(src.slice(src.indexOf('const nameKey'),src.indexOf('function initLogin')),ctx);
 assert.equal(ctx.savedName(),'');ctx.savedName('  unit.01 ');assert.equal(ctx.savedName(),'unit.01');assert.equal(map.size,1);
 ctx.savedName('other@ifs.vn');assert.equal(ctx.knownNames().length,2);assert.equal(ctx.savedName(),'other@ifs.vn');
 ctx.savedName('');assert.equal(map.size,0);delete ctx.localStorage;assert.equal(ctx.savedName(),'');assert.equal(ctx.savedName('unit.01'),false);
 assert.match(src,/autocomplete="current-password"/);assert.match(src,/keepSession:longSessions&&/);
});
test('v0.20 progress distinguishes unknowns, limits, milestones, mixed criteria and missing files',()=>{
 const s=M.initial(catalog,false),actor={role:'unit',unitId:'CL',id:'qa'};
 const ctx={M,s,actor,unit:()=>({short:'Test'}),icon:()=>'',esc:String,num:String,pill:x=>x,bar:()=>'',year:2027};
 vm.runInNewContext(src.slice(src.indexOf('function metricValue'),src.indexOf('const view21=')),ctx);
 const m={kind:'count',target:5,op:'gte',unit:'bài',label:'A'};
 const fmt=(op,v,target=5)=>ctx.metricLine({...m,op,target},v);
 assert.equal(fmt('gte',3),'3/5 bài · Còn 2 bài');
 assert.match(fmt('gte',6),/Vượt 1/);assert.match(fmt('gt',5),/Chưa đạt/);
 assert.match(fmt('lt',6),/giảm hơn 1/);assert.match(fmt('lte',5),/Đạt/);
 assert.match(fmt('eq',0,0),/Đạt/);assert.match(fmt('gte',2,null),/Chưa định lượng/);
 assert.equal(ctx.metricLine({...m,kind:'milestone',target:1},1),'Đạt');
 const k={id:'k',metrics:[m,{...m,target:null}],year:2027,unitId:'CL',active:true};
 const report={kpiId:'k',values:[5,3],files:[],createdAt:'2027-01-01T12:00Z'};s.reports.push(report);
 assert.match(ctx.progress(k),/1\/2 tiêu chí/);assert.doesNotMatch(ctx.progress(k),/%/);
 k.metrics=[m];assert.match(ctx.kpiRow(k),/Chưa có minh chứng/);assert.match(ctx.kpiRow(k),/100%/);
 const b={...k,id:'other',unitId:'BIO'};assert.equal(ctx.orderedKpis([k,b])[0],b);
 assert.doesNotMatch(ctx.kpiRow(b),/data-edit|minh chứng/);
 s.years[2027].locked=true;assert.doesNotMatch(ctx.kpiRow(k),/data-edit/);
});
const demo21=M=>{
 const s={asOf:'2027-04-12T12:00:00Z',years:{2027:{locked:false}},units:[],kpis:[],reports:[],reviews:[],accounts:[],drive:{connected:true},actor:{id:'demo21',name:'Demo Private',authKind:'local',role:'institute'},rev:1};
 const labels=['Trung tâm học tập mẫu','Phòng nghiên cứu','Trung tâm phát triển công nghệ và chuyển giao','Phòng tổng hợp','Bộ môn khoa học','Bộ môn quản lý tài nguyên và khí hậu'];
 [12,10,13,12,15,15].forEach((n,i)=>{
  const unitId='U'+i;
  s.units.push({id:unitId,short:labels[i],name:labels[i],icon:'leaf'});
  for(let j=0;j<n;j++){
   const id=unitId+'-'+j;
   s.kpis.push({id,code:id,unitId,active:true,year:2027,title:'KPI mẫu '+id,metrics:[{op:'gte',kind:'count',target:5,label:'Tổng',unit:'bài'}]});
   if(j<[1,2,8,6,7,8][i])s.reports.push({kpiId:id,id,actor:'Demo Private',date:'2027-01-12',createdAt:'2027-0'+(j%4+1)+'-12T10:00:00Z',values:[5],files:i===0?[]:[{name:'private.pdf'}]});
   if(j===n-1)s.reviews.push({id,kpiId:id,type:'request',status:'open',message:'private request',createdAt:'2027-02-12T10:00:00Z'});
  }
 });
 return s;
};
test('v0.21 institute, filtered list, Excel and meeting agree; no personal fields on slides',async()=>{
 const state=demo21(M),app={},overlay={};
 const ctx={M,state,navigator:{},setInterval(){},window:{addEventListener(){}},document:{addEventListener(){},querySelector:q=>q==='#app'?app:q==='#overlay'?overlay:null,getElementById(){}}};
 vm.createContext(ctx);
 const run=code=>vm.runInContext(code,ctx);
 run(src.slice(src.indexOf('const $='),src.lastIndexOf('networkStatus();start();')));
 run('s=state;actor=s.actor;render()');
 for(const value of ['32/77','41,6%','1/12','8,3%','2/10','20%','Tỷ lệ thấp nhất'])assert(app.innerHTML.includes(value),value);
 assert.equal(run('summaryRows(allItems())[1].join("/")'),'Toàn Viện/77/32/0/39/6/41.6/1');
 assert.equal(run("statusFilter='missing';filtered(allItems()).length"),1);
 assert.equal(run("statusFilter='none';filtered(allItems()).length"),39);
 assert.equal(run("statusFilter='need';filtered(allItems()).length"),6);
 assert.equal(run('summaryRows(filtered(allItems()))[1][0]'),'Tổng sau lọc');
 assert.equal(run("statusFilter='';unitFilter='U0';filtered(allItems()).length"),12);
 assert.equal(run("M.byUnit(s,allItems(),true)[0].unit.id"),'U0');
 run("view21.meeting=true;render()");
 assert.match(app.innerHTML,/32\/77 KPI đạt/);assert.match(app.innerHTML,/41,6%/);
 assert.equal(app.innerHTML.split('class="slide-row"').length,7);
 assert.doesNotMatch(app.innerHTML,/private|Đăng xuất|sidebar|file-chip|Demo Private|account-info|Yêu cầu bổ sung \(/i);
 run('exitMeeting()');assert.match(app.innerHTML,/Chế độ họp/);
});

test('qualitative criteria show words and keep missing separate from failure',async()=>{
 const m={label:'Milestone',kind:'milestone',op:'eq',target:1,unit:'mốc'};
 const code=src.split('\n').filter(x=>/^(const num=|function (fmtTarget|metricValue)\()/.test(x)).join('\n');
 const ctx={M,m};
 assert.deepEqual(Array.from(vm.runInNewContext(code+'\n[fmtTarget(m),metricValue(m,null),metricValue(m,0),metricValue(m,1)]',ctx)),['Đạt','Chưa cập nhật','Không đạt','Đạt']);
 const state=M.initial(catalog,false),actor=state.accounts[0],k=state.kpis[0];
 k.metrics=[m];
 M.addReport(state,actor,k,[0],'test',[],'2027-01-01');
 let result;
 const csvCtx={s:state,actor,M,Blob,year:2027,page:'dashboard',unitFilter:'',query:'',statusFilter:'',download:b=>result=b};
 const exportCode=src.split('\n').filter(x=>/^(const (unit|num|allItems)=|function (filtered|exportReport|fmtTarget|metricValue)\()/.test(x)).join('\n');
 vm.runInNewContext(exportCode+'\nexportReport()',csvCtx);
 const csv=await result.text();assert(csv.includes('Milestone: Đạt'));assert(csv.includes('Milestone: Không đạt'));
 assert(!csv.includes('Milestone: 0'));
});
