import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import fs from 'node:fs';
import {createWorker} from '../worker/backend.js';
const catalog=JSON.parse(fs.readFileSync(new URL('../web/catalog.private.json',import.meta.url),'utf8'));
const initialMigration=fs.readFileSync(new URL('../drizzle/0000_initial.sql',import.meta.url),'utf8');
const authMigration=fs.readFileSync(new URL('../drizzle/0001_local_auth.sql',import.meta.url),'utf8');
const migration=initialMigration+authMigration+fs.readFileSync(new URL('../drizzle/0002_drills.sql',import.meta.url),'utf8');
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
const latestId=id=>env.DB.raw.prepare('SELECT id FROM reports WHERE kpi_id=? ORDER BY created_at DESC,rowid DESC LIMIT 1').get(id)?.id??null;
const mut=(actor,action,body={})=>call('/api/mutate',actor,{action,...(action==='report'?{lastReportId:latestId(body.kpiId)}:{}),...body});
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
 const vi=accounts.find(x=>x.role==='institute');
 const duplicate={role:'institute',name:'Duplicate',email:'second@example.test'};
 assert.equal((await mut(dev,'create-account',duplicate)).status,409);
 assert.equal((await mut(owner,'toggle-account',{id:vi.id})).status,200);
 assert.equal((await mut(owner,'create-account',{...duplicate,username:'second'})).status,409);
 assert.equal((await mut(dev,'toggle-account',{id:vi.id})).status,200);
 assert.equal((await mut(dev,'create-account',{role:'unit',name:'No unit',username:'missing'})).status,400);
 assert.equal((await mut(dev,'create-account',{role:'owner',name:'No owner',username:'bad'})).status,403);
 const k=ss.kpis.find(k=>k.unitId==='CL'),other=ss.kpis.find(k=>k.unitId==='BIO');
 const report=id=>({id:crypto.randomUUID(),kpiId:id,values:[96],notes:'Test report',date:'2027-01-20',fileIds:[]});
 assert.equal((await mut(cl,'report',report(other.id))).status,403);
 assert.equal((await mut(inst,'report',report(k.id))).status,200);
 assert.equal((await mut(dev,'report',report(k.id))).status,403);
 assert.equal((await mut(owner,'report',report(k.id))).status,200);
 assert.equal((await mut(cl,'save-kpi',{id:k.id,title:'Tamper',metrics:k.metrics})).status,403);
 for(const a of [owner,dev]){assert.equal((await mut(a,'save-kpi',{id:k.id,title:'Tamper',metrics:k.metrics})).status,409);assert.equal((await mut(a,'archive-kpi',{id:k.id})).status,409);}
 assert.deepEqual((await call('/api/state',owner)).data.kpis,os.kpis);
 let firstReport=report(k.id);assert.equal((await mut(cl,'report',firstReport)).status,200);assert.equal((await mut(cl,'report',firstReport)).data.duplicate,true);
 let second=report(k.id);second.values=[97];assert.equal((await mut(cl,'report',second)).status,200);
 const s2=(await call('/api/state',cl)).data;assert.equal(s2.reports.length,4);assert.equal(s2.reports.at(-1).values[0],97);assert.equal((await call('/api/state',bio)).data.reports.filter(r=>r.kpiId===k.id).length,4);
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
 assert.equal((await mut(cl,'review',{...comment,id:crypto.randomUUID()})).status,200);
 assert.equal((await mut(cl,'review',{...comment,id:crypto.randomUUID(),kpiId:other.id})).status,403);
 const req2={...review,id:crypto.randomUUID(),kpiId:other.id};
 assert.equal((await mut(inst,'review',req2)).status,200);
 assert.equal((await mut(inst,'resolve',{id:req2.id,kpiId:other.id})).status,200);
 const closed=(await call('/api/state',cl)).data.reviews.find(r=>r.id===review.id);
 assert.equal(closed.status,'resolved');assert(Number.isFinite(Date.parse(closed.resolvedAt)));assert(!('resolvedBy' in closed));
 assert.equal((await mut(dev,'lock-year',{year:2027})).status,200);
 assert.equal((await mut(cl,'report',report(k.id))).status,409);
 assert.equal((await mut(dev,'review',{...review,id:crypto.randomUUID()})).status,409);
 assert.equal((await mut(dev,'lock-year',{year:2027})).status,200);
 assert.equal((await mut(dev,'clone-year',{from:2027,to:2028})).status,200);assert.equal((await call('/api/state',cl)).data.kpis.length,154);
 const clone=(await call('/api/state',inst)).data.kpis.find(x=>x.year===2028);
 assert.equal((await mut(inst,'save-kpi',{id:clone.id,title:'Viện chỉnh sửa',metrics:clone.metrics})).status,200);
 assert.equal((await mut(inst,'archive-kpi',{id:clone.id})).status,200);
 assert.equal((await call('/api/state',inst)).data.kpis.find(x=>x.id===clone.id).active,false);
 assert.equal((await mut(inst,'archive-kpi',{id:clone.id})).status,200);
 for(const action of ['lock-year','clone-year','create-account','reset-password','toggle-account','archive-account'])
  assert.equal((await mut(inst,action,{year:2028})).status,403);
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
test('private audit filters use Vietnam midnight, identity, action and pagination',async()=>{
 const identity=(await call('/api/state',owner)).data.actor;
 for(const who of [dev,cl,bio,inst]){
  const res=await call('/api/state',who);assert.equal(res.status,200);
  assert.deepEqual(res.data.audit,[]);
  assert(!JSON.stringify(res.data).includes(identity.id));assert(!JSON.stringify(res.data).includes(owner[0]));
  const denied=await call('/api/audit?from=2027-01-01',who);
  assert.equal(denied.status,403);assert(!/owner/i.test(JSON.stringify(denied.data)));
 }
 const insert=env.DB.raw.prepare('INSERT INTO audit(id,actor_id,actor_label,action,detail,created_at) VALUES(?,?,?,?,?,?)');
 const add=(date,user=identity.id,action='QA audit')=>insert.run(crypto.randomUUID(),user,'QA',action,'test',date);
 add('2026-12-31T16:59:59.999Z');add('2027-01-01T17:00:00.000Z');
 add('2027-01-01T10:00:00.000Z','anonymous');add('2027-01-01T10:00:00.000Z',identity.id,'skip');
 for(let i=0;i<100;i++)add('2026-12-31T17:00:00.000Z');
 add('2027-01-01T16:59:59.999Z');
 const url='/api/audit?from=2027-01-01&to=2027-01-01&action=QA%20audit&actorId='+identity.id;
 const first=(await call(url,owner)).data;assert.equal(first.rows.length,100);assert(first.next);
 const last=(await call(url+'&before='+first.next,owner)).data;assert.equal(last.rows.length,1);assert.equal(last.next,null);
 assert.equal(first.rows[0].createdAt,'2027-01-01T16:59:59.999Z');
 assert.equal(last.rows[0].createdAt,'2026-12-31T17:00:00.000Z');
 for(const q of ['from=2027-02-29','from=2027-01-02&to=2027-01-01'])assert.equal((await call('/api/audit?'+q,owner)).status,400);
});

