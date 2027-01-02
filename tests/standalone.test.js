import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createHash,randomBytes} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const origin='https://ifs.test';
const rand=()=>randomBytes(32).toString('base64url');
const digest=data=>createHash('sha256').update(data).digest('base64url');
class Statement{
 constructor(db,q,args=[]){this.db=db;this.q=q;this.args=args;}
 bind(...args){return new Statement(this.db,this.q,args);}
 execute(){const q=this.db.prepare(this.q);if(/^\s*SELECT/i.test(this.q))return{results:q.all(...this.args),meta:{changes:0}};const r=q.run(...this.args);return{results:[],meta:{changes:Number(r.changes)}};}
 async first(){return this.db.prepare(this.q).get(...this.args)||null;}async all(){return this.execute();}async run(){return this.execute();}
}
class D1{
 constructor(migration){this.raw=new DatabaseSync(':memory:');this.raw.exec('PRAGMA foreign_keys=ON;'+migration);}
 prepare(q){return new Statement(this.raw,q);}
 async batch(items){this.raw.exec('BEGIN');try{const r=items.map(s=>s.execute());this.raw.exec('COMMIT');return r;}catch(e){this.raw.exec('ROLLBACK');throw e;}}
}
test('standalone QA and recovery: verified Owner, mode isolation, restore once, logout', async t=>{
 const tmp=fs.mkdtempSync(join(tmpdir(),'ifs-build-'));
 t.after(()=>fs.rmSync(tmp,{recursive:true,force:true}));
 for(const dir of ['web','worker','scripts','drizzle','cloudflare/standalone'])fs.cpSync(dir,join(tmp,dir),{recursive:true,filter:path=>!path.endsWith('wrangler.local.json')&&!path.includes('.dev.vars')});
 fs.writeFileSync(join(tmp,'package.json'),'{"type":"module"}');
 const build=mode=>execFileSync(process.execPath,['scripts/build-standalone.mjs',mode],{cwd:tmp,stdio:'pipe'});
 assert.throws(()=>build('recovery'),/catalog-lock/);
 build('qa');
 const env={OWNER_EMAIL:'owner@example.test',OWNER_PRINCIPAL:'old-id',OWNER_GOOGLE_SUB:'subject',
  OWNER_CLIENT_ID:'example',OWNER_CLIENT_SECRET:rand(),LOCAL_AUTH_KEY:rand(),DRIVE_TOKEN_KEY:rand(),SITE_ORIGIN:origin};
 let wrong=false;
 t.mock.method(globalThis,'fetch',async (url,opts)=>{
  if(url==='https://oauth2.googleapis.com/token'){
   assert.equal(opts.body.get('redirect_uri'),origin+'/api/owner/callback');
   assert.equal(opts.body.get('code_verifier').length,43);
   return Response.json({access_token:'fake'});
  }
  assert.equal(url,'https://openidconnect.googleapis.com/v1/userinfo');
  return Response.json({email:env.OWNER_EMAIL,email_verified:true,sub:wrong?'other':'subject'});
 });
 async function open(mode){
  const dir=join(tmp,'dist',mode),m=join(dir,'migrations');
  const db=new D1(fs.readdirSync(m).sort().map(f=>fs.readFileSync(join(m,f),'utf8')).join('\n'));
  t.after(()=>db.raw.close());
  const app=(await import(pathToFileURL(join(dir,'index.js')).href)).default;
  const cfg={...env,IFS_MODE:mode,DB:db};
  const call=(path,cookie='',data)=>app.fetch(new Request(origin+'/api/'+path,{headers:{Origin:origin,Cookie:cookie,
   'oai-authenticated-user-email':env.OWNER_EMAIL,'oai-authenticated-user-id':env.OWNER_PRINCIPAL},
   ...(data?{method:'POST',body:data instanceof FormData?data:JSON.stringify(data)}:{})}),cfg);
  const login=async()=>{
   const start=await call('owner/start');
   const state=new URL(start.headers.get('location')).searchParams.get('state');
   const cookie=start.headers.get('set-cookie').split(';')[0];
   const target='owner/callback?code=mock&state='+state;
   assert.equal((await call(target)).status,403);
   const result=await call(target,cookie);
   assert.equal((await call(target,cookie)).status,403);
   return result;
  };
  assert.equal((await (await call('session')).json()).canInitialize,false);
  wrong=true;assert.equal((await login()).status,403);wrong=false;
  const response=await login();assert.equal(response.status,303);
  const sid=response.headers.getSetCookie()[0].split(';')[0];
  assert.equal((await (await call('session',sid)).json()).canInitialize,true);
  return {call,sid,cfg,db};
 }
 const qa=await open('qa');
 assert.equal((await qa.call('init','',{})).status,401);
 assert.equal((await qa.call('init',qa.sid,{})).status,200);
 assert.equal((await qa.call('backup/restore',qa.sid,{})).status,403);
 const ks=await (await qa.call('state',qa.sid)).json();
 const first=ks.kpis[0];
 const create=await qa.call('mutate',qa.sid,{action:'create-account',role:'dev',username:'tech.test',name:'Tech'});
 const devLogin=await qa.call('login','',(await create.json()).credential);
 const devCookie=devLogin.headers.get('set-cookie').split(';')[0];
 const change=(action,data)=>qa.call('mutate',devCookie,{action,...data});
 assert.equal((await change('save-kpi',{id:first.id,title:'Edited',metrics:first.metrics})).status,200);
 assert.equal((await change('archive-kpi',{id:first.id})).status,200);
 assert.equal((await change('create-account',{role:'institute',username:'institute.test',name:'Office'})).status,200);
 assert.equal((await change('create-account',{role:'institute',username:'second.test',name:'Office'})).status,409);
 assert.equal((await change('report',{kpiId:ks.kpis[1].id})).status,403);
 const {payload}=await (await qa.call('backup/offline',qa.sid,{})).json();
 assert.ok(payload);
 const backup=join(tmp,'test.ifsbak');
 fs.writeFileSync(backup,payload);
 const inspect=key=>execFileSync(process.execPath,['scripts/inventory-backup.mjs',backup],{env:{DRIVE_TOKEN_KEY:key,OWNER_EMAIL:env.OWNER_EMAIL},encoding:'utf8',stdio:'pipe'});
 const output=inspect(env.DRIVE_TOKEN_KEY);
 assert.equal(JSON.parse(output).summary.official2027,77);
 assert.ok(!output.includes(env.OWNER_EMAIL)&&!output.includes(env.OWNER_PRINCIPAL));
 assert.throws(()=>inspect(rand()));
 const rows=ks.kpis.map(k=>[k.id,k.year,k.unitId,k.code,k.no,k.sourceRow,1,k.title,k.metrics]).sort((a,b)=>a[0]<b[0]?-1:1);
 fs.writeFileSync(join(tmp,'catalog-lock.json'),JSON.stringify({digest:digest(JSON.stringify(rows)),count:77}));
 build('recovery');
 const {call,sid,cfg,db}=await open('recovery');
 assert.equal((await call('init',sid,{})).status,403);
 const form=new FormData();
 form.append('confirm','KHOI PHUC CO SO DU LIEU TRONG');
 form.append('backup',new File([payload],'test.ifsbak'));
 cfg.DRIVE_TOKEN_KEY=rand();
 assert.equal((await call('backup/restore',sid,form)).status,400);
 assert.equal(db.raw.prepare('select count(*) n from kpis').get().n,0);
 cfg.DRIVE_TOKEN_KEY=env.DRIVE_TOKEN_KEY;
 const restored=await call('backup/restore',sid,form);
 assert.equal(restored.status,200,await restored.clone().text());
 assert.equal((await restored.json()).summary.official2027,77);
 assert.equal((await call('backup/restore',sid,form)).status,409);
 const state=await (await call('state',sid)).json();
 const edited=state.kpis.find(k=>k.id===first.id);
 assert.equal(edited.title,'Edited');assert.equal(edited.active,false);
 assert.equal((await call('mutate',sid,{action:'archive-kpi',id:first.id})).status,200);
 assert.equal((await call('backup/offline',sid,{})).status,200);
 assert.equal(state.units.length,6);assert.equal(state.actor.role,'owner');
 assert.equal((await call('logout',sid,{})).status,200);
 assert.equal((await call('state',sid)).status,401);
 cfg.IFS_MODE='qa';assert.equal((await call('session')).status,503);
});

test('institute slot remains occupied on lock and releases on archival only',()=>{
 const db=new DatabaseSync(':memory:');
 db.exec('CREATE TABLE accounts(id TEXT PRIMARY KEY,role TEXT,principal TEXT,active INTEGER);'+fs.readFileSync('cloudflare/standalone/institute.sql','utf8'));
 db.exec("INSERT INTO accounts VALUES ('a','institute',NULL,0)");
 const insert=()=>db.exec("INSERT INTO accounts VALUES ('b','institute','local:b',1)");
 assert.throws(insert,/UNIQUE/);
 db.exec("UPDATE accounts SET principal='archived:a' WHERE id='a'");
 insert();assert.equal(db.prepare("SELECT count(*) n FROM accounts WHERE role='institute' AND active=1").get().n,1);
 db.close();
});
