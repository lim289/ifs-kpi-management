import worker from '../dist/cloud/index.js';
import {DatabaseSync,backup} from 'node:sqlite';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
class Statement{
 constructor(db,q,args=[]){this.db=db;this.q=q;this.args=args.map(v=>v instanceof ArrayBuffer?new Uint8Array(v):v);}
 bind(...args){return new Statement(this.db,this.q,args);}
 execute(){const q=this.db.prepare(this.q);if(/^\s*SELECT/i.test(this.q))return{results:q.all(...this.args),meta:{changes:0}};const r=q.run(...this.args);return{results:[],meta:{changes:Number(r.changes)}};}
 async first(){return this.db.prepare(this.q).get(...this.args)||null;}async all(){return this.execute();}async run(){return this.execute();}
}
class D1{
 constructor(migration){this.raw=new DatabaseSync(':memory:');this.raw.exec('PRAGMA foreign_keys=ON;'+migration);}
 prepare(q){return new Statement(this.raw,q);}
 async batch(items){this.raw.exec('BEGIN');try{const r=items.map(s=>s.execute());this.raw.exec('COMMIT');return r;}catch(e){this.raw.exec('ROLLBACK');throw e;}}
}
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'ifs-proof-'));
const read=p=>fs.readFileSync('IFS-private/'+p,'utf8').trim();
const origin=JSON.parse(read('cloud.json')).origin,DB=new D1(''),env={DB};
const tokens={};let user='anon';
async function api(name,data,status=200){
 const headers={Origin:origin,Cookie:tokens[user]||''};
 const request=new Request(origin+'/api/'+name,{method:data?'POST':'GET',headers,body:data instanceof FormData?data:JSON.stringify(data)});
 const result=await worker.fetch(request,env);
 if(result.status!==status)throw Error(name+' '+result.status+' '+(await result.text()).slice(0,90));
 if(name==='login'&&status===200)tokens[user]=result.headers.get('Set-Cookie').split(';')[0];
 return name.startsWith('evidence/')&&status===200?Buffer.from(await result.arrayBuffer()):result.json();
}
const creds={owner:{username:read('owner.txt'),code:read('owner-code.txt'),password:read('default.txt')}};
async function login(role){
 user=role;await api('login',creds[role]);const st=await api('state');assert.equal(st.actor.role,role);return st;
}
const mut=(action,d={},status=200)=>api('mutate',{action,...d},status);
assert.equal((await api('session')).initialized,true);
await api('login',{...creds.owner,code:''},401);
const st=await login('owner');
assert.equal(st.kpis.length,77);assert.equal(st.units.length,6);assert(st.drive.native);
const k=st.kpis[0],other=st.kpis.find(x=>x.unitId!==k.unitId);
for(const role of ['dev','unit','institute']){
 const {credential}=await mut('create-account',{role,username:role+'@ifs.test',name:role,unitId:k.unitId});
 assert(credential.code);creds[role]=credential;
 if(role==='dev')await login('dev');
}
await api('audit',undefined,403);
await mut('reset-password',{id:st.actor.id},403);
const inst=await login('institute');
await mut('save-kpi',{id:other.id,title:'Thử chỉnh sửa',metrics:other.metrics});
await mut('create-account',{},403);
const unit=await login('unit');
await mut('save-kpi',{id:k.id},403);
await mut('review',{kpiId:other.id,type:'comment',message:'Test',id:crypto.randomUUID()},403);
const reportId=crypto.randomUUID(),id=crypto.randomUUID(),form=new FormData(),bytes=Buffer.alloc(1100000,25);
for(const [key,value] of Object.entries({reportId,id,kpiId:k.id}))form.append(key,value);
form.append('file',new Blob([bytes]),'minh chứng.pdf');
await api('upload',form);
const report={id:reportId,kpiId:k.id,values:k.metrics.map(()=>1),lastReportId:null,date:'2027-01-02',fileIds:[id]};
await mut('report',report);
await mut('report',{...report,id:crypto.randomUUID(),lastReportId:reportId,fileIds:[]});
user='institute';await mut('review',{kpiId:k.id,type:'comment',message:'Test',id:crypto.randomUUID()});
assert.deepEqual(await api('evidence/'+id),bytes);
user='dev';const reset=await mut('reset-password',{id:unit.actor.id});
user='unit';await api('state',undefined,401);await api('login',creds.unit,401);
creds.unit=reset.credential;await login('unit');
user='owner';const audit=await mut('management',{operation:'audit'});
assert(!JSON.stringify(audit).includes(creds.unit.code));
const file=path.join(dir,'restore.sqlite');await backup(DB.raw,file);
const prior=DB.raw;DB.raw=new DatabaseSync(file);
assert.deepEqual(await api('evidence/'+id),bytes);const restored=await api('state');
assert.equal(restored.reports.length,2);assert.equal(restored.reviews.length,1);assert.equal(restored.accounts.length,4);
assert.equal(DB.raw.prepare('PRAGMA integrity_check').get().integrity_check,'ok');
DB.raw.close();prior.close();fs.rmSync(dir,{recursive:true});
console.log('PASS: four roles, unique codes, reset, reports, comment, file roundtrip, SQLite restore');
