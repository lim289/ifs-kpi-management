import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import fs from 'node:fs';
import {createWorker} from '../worker/backend.js';
const catalog=JSON.parse(fs.readFileSync(new URL('../web/catalog.private.json',import.meta.url),'utf8'));
const initialMigration=fs.readFileSync(new URL('../drizzle/0000_initial.sql',import.meta.url),'utf8');
const authMigration=fs.readFileSync(new URL('../drizzle/0001_local_auth.sql',import.meta.url),'utf8');
const migration=initialMigration+authMigration;
class Statement{
 constructor(db,q,args=[]){this.db=db;this.q=q;this.args=args;}
 bind(...args){return new Statement(this.db,this.q,args);}
 execute(){const q=this.db.prepare(this.q);if(/^\s*SELECT/i.test(this.q))return{results:q.all(...this.args),meta:{changes:0}};const r=q.run(...this.args);return{results:[],meta:{changes:Number(r.changes)}};}
 async first(){return this.db.prepare(this.q).get(...this.args)||null;}async all(){return this.execute();}async run(){return this.execute();}
}
class D1{
 constructor(){this.raw=new DatabaseSync(':memory:');this.raw.exec('PRAGMA foreign_keys=ON;'+migration);}
 prepare(q){return new Statement(this.raw,q);}
 async batch(items){this.raw.exec('BEGIN');try{const r=items.map(s=>s.execute());this.raw.exec('COMMIT');return r;}catch(e){this.raw.exec('ROLLBACK');throw e;}}
}
const origin='https://ifs-kpi.test';
const owner=['owner@example.test','owner-principal'];
const dev=['dev@example.test','dev-principal'],inst=['institute@example.test','inst-principal'],cl=['cl@example.test','cl-principal'],bio=['bio@example.test','bio-principal'];
const env={DB:new D1,OWNER_EMAIL:owner[0],DRIVE_EXPECTED_EMAIL:'drive@example.test',SITE_ORIGIN:origin,LOCAL_AUTH_KEY:Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64url'),DRIVE_TOKEN_KEY:Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64url')};
const worker=createWorker({'/index.html':{content:'signin',type:'text/html'}},catalog);
function request(path,user,body,opts={}){const h=new Headers(opts.headers);if(user){h.set('oai-authenticated-user-email',user[0]);h.set('oai-authenticated-user-id',user[1]);}if(body!==undefined){h.set('Origin',opts.origin??origin);if(!(body instanceof FormData))h.set('Content-Type','application/json');}return new Request(origin+path,{method:body===undefined?'GET':'POST',headers:h,body:body===undefined?undefined:body instanceof FormData?body:JSON.stringify(body)});}
async function call(path,user,body,opts){const r=await worker.fetch(request(path,user,body,opts),env);return{status:r.status,data:await r.json()};}
const mut=(actor,action,body={})=>call('/api/mutate',actor,{action,...body});
const act=async(a,role,unitId=null)=>{assert.equal((await mut(owner,'create-account',{email:a[0],name:a[1],role,unitId})).status,200);assert.equal((await call('/api/activate',a,{})).status,200);};
test('server authorization, immutable real data, accounts, cross-unit access, locks and OAuth guard',async()=>{
 assert.equal((await call('/api/state',null)).status,401);
 assert.equal((await call('/api/init',dev,{})).status,403);
 assert.equal((await call('/api/init',owner,{}, {origin:'https://evil.example'})).status,403);
 assert.equal((await call('/api/init',owner,{})).status,200);
 const os=(await call('/api/state',owner)).data;assert.equal(os.kpis.length,77);assert.equal(os.reports.length,0);assert.equal(os.accounts.length,1);assert.equal(os.actor.role,'owner');
 assert.equal((await call('/api/state',[owner[0],'forged-principal'])).status,403);
 assert.equal((await call('/web/catalog.private.json',owner)).status,404);
 await act(dev,'dev');await act(inst,'institute');await act(cl,'unit','CL');await act(bio,'unit','BIO');
 const ss=(await call('/api/state',cl)).data;assert.equal(ss.kpis.length,77);assert.equal(ss.units.length,6);assert.equal(ss.accounts.length,1);assert.equal(ss.audit.length,0);assert.equal(ss.kpis.filter(k=>k.unitId==='CL').length,11);
 const ds=(await call('/api/state',dev)).data;assert(!ds.accounts.some(a=>a.role==='owner'));assert.equal(ds.kpis.length,77);
 const accounts=(await call('/api/state',owner)).data.accounts;
 assert.equal((await mut(dev,'create-account',{email:'x@example.test',name:'X',role:'dev'})).status,403);
 assert.equal((await mut(dev,'toggle-account',{id:accounts.find(a=>a.role==='owner').id})).status,403);
 const k=ss.kpis.find(k=>k.unitId==='CL'),other=ss.kpis.find(k=>k.unitId==='BIO');
 const report=id=>({id:crypto.randomUUID(),kpiId:id,values:[96],notes:'Test report',date:'2027-01-20',fileIds:[]});
 assert.equal((await mut(cl,'report',report(other.id))).status,403);
 assert.equal((await mut(inst,'report',report(k.id))).status,200);
 assert.equal((await mut(dev,'report',report(k.id))).status,200);
 assert.equal((await mut(owner,'report',report(k.id))).status,200);
 assert.equal((await mut(cl,'save-kpi',{id:k.id,title:'Tamper',metrics:k.metrics})).status,403);
 let firstReport=report(k.id);assert.equal((await mut(cl,'report',firstReport)).status,200);assert.equal((await mut(cl,'report',firstReport)).data.duplicate,true);
 let second=report(k.id);second.values=[97];assert.equal((await mut(cl,'report',second)).status,200);
 const s2=(await call('/api/state',cl)).data;assert.equal(s2.reports.length,5);assert.equal(s2.reports.at(-1).values[0],97);assert.equal((await call('/api/state',bio)).data.reports.filter(r=>r.kpiId===k.id).length,5);
 assert.throws(()=>env.DB.raw.prepare('DELETE FROM reports WHERE id=?').run(firstReport.id),/immutable/);
 assert.throws(()=>env.DB.raw.exec('DELETE FROM audit'),/append-only/);
 const review={id:crypto.randomUUID(),kpiId:k.id,type:'request',message:'Bổ sung'};
 assert.equal((await mut(cl,'review',review)).status,403);
 assert.equal((await mut(dev,'review',review)).status,200);
 const comment={...review,id:crypto.randomUUID(),type:'comment',message:'Nhận xét của Viện'};
 assert.equal((await mut(inst,'review',comment)).status,200);
 assert.equal((await mut(owner,'review',{...comment,id:crypto.randomUUID()})).status,200);
 assert((await call('/api/state',bio)).data.reviews.some(r=>r.id===review.id));
 assert.equal((await mut(cl,'resolve',{kpiId:k.id,id:review.id})).status,403);
 assert.equal((await mut(cl,'report',report(k.id))).status,200);
 assert.equal((await call('/api/state',cl)).data.reviews[0].status,'responded');
 assert.equal((await mut(dev,'resolve',{kpiId:k.id,id:review.id})).status,200);
 assert.equal((await call('/api/state',cl)).data.reviews.find(r=>r.id===review.id).status,'resolved');
 assert.equal((await mut(dev,'lock-year',{year:2027})).status,200);
 assert.equal((await mut(cl,'report',report(k.id))).status,409);
 assert.equal((await mut(dev,'review',{...review,id:crypto.randomUUID()})).status,409);
 assert.equal((await mut(dev,'lock-year',{year:2027})).status,200);
 assert.equal((await mut(dev,'clone-year',{from:2027,to:2028})).status,200);assert.equal((await call('/api/state',cl)).data.kpis.length,154);
 const id=accounts.find(a=>a.email===cl[0]).id;
 assert.equal((await mut(dev,'toggle-account',{id})).status,200);assert.equal((await call('/api/state',cl)).status,403);
 assert.equal((await mut(dev,'toggle-account',{id})).status,200);
 assert.equal((await call('/api/drive/config',dev,{clientId:'x.apps.googleusercontent.com',clientSecret:'not-a-secret-example'})).status,403);
 assert.equal((await call('/api/drive/config',owner,{clientId:'123-example.apps.googleusercontent.com',clientSecret:'not-a-secret-example'})).status,200);
 const conf=env.DB.raw.prepare('SELECT * FROM drive_config').get();assert(!conf.client_secret_enc.includes('not-a-secret-example'));
 const start=(await call('/api/drive/start',owner,{})).data;assert(start.url.startsWith('https://accounts.google.com/'));const u=new URL(start.url);assert.equal(u.searchParams.get('login_hint'),'drive@example.test');assert.equal(u.searchParams.get('code_challenge_method'),'S256');assert.equal(u.searchParams.get('access_type'),'offline');assert(!u.href.includes('not-a-secret-example'));
 const fd=new FormData();fd.append('id',crypto.randomUUID());fd.append('reportId',crypto.randomUUID());fd.append('kpiId',k.id);fd.append('file',new File(['test'],'test.txt',{type:'text/plain'}));
 assert.equal((await call('/api/upload',cl,fd)).status,503);
 const forged={...report(k.id),fileIds:[crypto.randomUUID()]};assert.equal((await mut(cl,'report',forged)).status,409);
});
test('mock Google OAuth: wrong account denied, encrypted refresh, resumable upload, verified file and scoped download',async()=>{
 const saved=globalThis.fetch,remote=new Map(),sessions=new Map();let signInEmail='wrong@example.test',seq=0;const calls=[];
 globalThis.fetch=async(url,opt={})=>{
  const u=new URL(url),method=opt.method||'GET';calls.push({path:u.pathname,method});
  const json=(x,status=200)=>new Response(JSON.stringify(x),{status,headers:{'Content-Type':'application/json'}});
  if(u.origin==='https://oauth2.googleapis.com')return json({access_token:'mock-access-value',refresh_token:'mock-refresh-value',scope:'openid email https://www.googleapis.com/auth/drive.file'});
  if(u.origin==='https://openidconnect.googleapis.com')return json({email:signInEmail,email_verified:true});
  if(u.pathname==='/drive/v3/about')return json({user:{emailAddress:'drive@example.test'},storageQuota:{limit:'15000000000',usage:'10000000'}});
  if(u.pathname==='/drive/v3/files/generateIds')return json({ids:['drive-id-'+(++seq)]});
  if(u.pathname.startsWith('/drive/v3/files/')&&method==='GET'){
   const id=decodeURIComponent(u.pathname.split('/').at(-1)),f=remote.get(id);if(!f)return json({},404);
   if(u.searchParams.get('alt')==='media')return new Response(f.bytes,{status:200});
   const {bytes,...metadata}=f;return json(metadata);
  }
  if(u.pathname==='/drive/v3/files'&&method==='POST'){const f=JSON.parse(opt.body);if(remote.has(f.id))return json({},409);remote.set(f.id,f);return json(f);}
  if(u.pathname==='/upload/drive/v3/files'&&method==='POST'){const f=JSON.parse(opt.body);sessions.set(f.id,f);return new Response(null,{headers:{Location:'https://www.googleapis.com/upload-session/'+f.id}});}
  if(u.pathname.startsWith('/upload-session/')&&method==='PUT'){const id=u.pathname.split('/').at(-1),f=sessions.get(id);assert(f);const bytes=await opt.body.arrayBuffer();const meta={...f,size:String(bytes.byteLength),mimeType:opt.headers['Content-Type']};remote.set(id,{...meta,bytes});return json(meta);}
  throw Error('Unexpected external call: '+u.pathname);
 };
 try{
  const getState=async()=>new URL((await call('/api/drive/start',owner,{})).data.url).searchParams.get('state');
  let state=await getState();let r=await worker.fetch(request('/api/drive/callback?code=example-code&state='+state,owner),env);assert.equal(r.status,403);
  assert.equal(env.DB.raw.prepare('SELECT refresh_enc FROM drive_config').get().refresh_enc,null);
  signInEmail='drive@example.test';state=await getState();r=await worker.fetch(request('/api/drive/callback?code=example-code&state='+state,owner),env);assert.equal(r.status,303);
  const conf=env.DB.raw.prepare('SELECT * FROM drive_config').get();assert(conf.root_id);assert(!conf.refresh_enc.includes('mock-refresh-value'));
  assert.equal((await call('/api/drive/health',owner,{})).status,200);
  assert.equal((await call('/api/drive/health',dev,{})).status,403);
  const ks=(await call('/api/state',cl)).data.kpis.find(k=>k.year===2027&&k.unitId==='CL'),blob=new File(['SYNTHETIC TEST BYTES'],'demo-test.txt',{type:'text/plain'}),id=crypto.randomUUID(),reportId=crypto.randomUUID();
  const fileData=()=>{const f=new FormData();for(const [k,v] of Object.entries({id,reportId,kpiId:ks.id,file:blob}))f.append(k,v);return f;};
  assert.equal((await call('/api/upload',bio,fileData())).status,403);
  const first=await call('/api/upload',cl,fileData());assert.equal(first.status,200);assert.equal(first.data.id,id);
  assert.equal((await call('/api/upload',cl,fileData())).status,200);
  assert.equal([...remote.values()].filter(f=>f.appProperties?.ifsEvidence===id).length,1);
  assert.equal((await call('/api/evidence/'+id,cl)).status,404);
  assert.equal((await mut(cl,'report',{id:reportId,kpiId:ks.id,values:[97],notes:'test with evidence',date:'2027-01-20',fileIds:[id]})).status,200);
  const get=await worker.fetch(request('/api/evidence/'+id,cl),env);assert.equal(get.status,200);assert.equal(await get.text(),'SYNTHETIC TEST BYTES');
  assert.equal((await call('/api/evidence/'+id,bio)).status,404);
  const iv=await worker.fetch(request('/api/evidence/'+id,inst),env);assert.equal(iv.status,200);assert.equal(await iv.text(),'SYNTHETIC TEST BYTES');
  assert.throws(()=>env.DB.raw.prepare("UPDATE evidence SET name='tamper' WHERE id=?").run(id),/immutable/);
  const crossState=(await call('/api/state',bio)).data;assert(crossState.reports.some(r=>r.id===reportId&&r.values[0]===97));assert.equal(crossState.reports.find(r=>r.id===reportId).files.length,0);assert(!JSON.stringify(crossState).includes(id));
  assert.equal((await call('/api/state',cl)).data.reports.find(r=>r.id===reportId).files[0].id,id);
  assert.equal((await call('/api/state',owner)).data.drive.connected,true);
 }finally{globalThis.fetch=saved;}
});