test('mock Google OAuth: wrong account denied, encrypted refresh, resumable upload, verified file and scoped download',async()=>{
 const saved=globalThis.fetch,remote=new Map(),sessions=new Map();let signInEmail='wrong@example.test',seq=0,failNextUpload=false;const calls=[];
 globalThis.fetch=async(url,opt={})=>{
  const u=new URL(url),method=opt.method||'GET';calls.push({path:u.pathname,method});
  const json=(x,status=200)=>new Response(JSON.stringify(x),{status,headers:{'Content-Type':'application/json'}});
  if(u.origin==='https://oauth2.googleapis.com')return json({access_token:'mock-access-value',refresh_token:'mock-refresh-value',scope:'openid email https://www.googleapis.com/auth/drive.file'});
  if(u.origin==='https://openidconnect.googleapis.com')return json({email:signInEmail,email_verified:true});
  if(u.pathname==='/drive/v3/about')return json({user:{emailAddress:'drive@example.test'},storageQuota:{limit:'15000000000',usage:'10000000'}});
  if(u.pathname==='/drive/v3/files/generateIds')return json({ids:['drive-id-'+(++seq)]});
  if(u.pathname==='/drive/v3/files'&&method==='GET'){return json({files:[...remote.values()].filter(f=>f.appProperties?.ifsBackup).map(({bytes,...metadata})=>metadata)});}
  if(u.pathname.startsWith('/drive/v3/files/')&&method==='GET'){
   const id=decodeURIComponent(u.pathname.split('/').at(-1)),f=remote.get(id);if(!f)return json({},404);
   if(u.searchParams.get('alt')==='media')return new Response(f.bytes,{status:200});
   const {bytes,...metadata}=f;return json(metadata);
  }
  if(u.pathname==='/drive/v3/files'&&method==='POST'){const f=JSON.parse(opt.body);if(remote.has(f.id))return json({},409);remote.set(f.id,f);return json(f);}
  if(u.pathname==='/upload/drive/v3/files'&&method==='POST'){const f=JSON.parse(opt.body);sessions.set(f.id,f);return new Response(null,{headers:{Location:'https://www.googleapis.com/upload-session/'+f.id}});}
  if(u.pathname.startsWith('/upload-session/')&&method==='PUT'){if(failNextUpload){failNextUpload=false;return json({},503);}const id=u.pathname.split('/').at(-1),f=sessions.get(id);assert(f);const bytes=await opt.body.arrayBuffer();const meta={...f,size:String(bytes.byteLength),mimeType:opt.headers['Content-Type']};remote.set(id,{...meta,bytes});return json(meta);}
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
  failNextUpload=true;assert.equal((await call('/api/upload',cl,fileData())).status,502);assert.equal((await call('/api/evidence/'+id,cl)).status,404);
  const first=await call('/api/upload',cl,fileData());assert.equal(first.status,200);assert.equal(first.data.id,id);
  assert.equal((await call('/api/upload',cl,fileData())).status,200);
  assert.equal([...remote.values()].filter(f=>f.appProperties?.ifsEvidence===id).length,1);
  assert.equal((await call('/api/evidence/'+id,cl)).status,404);
  assert.equal((await mut(cl,'report',{id:reportId,kpiId:ks.id,values:[97],notes:'test with evidence',date:'2027-01-20',fileIds:[id]})).status,200);
  // Simulate a lost acknowledgement after commit and repeat with the original ID.
  const replay={id:reportId,kpiId:ks.id,values:[97],notes:'test with evidence',date:'2027-01-20',fileIds:[id]};
  assert.equal((await mut(cl,'report',replay)).data.duplicate,true);
  for(const edit of [{notes:'changed'},{values:[99]},{date:'2027-01-21'},{fileIds:[]}]){
    assert.equal((await mut(cl,'report',{...replay,...edit})).status,409);
  }
  assert.equal(env.DB.raw.prepare('SELECT COUNT(*) n FROM reports WHERE id=?').get(reportId).n,1);
  const get=await worker.fetch(request('/api/evidence/'+id,cl),env);assert.equal(get.status,200);assert.equal(await get.text(),'SYNTHETIC TEST BYTES');
  for(const u of [cl,inst,dev])assert.equal((await call('/api/backup/offline',u,{})).status,403);
  const offline=await call('/api/backup/offline',owner,{});
  assert.equal(offline.status,200);assert.equal(JSON.parse(offline.data.payload).format,'IFS-KPI-ENCRYPTED-1');
  assert(offline.data.files.some(([key])=>key===id));
  const manifest=await call('/api/backup/evidence',owner);assert.equal(manifest.status,200);assert.equal(manifest.data.format,'IFS-KPI-EVIDENCE-MANIFEST-1');assert(manifest.data.files.some(f=>f.id===id&&f.filename===id+'.bin'));assert.equal((await call('/api/backup/evidence',dev)).status,403);assert.equal((await call('/api/backup/evidence',cl)).status,403);
  const info=[...remote.values()].find(f=>f.appProperties?.ifsEvidence===id),originalBytes=info.bytes;
  info.bytes=new Uint8Array(originalBytes.byteLength).fill(42).buffer;
  assert.equal((await call('/api/evidence/'+id,cl)).status,409);
  info.bytes=originalBytes;info.trashed=true;
  assert.equal((await call('/api/evidence/'+id,cl)).status,409);info.trashed=false;
  assert.equal((await call('/api/evidence/'+id,bio)).status,404);
  const iv=await worker.fetch(request('/api/evidence/'+id,inst),env);assert.equal(iv.status,200);assert.equal(await iv.text(),'SYNTHETIC TEST BYTES');
  assert.throws(()=>env.DB.raw.prepare("UPDATE evidence SET name='tamper' WHERE id=?").run(id),/immutable/);
  const crossState=(await call('/api/state',bio)).data;assert(crossState.reports.some(r=>r.id===reportId&&r.values[0]===97));assert.equal(crossState.reports.find(r=>r.id===reportId).files.length,0);assert(!JSON.stringify(crossState).includes(id));
  assert.equal((await call('/api/state',cl)).data.reports.find(r=>r.id===reportId).files[0].id,id);
  assert.equal((await call('/api/state',owner)).data.drive.connected,true);
  // Test maximum upload boundary and multiple files without touching production.
  const largeId=crypto.randomUUID(),largeReport=crypto.randomUUID(),largeBytes=new Uint8Array(19*1024*1024).fill(123);
  const uploadForm=(file,id=crypto.randomUUID(),rid=largeReport)=>{const f=new FormData();for(const [k,v] of Object.entries({id,reportId:rid,kpiId:ks.id,file}))f.append(k,v);return f;};
  assert.equal((await call('/api/upload',cl,uploadForm(new File([new Uint8Array(21*1024*1024)],'oversize.bin')))).status,400);
  assert.equal((await call('/api/upload',cl,uploadForm(new File([largeBytes],'large.bin'),largeId))).status,200);
  assert.equal((await mut(cl,'report',{id:largeReport,kpiId:ks.id,values:[98],notes:'large test',date:'2027-01-21',fileIds:[largeId]})).status,200);
  const largeResponse=await worker.fetch(request('/api/evidence/'+largeId,cl),env);
  assert.deepEqual(new Uint8Array(await largeResponse.arrayBuffer()),largeBytes);
  const multi=crypto.randomUUID(),fileIds=[];for(let i=0;i<10;i++){const id=crypto.randomUUID();fileIds.push(id);assert.equal((await call('/api/upload',cl,uploadForm(new File(['QA '+i],'fixture-'+i+'.txt'),id,multi))).status,200);}
  assert.equal((await call('/api/upload',cl,uploadForm(new File(['over'],'eleven.txt'),crypto.randomUUID(),multi))).status,413);
  assert.equal((await mut(cl,'report',{id:multi,kpiId:ks.id,values:[99],notes:'10 files',date:'2027-01-22',fileIds})).status,200);
  // Real backend logic against a mocked Drive; restore into an independently empty database.
  const qaUser='backup.test@ifs.example';
  const qa=await mut(owner,'create-account',{username:qaUser,name:'Backup test',role:'unit',unitId:'IT'});assert.equal(qa.status,200);const qaPassword=qa.data.credential.password;assert.equal((await call('/api/login',null,qa.data.credential)).status,200);
  assert.equal((await call('/api/backup/create',dev,{})).status,403);
  assert.equal((await call('/api/backup/list',cl)).status,403);
  assert.equal((await call('/api/backup/weekly',dev,{})).status,403);
  const weekly=await Promise.all([call('/api/backup/weekly',owner,{}),call('/api/backup/weekly',owner,{})]);
  assert.equal(weekly.filter(r=>r.data.verified).length,1);assert.equal(weekly.filter(r=>r.data.skipped).length,1);
  assert.equal((await call('/api/backup/weekly',owner,{})).data.skipped,true);
  const insertAudit=env.DB.raw.prepare("INSERT INTO audit VALUES(?,?,?,?,?,?)");
  for(let i=0;i<4200;i++)insertAudit.run(crypto.randomUUID(),'qa','QA','Large fixture','X'.repeat(155),'2026-01-01T00:00:00Z');
  const created=await call('/api/backup/create',owner,{});assert.equal(created.status,200,JSON.stringify(created.data));assert.equal(created.data.verified,true);assert.equal(created.data.summary.restoreReady,true);assert.equal(created.data.summary.official2027,77);
  const backupId=created.data.id,backup=remote.get(backupId);assert(backup?.bytes);
  assert((await call('/api/backup/list',owner)).data.files.some(f=>f.id===backupId));
  assert.equal((await call('/api/backup/verify',owner,{id:backupId})).data.verified,true);
  assert.equal((await call('/api/backup/drill',dev,{id:backupId})).status,403);
  const drill=await call('/api/backup/drill',owner,{id:backupId});
  assert.equal(drill.data.verifiedTables,11);
  assert.equal(drill.data.checked,3);
  let cursor=drill.data.next;
  const page=(offset,digest=drill.data.digest)=>call('/api/backup/drill',owner,{id:backupId,offset,digest});
  assert.equal((await page(cursor,'changed')).status,409);
  assert.equal((await page(-1)).status,400);
  let checked=drill.data.checked;
  while(cursor!==null){
   assert.equal(cursor,checked);
   const part=await page(cursor);assert.equal(part.status,200);
   assert(part.data.checked>0&&part.data.checked<=3);
   checked+=part.data.checked;cursor=part.data.next;
  }
  assert.equal(checked,12);
  const last=[...remote.values()].find(f=>f.appProperties?.ifsEvidence===fileIds.at(-1));
  last.trashed=true;assert.equal((await page(9)).status,409);last.trashed=false;
  info.bytes=new Uint8Array(originalBytes.byteLength).fill(42).buffer;
  assert.equal((await call('/api/backup/drill',owner,{id:backupId})).status,409);
  info.bytes=originalBytes;
  assert.equal(env.DB.raw.prepare('SELECT count(*) n FROM dr_accounts').get().n,0);
  assert.equal((await call('/api/backup/verify',dev,{id:backupId})).status,403);
  const downloaded=await worker.fetch(request('/api/backup/download/'+backupId,owner),env);assert.equal(downloaded.status,200);const encrypted=await downloaded.text();
  assert(!encrypted.includes(qaPassword)&&!encrypted.includes(qaUser)&&!encrypted.includes('mock-refresh-value')&&JSON.parse(encrypted).format==='IFS-KPI-ENCRYPTED-1');
  const makeRestore=(data,confirm='KHOI PHUC CO SO DU LIEU TRONG')=>{const f=new FormData();f.append('backup',new File([data],'test.ifsbak'));f.append('confirm',confirm);return f;};
  assert.equal((await call('/api/backup/restore',owner,makeRestore(encrypted))).status,409);
  const recovery={...env,DB:new D1};
  const restore=async(user,data,confirmation)=>worker.fetch(request('/api/backup/restore',user,makeRestore(data,confirmation)),recovery);
  assert.equal((await restore(dev,encrypted)).status,403);
  assert.equal((await restore(owner,encrypted,'wrong')).status,400);
  const tampered=JSON.parse(encrypted);tampered.encrypted=tampered.encrypted.replace(/\.([A-Za-z0-9_-])/,(_,c)=>'.'+(c==='A'?'B':'A'));
  assert.equal((await restore(owner,JSON.stringify(tampered))).status,400);
  assert.equal(recovery.DB.raw.prepare('SELECT count(*) AS n FROM kpis').get().n,0);
  const restored=await restore(owner,encrypted);assert.equal(restored.status,200,await restored.clone().text());assert.equal((await restored.json()).summary.official2027,77);
  for(const table of ['units','years','accounts','kpis','local_credentials','reports','evidence','reviews','drive_config','drive_folders']){
    assert.deepEqual(recovery.DB.raw.prepare('SELECT * FROM '+table+' ORDER BY rowid').all(),env.DB.raw.prepare('SELECT * FROM '+table+' ORDER BY rowid').all(),table);
  }
  assert.equal(recovery.DB.raw.prepare('SELECT count(*) AS n FROM local_sessions').get().n,0);
  assert.equal(recovery.DB.raw.prepare("SELECT count(*) AS n FROM audit WHERE action='Large fixture'").get().n,4200);
  assert(created.data.summary.restoreStatements<45);
  const recoveryLogin=await worker.fetch(request('/api/login',null,{username:qaUser,password:qaPassword}),recovery);assert.equal(recoveryLogin.status,200);
  const recoveryCookie=recoveryLogin.headers.get('Set-Cookie').split(';')[0];
  const recoveredState=await worker.fetch(request('/api/state',null,undefined,{headers:{Cookie:recoveryCookie}}),recovery);assert.equal(recoveredState.status,200);
  assert.equal((await recoveredState.json()).kpis.length,154);
  for(const fid of [id,largeId,...fileIds]){
    const original=[...remote.values()].find(f=>f.appProperties?.ifsEvidence===fid);
    const response=await worker.fetch(request('/api/evidence/'+fid,cl),recovery);
    assert.equal(response.status,200);assert.deepEqual(await response.arrayBuffer(),original.bytes);
  }
  const recoveredFile=await worker.fetch(request('/api/evidence/'+id,cl),recovery);assert.equal(await recoveredFile.text(),'SYNTHETIC TEST BYTES');
  assert.equal((await restore(owner,encrypted)).status,409);
  // Remote metadata hash detects tampering before decryption.
  const original=backup.bytes;backup.bytes=new TextEncoder().encode(encrypted.replace(/.$/,' ')).buffer;
  assert.equal((await call('/api/backup/verify',owner,{id:backupId})).status,409);backup.bytes=original;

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
 const cred=provision.data.credential;assert.notEqual(cred.password,'12345678');assert(cred.password.length>=16);assert(!JSON.stringify(env.DB.raw.prepare('SELECT * FROM local_credentials').all()).includes(cred.password));
 const signin=async(c)=>worker.fetch(request('/api/login',null,c),env);
 const login=await signin(cred);assert.equal(login.status,200);const rawCookie=login.headers.get('Set-Cookie');assert.match(rawCookie,/HttpOnly; Secure; SameSite=Strict/);
 const cookie=rawCookie.split(';')[0],opts={headers:{Cookie:cookie}};
 let devState=await call('/api/state',null,undefined,opts);assert.equal(devState.data.actor.role,'dev');assert.equal(devState.data.actor.username,'dev-local');assert.equal(devState.data.actor.email,null);assert(!devState.data.accounts.some(a=>a.role==='owner'));
 const create=await call('/api/mutate',null,{action:'create-account',username:'unit-local',name:'Unit local',role:'unit',unitId:'TH'},opts);assert.equal(create.status,200);
 assert.equal((await call('/api/mutate',null,{action:'create-account',username:'forged-dev',name:'x',role:'dev'},opts)).status,403);
 const localLogin=await signin(create.data.credential);assert.equal(localLogin.status,200);const unitOpts={headers:{Cookie:localLogin.headers.get('Set-Cookie').split(';')[0]}};
 const unitState=await call('/api/state',null,undefined,unitOpts);assert.equal(unitState.data.kpis.length,154);assert.equal(unitState.data.units.length,6);
 const other=devState.data.kpis.find(k=>k.unitId!=='TH'&&k.year===2027);
 assert.equal((await call('/api/mutate',null,{action:'report',id:crypto.randomUUID(),kpiId:other.id,values:other.metrics.map(()=>null),notes:'test',date:'2027-01-20',fileIds:[]},unitOpts)).status,403);
 const localReview={action:'review',id:crypto.randomUUID(),kpiId:other.id,type:'request',message:'test local dev request'};
 assert.equal((await call('/api/mutate',null,localReview,opts)).status,200);
 assert.equal((await call('/api/mutate',null,{...localReview,id:crypto.randomUUID()},unitOpts)).status,403);
 const localReport={action:'report',lastReportId:latestId(other.id),id:crypto.randomUUID(),kpiId:other.id,values:other.metrics.map(()=>null),notes:'test local dev',date:'2027-01-20',fileIds:[]};
 assert.equal((await call('/api/mutate',null,localReport,opts)).status,403);
 assert.equal((await call('/api/mutate',null,localReport,{...opts,origin:'https://evil.example'})).status,403);
 const target=devState.data.actor.id;
 const reset=await mut(owner,'reset-password',{id:target});assert.equal(reset.status,200);assert.notEqual(reset.data.credential.password,cred.password);
 assert.equal((await call('/api/state',null,undefined,opts)).status,401);
 assert.equal((await signin(cred)).status,401);
 const newLogin=await signin(reset.data.credential);assert.equal(newLogin.status,200);const newOpts={headers:{Cookie:newLogin.headers.get('Set-Cookie').split(';')[0]}};
 assert.equal((await call('/api/logout',null,{},newOpts)).status,200);assert.equal((await call('/api/state',null,undefined,newOpts)).status,401);
 assert.equal((await mut(owner,'toggle-account',{id:target})).status,200);assert.equal((await signin(reset.data.credential)).status,401);
 const audit=env.DB.raw.prepare('SELECT * FROM audit').all();
 assert(!JSON.stringify(audit).includes(cred.password));assert(audit.some(x=>x.action==='Đăng nhập thành công'));assert(audit.some(x=>x.action==='Đăng nhập thất bại'));assert(audit.some(x=>x.action==='Đăng xuất'));
 for(let i=0;i<6;i++)await signin({username:'absent-user',password:'bad'});
 assert.equal((await signin({username:'absent-user',password:'bad'})).status,429);
});

test('two-field login and reset; no plaintext, old sessions revoked, protected roles',async()=>{
 const first='Custom-QA-Password-Alpha',second='Custom-QA-Password-Beta';
 const data={username:'chosen-qa',name:'QA custom',role:'unit',unitId:'LS'};
 assert.equal((await mut(dev,'create-account',{...data,password:'short'})).status,400);
 assert.equal((await mut(dev,'create-account',{...data,password:42})).status,400);
 const created=await mut(dev,'create-account',data);assert.equal(created.status,200);assert.equal(created.data.credential.password.length,18);
 const account=(await call('/api/state',owner)).data.accounts.find(a=>a.username===data.username);
 const mac=env.DB.raw.prepare('SELECT password_mac FROM local_credentials WHERE account_id=?').get(account.id).password_mac;
 assert.match(mac,/^v2\$100000\$/);assert(!mac.includes(first));
 const login=async password=>worker.fetch(request('/api/login',null,{username:data.username,password}),env);
 const r=await login(created.data.credential.password);assert.equal(r.status,200);const opts={headers:{Cookie:r.headers.get('Set-Cookie').split(';')[0]}};
 assert.equal((await call('/api/state',null,undefined,opts)).data.actor.role,'unit');
 assert.equal((await mut(inst,'reset-password',{id:account.id,password:second})).status,403);
 assert.equal((await call('/api/mutate',null,{action:'reset-password',id:account.id,password:second},opts)).status,403);
 assert.equal((await mut(dev,'reset-password',{id:account.id,password:'too-short'})).status,400);
 const reset=await mut(dev,'reset-password',{id:account.id});assert.equal(reset.status,200);assert.notEqual(reset.data.credential.password,created.data.credential.password);
 assert.equal((await call('/api/state',null,undefined,opts)).status,401);
 assert.equal((await login(first)).status,401);assert.equal((await login(reset.data.credential.password)).status,200);
 assert(!JSON.stringify(env.DB.raw.prepare('SELECT * FROM audit').all()).includes(second));
 assert(!JSON.stringify((await call('/api/state',owner)).data).includes(second));
 const protectedAccount=(await call('/api/state',owner)).data.accounts.find(a=>a.role==='owner');
 assert.equal((await mut(dev,'reset-password',{id:protectedAccount.id,password:second})).status,403);
});

test('username dot and @; cross-client shared revision and stale report guard',async()=>{
 const oldUnit=(await call('/api/state',owner)).data.accounts.find(x=>x.email===cl[0]);
 assert.equal((await mut(owner,'toggle-account',{id:oldUnit.id})).status,200);
 const created=await mut(owner,'create-account',{username:'QA.Sync@IFS.Example',name:'QA shared',role:'unit',unitId:'CL'});
 assert.equal(created.status,200);assert.equal(created.data.credential.username,'qa.sync@ifs.example');
 assert.equal((await mut(owner,'create-account',{username:'bad@@ifs',name:'bad',role:'unit',unitId:'CL'})).status,400);
 assert.equal((await mut(owner,'create-account',{username:'QA.SYNC@IFS.EXAMPLE',name:'duplicate',role:'unit',unitId:'CL'})).status,409);
 const logged=await worker.fetch(request('/api/login',null,{...created.data.credential,username:'QA.Sync@IFS.Example'}),env);assert.equal(logged.status,200);
 const opts={headers:{Cookie:logged.headers.get('Set-Cookie').split(';')[0],'CF-Connecting-IP':'192.0.2.1'}};
 const initial=(await call('/api/state',null,undefined,opts)).data, k=initial.kpis.find(k=>k.year===2027&&k.unitId==='CL');
 const last=initial.reports.filter(r=>r.kpiId===k.id).at(-1)?.id??null;
 const updated={id:crypto.randomUUID(),kpiId:k.id,values:[99],notes:'second client',date:'2027-01-23',fileIds:[],lastReportId:last};
 assert.equal((await mut(inst,'report',updated)).status,200);
 const rev=(await call('/api/revision',null,undefined,opts)).data.revision;assert(rev>initial.rev);
 assert.equal((await call('/api/revision',null)).status,401);
 const stale={...updated,id:crypto.randomUUID(),values:[90]};
 const missing={...stale};delete missing.lastReportId;
 assert.equal((await call('/api/mutate',null,{action:'report',...missing},opts)).status,400);
 assert.equal((await call('/api/revision',null,undefined,opts)).data.actorId,initial.actor.id);
 assert.equal((await call('/api/state',null,undefined,{headers:{...opts.headers,'X-IFS-Actor':'incorrect'}})).status,409);
 assert.equal((await call('/api/mutate',null,{action:'report',...stale},opts)).status,409);
 const latestState=(await call('/api/state',null,undefined,opts)).data;
 assert.equal(latestState.reports.filter(r=>r.kpiId===k.id).at(-1).id,updated.id);
 assert.equal((await call('/api/mutate',null,{action:'report',...stale,lastReportId:updated.id},opts)).status,200);
 const other=(await call('/api/state',inst)).data;assert.equal(other.reports.filter(r=>r.kpiId===k.id).at(-1).id,stale.id);
});

test('six units concurrently submit distinct synthetic reports: conflict retries preserve every revision',async()=>{
 const isolated={...env,DB:new D1};
 const send=async(user,path,body)=>{const r=await worker.fetch(request(path,user,body),isolated);return{status:r.status,data:await r.json()};};
 assert.equal((await send(owner,'/api/init',{})).status,200);
 const fixtures=[];
 for(const u of catalog.units){
  const actor=['test-'+u.id+'@example.test','principal-'+u.id];
  assert.equal((await send(owner,'/api/mutate',{action:'create-account',email:actor[0],role:'unit',name:'Synthetic '+u.id,unitId:u.id})).status,200);
  assert.equal((await send(actor,'/api/activate',{})).status,200);
  const k=catalog.kpis.find(k=>k.unitId===u.id);
  fixtures.push({actor,body:{action:'report',id:crypto.randomUUID(),kpiId:k.id,lastReportId:null,values:k.metrics.map(()=>null),notes:'Synthetic load fixture',date:'2027-01-01',fileIds:[]}});
 }
 const first=await Promise.all(fixtures.map(f=>send(f.actor,'/api/mutate',f.body)));
 assert(first.every(x=>[200,409].includes(x.status)),JSON.stringify(first));assert(first.some(x=>x.status===200));
 for(let i=0;i<fixtures.length;i++)if(first[i].status===409){const f=fixtures[i];assert.equal((await send(f.actor,'/api/mutate',f.body)).status,200);}
 const state=(await send(owner,'/api/state')).data;assert.equal(state.reports.length,6);assert.equal(new Set(state.reports.map(x=>x.kpiId)).size,6);assert.equal(state.kpis.length,77);
});

test('annual target import atomically updates only a new year and rejects incomplete, stale or unauthorized requests',async()=>{
 const isolated={...env,DB:new D1};
 const send=async(actor,action,payload={})=>{const r=await worker.fetch(request('/api/mutate',actor,{action,...payload}),isolated);return{status:r.status,data:await r.json()};};
 assert.equal((await worker.fetch(request('/api/init',owner,{}),isolated)).status,200);
 assert.equal((await send(owner,'clone-year',{from:2027,to:2028})).status,200);
 const get=async()=>await (await worker.fetch(request('/api/state',owner),isolated)).json();
 const before=await get(),ks=before.kpis.filter(k=>k.year===2028);
 const targets=ks.flatMap(k=>k.metrics.map((m,i)=>({code:k.code,index:i+1,target:m.target,label:m.label})));
 const changed=targets.find(x=>typeof x.target==='number'&&x.target>1&&x.target<100);assert(changed);changed.target=changed.target-1;
 const input={year:2028,expectedRevision:before.rev,reason:'Synthetic annual import',targets};
 assert.equal((await send(owner,'import-targets',{...input,year:2027})).status,409);
 assert.equal((await send(owner,'import-targets',{...input,expectedRevision:before.rev-1})).status,409);
 assert.equal((await send(owner,'import-targets',{...input,targets:targets.slice(1)})).status,400);
 assert.equal((await send(owner,'import-targets',{...input,targets:[...targets.slice(1),targets[1]]})).status,400);
 assert.equal((await send(owner,'import-targets',{...input,targets:targets.map((t,i)=>i===0?{...t,label:'incorrect'}:t)})).status,400);
 const imported=await send(owner,'import-targets',input);assert.equal(imported.status,200,JSON.stringify(imported.data));
 const after=await get();assert.deepEqual(after.kpis.filter(k=>k.year===2027),before.kpis.filter(k=>k.year===2027));assert.equal(after.kpis.find(k=>k.year===2028&&k.code===changed.code).metrics[changed.index-1].target,changed.target);assert.equal(after.reports.length,0);
 const k=after.kpis.find(k=>k.year===2028);const report=await send(owner,'report',{id:crypto.randomUUID(),kpiId:k.id,lastReportId:null,values:k.metrics.map(()=>null),notes:'QA',date:'2028-01-01',fileIds:[]});assert.equal(report.status,200,JSON.stringify(report.data));
 const final=await get();assert.equal((await send(owner,'import-targets',{...input,expectedRevision:final.rev})).status,409);
});
test('isolated online drill uses four login sessions, rejects conflict and clears test data',async()=>{
 const before=env.DB.raw.prepare('SELECT * FROM reports').all();
 assert.equal((await call('/api/qa',dev,{step:'start'})).status,403);
 const {run}=(await call('/api/qa',owner,{step:'start'})).data;
 const calls=await Promise.all([0,1,2,3].map(index=>call('/api/qa',owner,{step:'send',index,run})));
 assert.equal(calls.filter(r=>r.data.conflict).length,1,JSON.stringify(calls));
 assert.deepEqual((await call('/api/qa',owner,{step:'finish',run})).data,{sessions:4,saved:3,distinct:3});
 assert.deepEqual(env.DB.raw.prepare('SELECT * FROM reports').all(),before);
 assert.equal(env.DB.raw.prepare('SELECT count(*) n FROM qa_accounts').get().n,0);
});

import {gateway} from '../cloudflare/worker.js'
test('edge on two hostnames: anonymous login, shared data, evidence, conflict and logout',async()=>{
 const sandbox={...env,DB:new D1()}
 const post=async(path,user,body)=>worker.fetch(request(path,user,body),sandbox)
 assert.equal((await post('/api/init',owner,{})).status,200)
 const before=sandbox.DB.raw.prepare("SELECT * FROM kpis ORDER BY id").all()
 assert.equal(before.length,77)
 const names=['unit.qa@lab','institute.qa']
 const credentials=[]
 for(const [i,username] of names.entries()){
  const r=await post('/api/mutate',owner,{action:'create-account',username,name:'QA '+i,role:i?'institute':'unit',unitId:i?null:catalog.units[0].id})
  assert.equal(r.status,200)
  credentials.push((await r.json()).credential)
 }
 const hosts=['https://qa.workers.dev','https://qa.example.test']
 const cookies=['','']
 let fileSeen=false
 const send=async(url,opts)=>{
  assert.equal(new URL(url).origin,origin)
  assert.ok(!opts.headers.has('oai-authenticated-user-id'))
  assert.ok(!opts.headers.has('authorization'))
  assert.ok(!opts.headers.get('cookie')?.includes('unrelated'))
  if(url.endsWith('/api/upload')){
   const form=await new Request(url,{...opts,duplex:'half'}).formData()
   assert.equal(await form.get('file').text(),'fixture')
   fileSeen=true
   return Response.json({ok:true})
  }
  return worker.fetch(new Request(url,{...opts,duplex:'half'}),sandbox)
 }
 const invoke=async(i,path,body)=>{
  const headers={'Cookie':'unrelated=sample; '+cookies[i],Origin:hosts[i]}
  if(body&&!(body instanceof FormData))headers['Content-Type']='application/json'
  const response=await gateway(new Request(hosts[i]+path,{method:body?'POST':'GET',headers,body:body instanceof FormData?body:JSON.stringify(body)}),origin,send)
  if(response.headers.has('set-cookie')){
   const cookie=response.headers.get('set-cookie')
   assert.match(cookie,/HttpOnly; Secure; SameSite=Strict/)
   assert.doesNotMatch(cookie,/Domain=/i)
   cookies[i]=cookie.split(';')[0]
  }
  return response
 }
 for(const i of [0,1]){
  assert.equal((await invoke(i,'/api/state')).status,401)
  assert.equal((await invoke(i,'/api/login',credentials[i])).status,200)
  assert.equal((await (await invoke(i,'/api/session')).json()).authorized,true)
 }
 assert.notEqual(cookies[0],cookies[1])
 // Clone into a synthetic year so no submission targets the original catalog.
 assert.equal((await post('/api/mutate',owner,{action:'clone-year',from:2027,to:2099})).status,200)
 const state=await (await invoke(0,'/api/state')).json()
 const k=state.kpis.find(k=>k.year===2099&&k.unitId===catalog.units[0].id)
 const data={action:'report',id:crypto.randomUUID(),lastReportId:null,kpiId:k.id,values:k.metrics.map(()=>null),notes:'QA',date:'2099-01-01',fileIds:[]}
 assert.equal((await invoke(0,'/api/mutate',data)).status,200)
 assert.ok((await (await invoke(1,'/api/state')).json()).reports.some(r=>r.id===data.id))
 assert.equal((await invoke(1,'/api/mutate',{...data,id:crypto.randomUUID()})).status,409)
 const form=new FormData()
 form.set('file',new File(['fixture'],'sample.txt'))
 assert.equal((await invoke(0,'/api/upload',form)).status,200)
 assert.equal(fileSeen,true)
 for(const i of [0,1]){
  assert.equal((await invoke(i,'/api/backup/list')).status,404)
  assert.equal((await invoke(i,'/api/logout',{})).status,200)
  assert.equal((await invoke(i,'/api/state')).status,401)
 }
 assert.deepEqual(sandbox.DB.raw.prepare('SELECT * FROM kpis WHERE year=2027 ORDER BY id').all(),before)
})

test('12 isolated sessions race on three targets for three rounds without silent overwrites',async()=>{
 const before=env.DB.raw.prepare('SELECT * FROM reports').all();
 for(let round=0;round<3;round++){
  const {run}=(await call('/api/qa',owner,{step:'start'})).data;
  const replies=await Promise.all(Array.from({length:12},(_,index)=>call('/api/qa',owner,{step:'send',run,index})));
  const result=await call('/api/qa',owner,{step:'finish',run});
  assert.deepEqual(result.data,{sessions:12,saved:3,distinct:3});
  assert.equal(replies.filter(r=>r.data.conflict).length,9,JSON.stringify(replies));
  assert.equal(env.DB.raw.prepare('SELECT count(*) n FROM qa_accounts').get().n,0);
 }
 assert.deepEqual(env.DB.raw.prepare('SELECT * FROM reports').all(),before);
});

test('mobile preview can read the dashboard but never upload, write or retrieve evidence',async()=>{
 const lab={...env,DB:new D1};
 const send=(path,user,body,headers={})=>worker.fetch(request('/api/'+path,user,body,{headers}),lab);
 assert.equal((await send('init',owner,{})).status,200);
 const credentials={username:'qa.edge@example.test'};
 const issued=await send('mutate',owner,{action:'create-account',name:'Mobile preview',role:'unit',unitId:'CL',...credentials});assert.equal(issued.status,200);
 const login=await send('login',null,(await issued.json()).credential);
 const headers={Cookie:login.headers.get('Set-Cookie').split(';')[0]};
 const state=await (await send('state',null,undefined,headers)).json();
 assert.equal(state.kpis.length,77);assert.equal(state.actor.previewOnly,true);
 const k=state.kpis.find(k=>k.unitId==='CL');
 const {canReport,canSeeEvidence}=await import('../web/model.js');
 assert.equal(canReport(state.actor,k,state),false);assert.equal(canSeeEvidence(state.actor,k),false);
 const body={action:'report',id:crypto.randomUUID(),kpiId:k.id,values:k.metrics.map(()=>1),notes:'denied',date:'2027-01-01',lastReportId:null,fileIds:[]};
 for(const [path,data] of [['mutate',body],['upload',new FormData()],['evidence/'+crypto.randomUUID(),undefined]])assert.equal((await send(path,null,data,headers)).status,403);
 assert.equal((await send('logout',null,{},headers)).status,200);
 assert.equal((await send('state',null,undefined,headers)).status,401);
});

test('self service, revocation, archive, owner-only history and dev protection',async()=>{
 const issue=await mut(dev,'create-account',{username:'staff.test',name:'Staff',role:'unit',unitId:'TN'});
 const c=issue.data.credential,current=c.password,password=crypto.randomUUID();
 const auth=d=>worker.fetch(request('/api/login',null,d),env);
 const session=r=>({headers:{Cookie:r.headers.get('Set-Cookie').split(';')[0]}});
 assert.equal((await auth({...c,password:'wrong'})).status,401);
 const opts=session(await auth(c));
 assert.deepEqual(Object.keys(c).sort(),['password','username']);
 const id=(await call('/api/state',null,undefined,opts)).data.actor.id;
 const change=current=>call('/api/mutate',null,{action:'change-password',current,password},opts);
 assert.equal((await change('wrong')).status,403);
 assert.equal((await change(current)).status,200);
 assert.equal((await call('/api/state',null,undefined,opts)).status,401);
 const after=session(await auth({username:c.username,password}));
 assert.equal((await mut(dev,'archive-account',{id})).status,200);
 assert.equal((await call('/api/state',null,undefined,after)).status,401);
 assert.equal((await mut(dev,'toggle-account',{id})).status,403);
 const state=(await call('/api/state',owner)).data;
 for(const a of state.accounts.filter(a=>['dev','owner'].includes(a.role)))for(const action of ['reset-password','archive-account','toggle-account'])assert.equal((await mut(dev,action,{id:a.id})).status,403);
 assert.equal((await call('/api/audit',dev)).status,403);
 const history=(await call('/api/audit',owner)).data;
 assert(history.rows.some(row=>row.action==='Tự đổi mật khẩu'&&row.actorId===id));
 for(const secret of [password,current])assert(!JSON.stringify(history).includes(secret));
});
test('owner can page beyond 1000 rows',async()=>{
 const row=env.DB.raw.prepare('SELECT * FROM audit LIMIT 1').get();
 const insert=env.DB.raw.prepare('INSERT INTO audit(id,actor_id,actor_label,action,detail,created_at) VALUES(?,?,?,?,?,?)');
 for(let i=0;i<1001;i++)insert.run(crypto.randomUUID(),row.actor_id,row.actor_label,'QA','sample',row.created_at);
 let before='',seen=new Set();
 do{
  const {data,status}=await call('/api/audit'+(before?'?before='+before:''),owner);
  assert.equal(status,200);
  for(const r of data.rows){assert(!seen.has(r.cursor));seen.add(r.cursor)}
  before=data.next;
 }while(before);
 assert.equal(seen.size,env.DB.raw.prepare('SELECT count(*) AS n FROM audit').get().n);
});
test('shared unit account: optional change, repeated login, reset, replacement and reactivation',async()=>{
 const db={...env,DB:new D1()};
 const post=(path,user,data,headers)=>worker.fetch(request('/api/'+path,user,data,{headers}),db);
 await post('init',owner,{});
 const issue=username=>post('mutate',owner,{action:'create-account',name:'Example',role:'unit',unitId:'CL',username});
 const login=c=>post('login',null,c);
 const c=(await (await issue('center-one')).json()).credential;
 assert.equal((await issue('duplicate')).status,409);
 assert.equal((await login({...c,password:''})).status,401);
 const first=await login(c);assert.equal(first.status,200);
 const headers={Cookie:first.headers.get('Set-Cookie').split(';')[0]};
 const id=(await (await post('state',null,undefined,headers)).json()).actor.id;
 assert.equal((await login(c)).status,200);
 const password=crypto.randomUUID();
 const change={action:'change-password',password,current:c.password};
 assert.equal((await post('mutate',null,{...change,current:'wrong'},headers)).status,403);
 assert.equal((await post('mutate',null,change,headers)).status,200);
 assert.equal((await login({username:c.username,password})).status,200);
 const reset=(await (await post('mutate',owner,{action:'reset-password',id})).json()).credential;
 assert.notEqual(reset.password,c.password);assert.equal(reset.username,c.username);
 assert.equal((await login({...c,password})).status,401);
 assert.equal((await login(reset)).status,200);
 const toggle=()=>post('mutate',owner,{action:'toggle-account',id});
 assert.equal((await toggle()).status,200);
 assert.equal((await issue('replacement')).status,200);
 assert.equal((await toggle()).status,409);
});

test('successful shared sign-ins do not consume the failure budget',async()=>{
 const local={...env,DB:new D1()};
 const post=(path,user,data)=>worker.fetch(request('/api/'+path,user,data),local);
 await post('init',owner,{});
 const c=(await (await post('mutate',owner,{action:'create-account',name:'Group',username:'shared.unit',role:'unit',unitId:'CL'})).json()).credential;
 const wrong=()=>post('login',null,{...c,password:'wrong'});
 for(let i=0;i<5;i++)assert.equal((await wrong()).status,401);
 for(let i=0;i<8;i++)assert.equal((await post('login',null,c)).status,200);
 assert.equal((await wrong()).status,401);
 assert.equal((await wrong()).status,429);
});

test('verified enrollment, shared sign-in, management rights, restrictions and revocation',async()=>{
 const local={...env,DB:new D1};
 const invoke=(path,user,body,opts)=>worker.fetch(request('/api/'+path,user,body,opts),local);
 assert.equal((await invoke('init',owner,{})).status,200);
 const username=owner[0],password=crypto.randomUUID(),enroll={action:'enroll-password',password};
 assert.equal((await invoke('mutate',owner,{action:'create-account',role:'dev',name:'Staff',email:dev[0]})).status,200);
 assert.equal((await invoke('activate',dev,{})).status,200);
 assert.equal((await invoke('mutate',dev,{action:'create-account',role:'institute',name:'IFS',username})).status,409);
 assert.equal((await invoke('mutate',dev,enroll)).status,403);
 assert.equal((await invoke('mutate',null,enroll)).status,401);
 assert.equal((await invoke('mutate',owner,{...enroll,password:'12345678'})).status,400);
 assert.equal((await invoke('mutate',owner,enroll)).status,200);
 const management={action:'management',operation:'audit',query:'action='+encodeURIComponent('Kích hoạt đăng nhập chung')};
 assert.equal((await invoke('mutate',dev,management)).status,403);
 const signin=await invoke('login',null,{username,password});
 assert.equal(signin.status,200);
 const opts={headers:{Cookie:signin.headers.get('Set-Cookie').split(';')[0]}};
 const state=await (await invoke('state',null,undefined,opts)).json();
 assert.equal(state.actor.role,'owner');assert.equal(state.actor.authKind,'local');assert.equal(state.actor.email,username);
 assert.equal(state.actor.id,(await (await invoke('state',owner)).json()).actor.id);
 const post=body=>invoke('mutate',null,body,opts);
 assert.equal((await post(enroll)).status,403);
 const log=await (await post(management)).json();assert.equal(log.rows.length,1);
 assert.equal((await post({...management,operation:'backup/offline'})).status,200);
 assert.equal((await post({...management,operation:'mutate'})).status,400);
 assert.equal((await post({action:'create-account',role:'dev',name:'New dev',username:'new.dev'})).status,200);
 assert(!JSON.stringify(await (await invoke('state',dev)).json()).includes(username));
 assert(!JSON.stringify(state).includes(password));
 const next=crypto.randomUUID();
 assert.equal((await post({action:'change-password',password:next,current:password})).status,200);
 assert.equal((await post(management)).status,401);
 assert.equal((await invoke('login',null,{username,password})).status,401);
 assert.equal((await invoke('login',null,{username,password:next})).status,200);
});

test('shared gateway passes password session and filtered audit with no identity forwarding',async()=>{
 const local={...env,DB:new D1},host='https://edge.example.test',password=crypto.randomUUID();
 await worker.fetch(request('/api/init',owner,{}),local);
 assert.equal((await worker.fetch(request('/api/mutate',owner,{action:'enroll-password',password}),local)).status,200);
 let cookie='';
 const post=async(path,data)=>{
  const headers={Origin:host,'Content-Type':'application/json',Cookie:cookie};
  const response=await gateway(new Request(host+'/api/'+path,{method:'POST',headers,body:JSON.stringify(data)}),origin,(url,opts)=>worker.fetch(new Request(url,{...opts,duplex:'half'}),local));
  if(response.headers.has('set-cookie'))cookie=response.headers.get('set-cookie').split(';')[0];
  return response;
 };
 const log={action:'management',operation:'audit',query:'action='+encodeURIComponent('Đăng nhập thành công')};
 assert.equal((await post('mutate',log)).status,401);
 assert.equal((await post('login',{username:owner[0],password})).status,200);
 const rows=(await (await post('mutate',log)).json()).rows;
 assert.equal(rows.length,1);assert.equal(rows[0].action,'Đăng nhập thành công');
 assert.equal((await post('logout',{})).status,200);
 assert.equal((await post('mutate',log)).status,401);
});

test('v0.20 opt-in sessions expire server-side, logout and account controls revoke them',async()=>{
 const db={...env,DB:new D1},send=(path,user,body,cookie)=>worker.fetch(request('/api/'+path,user,body,{headers:cookie?{Cookie:cookie}:{}}),db);
 await send('init',owner,{});
 assert.equal((await send('session')).headers.get('X-IFS-Session-Days'),'30');
 const username='demo.session';
 const created=await (await send('mutate',owner,{action:'create-account',name:'QA',role:'institute',username})).json();
 const id=db.DB.raw.prepare('SELECT account_id FROM local_credentials WHERE username=?').get(username).account_id;
 let password=created.credential.password;
 async function sign(keepSession){
  const age=keepSession===true?2592000:43200;
  const res=await send('login',null,{username,password,keepSession});
  assert.equal(res.status,200);const raw=res.headers.get('Set-Cookie');
  assert.match(raw,new RegExp('HttpOnly; Secure; SameSite=Strict; Max-Age='+age+'$'));
  const expires=db.DB.raw.prepare('SELECT expires_at FROM local_sessions ORDER BY rowid DESC LIMIT 1').get().expires_at;
  assert(Math.abs(expires-Math.floor(Date.now()/1000)-age)<3);
  return raw.split(';')[0];
 }
 const expired=await sign();db.DB.raw.exec('UPDATE local_sessions SET expires_at=0');
 const revoked=async cookie=>assert.equal((await send('state',null,undefined,cookie)).status,401);
 await revoked(expired);const short=await sign('true');await send('logout',null,{},short);await revoked(short);
 const current=await sign(true),other=await sign(true);
 await send('logout',null,{},current);await revoked(current);assert.equal((await send('state',null,undefined,other)).status,200);
 assert.equal((await send('mutate',null,{action:'change-password',current:password,password:crypto.randomUUID()},other)).status,200);
 await revoked(other);
 const admin=async action=>{const res=await send('mutate',owner,{action,id});assert.equal(res.status,200);if(action==='reset-password')password=(await res.json()).credential.password;};
 await admin('reset-password');
 for(const action of ['reset-password','toggle-account','archive-account']){
  const cookie=await sign(true);await admin(action);await revoked(cookie);
  if(action==='toggle-account')await admin(action);
 }
});