test('additive migration keeps old accounts, years and KPI records',()=>{
 const db=new DatabaseSync(':memory:');db.exec('PRAGMA foreign_keys=ON;'+initialMigration);
 db.exec("INSERT INTO app_meta(id,rev,initialized) VALUES(1,5,1); INSERT INTO years(year,locked) VALUES(2027,0); INSERT INTO accounts(id,email,principal,role,unit_id,name,active,created_at) VALUES('a','owner@example.test','p','owner',NULL,'Owner',1,'2027-01-01');");
 db.exec(authMigration);
 assert.equal(db.prepare('SELECT rev FROM app_meta').get().rev,5);assert.equal(db.prepare('SELECT year FROM years').get().year,2027);assert.equal(db.prepare('SELECT auth_kind FROM accounts').get().auth_kind,'site');
});
test('username accounts, scoped permissions, cookies, logout, reset and lock',async()=>{
 const anon=await call('/api/session',null);assert.equal(anon.data.authorized,false);assert.equal(anon.data.localLogin,true);
 assert.equal((await call('/api/state',null)).status,401);assert.equal((await call('/api/evidence/'+crypto.randomUUID(),null)).status,401);
 const provision=await mut(owner,'create-account',{username:'dev-local',name:'Dev local',role:'dev'});assert.equal(provision.status,200);
 const cred=provision.data.credential;assert(cred.password.length>=40);assert(!JSON.stringify(env.DB.raw.prepare('SELECT * FROM local_credentials').all()).includes(cred.password));
 const signin=async(c)=>worker.fetch(request('/api/login',null,c),env);
 const login=await signin(cred);assert.equal(login.status,200);const rawCookie=login.headers.get('Set-Cookie');assert.match(rawCookie,/HttpOnly; Secure; SameSite=Strict/);
 const cookie=rawCookie.split(';')[0],opts={headers:{Cookie:cookie}};
 let devState=await call('/api/state',null,undefined,opts);assert.equal(devState.data.actor.role,'dev');assert.equal(devState.data.actor.username,'dev-local');assert.equal(devState.data.actor.email,null);assert(!devState.data.accounts.some(a=>a.role==='owner'));
 const create=await call('/api/mutate',null,{action:'create-account',username:'unit-local',name:'Unit local',role:'unit',unitId:'CL'},opts);assert.equal(create.status,200);
 assert.equal((await call('/api/mutate',null,{action:'create-account',username:'forged-dev',name:'x',role:'dev'},opts)).status,403);
 const localLogin=await signin(create.data.credential);assert.equal(localLogin.status,200);const unitOpts={headers:{Cookie:localLogin.headers.get('Set-Cookie').split(';')[0]}};
 const unitState=await call('/api/state',null,undefined,unitOpts);assert.equal(unitState.data.kpis.length,154);assert.equal(unitState.data.units.length,6);
 const other=devState.data.kpis.find(k=>k.unitId!=='CL'&&k.year===2027);
 assert.equal((await call('/api/mutate',null,{action:'report',id:crypto.randomUUID(),kpiId:other.id,values:other.metrics.map(()=>null),notes:'test',date:'2027-01-20',fileIds:[]},unitOpts)).status,403);
 const localReview={action:'review',id:crypto.randomUUID(),kpiId:other.id,type:'request',message:'test local dev request'};
 assert.equal((await call('/api/mutate',null,localReview,opts)).status,200);
 assert.equal((await call('/api/mutate',null,{...localReview,id:crypto.randomUUID()},unitOpts)).status,403);
 const localReport={action:'report',id:crypto.randomUUID(),kpiId:other.id,values:other.metrics.map(()=>null),notes:'test local dev',date:'2027-01-20',fileIds:[]};
 assert.equal((await call('/api/mutate',null,localReport,opts)).status,200);
 assert.equal((await call('/api/mutate',null,localReport,{...opts,origin:'https://evil.example'})).status,403);
 const target=devState.data.actor.id;
 const reset=await mut(owner,'reset-password',{id:target});assert.equal(reset.status,200);assert.notEqual(reset.data.credential.password,cred.password);
 assert.equal((await call('/api/state',null,undefined,opts)).status,401);
 assert.equal((await signin(cred)).status,401);
 const newLogin=await signin(reset.data.credential);assert.equal(newLogin.status,200);const newOpts={headers:{Cookie:newLogin.headers.get('Set-Cookie').split(';')[0]}};
 assert.equal((await call('/api/logout',null,{},newOpts)).status,200);assert.equal((await call('/api/state',null,undefined,newOpts)).status,401);
 assert.equal((await mut(owner,'toggle-account',{id:target})).status,200);assert.equal((await signin(reset.data.credential)).status,401);
 assert(!JSON.stringify(env.DB.raw.prepare('SELECT * FROM audit').all()).includes(cred.password));
 for(let i=0;i<6;i++)await signin({username:'absent-user',password:'bad'});
 assert.equal((await signin({username:'absent-user',password:'bad'})).status,429);
});

test('creator chooses or resets a password; no plaintext, old sessions revoked, protected roles',async()=>{
 const first='Custom-QA-Password-Alpha',second='Custom-QA-Password-Beta';
 const data={username:'chosen-qa',name:'QA custom',role:'unit',unitId:'CL'};
 assert.equal((await mut(dev,'create-account',{...data,password:'short'})).status,400);
 assert.equal((await mut(dev,'create-account',{...data,password:42})).status,400);
 const created=await mut(dev,'create-account',{...data,password:first});assert.equal(created.status,200);assert.equal(created.data.credential.password,first);
 const account=(await call('/api/state',owner)).data.accounts.find(a=>a.username===data.username);
 const mac=env.DB.raw.prepare('SELECT password_mac FROM local_credentials WHERE account_id=?').get(account.id).password_mac;
 assert.match(mac,/^v2\$100000\$/);assert(!mac.includes(first));
 const login=async password=>worker.fetch(request('/api/login',null,{username:data.username,password}),env);
 const r=await login(first);assert.equal(r.status,200);const opts={headers:{Cookie:r.headers.get('Set-Cookie').split(';')[0]}};
 assert.equal((await call('/api/state',null,undefined,opts)).data.actor.role,'unit');
 assert.equal((await mut(inst,'reset-password',{id:account.id,password:second})).status,403);
 assert.equal((await call('/api/mutate',null,{action:'reset-password',id:account.id,password:second},opts)).status,403);
 assert.equal((await mut(dev,'reset-password',{id:account.id,password:'too-short'})).status,400);
 const reset=await mut(dev,'reset-password',{id:account.id,password:second});assert.equal(reset.status,200);assert.equal(reset.data.credential.password,second);
 assert.equal((await call('/api/state',null,undefined,opts)).status,401);
 assert.equal((await login(first)).status,401);assert.equal((await login(second)).status,200);
 assert(!JSON.stringify(env.DB.raw.prepare('SELECT * FROM audit').all()).includes(second));
 assert(!JSON.stringify((await call('/api/state',owner)).data).includes(second));
 const protectedAccount=(await call('/api/state',owner)).data.accounts.find(a=>a.role==='owner');
 assert.equal((await mut(dev,'reset-password',{id:protectedAccount.id,password:second})).status,403);
});
