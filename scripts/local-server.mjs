import {DatabaseSync} from 'node:sqlite';
import {createServer} from 'node:http';
import {randomBytes} from 'node:crypto';
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import worker,{setupLocal} from '../dist/rebuild/index.js';
process.chdir(fileURLToPath(new URL('..',import.meta.url)));
process.umask(0o077);
const folder='IFS-private/runtime',dbfile=folder+'/data.sqlite',keys=folder+'/keys.json';
fs.mkdirSync(folder,{recursive:true,mode:0o700});
if(!fs.existsSync(keys)){
 if(fs.existsSync(dbfile))throw Error('Thiếu khóa. Khôi phục thư mục runtime từ bản sao.');
 const key=()=>randomBytes(32).toString('base64url');
 fs.writeFileSync(keys,JSON.stringify({LOCAL_AUTH_KEY:key(),DRIVE_TOKEN_KEY:key()}),{flag:'wx',mode:0o600});
}
class Statement{
 constructor(db,q,args=[]){this.db=db;this.q=q;this.args=args;}
 bind(...args){return new Statement(this.db,this.q,args);}
 execute(){const q=this.db.prepare(this.q);if(/^\s*SELECT/i.test(this.q))return{results:q.all(...this.args),meta:{changes:0}};const r=q.run(...this.args);return{results:[],meta:{changes:Number(r.changes)}};}
 async first(){return this.db.prepare(this.q).get(...this.args)||null;}async all(){return this.execute();}async run(){return this.execute();}
}
class D1{
 constructor(){this.raw=new DatabaseSync(dbfile);}
 prepare(q){return new Statement(this.raw,q);}
 async batch(items){this.raw.exec('BEGIN');try{const r=items.map(s=>s.execute());this.raw.exec('COMMIT');return r;}catch(e){this.raw.exec('ROLLBACK');throw e;}}
}
const DB=new D1(),db=DB.raw;
db.exec('PRAGMA foreign_keys=ON; CREATE TABLE IF NOT EXISTS schema_log(name TEXT PRIMARY KEY)');
const dir='dist/rebuild/migrations/';
for(const file of fs.readdirSync(dir).filter(x=>x.endsWith('.sql')).sort()){
 if(db.prepare('SELECT name FROM schema_log WHERE name=?').get(file))continue;
 db.exec('BEGIN');
 try{db.exec(fs.readFileSync(dir+file,'utf8'));db.prepare('INSERT INTO schema_log VALUES(?)').run(file);db.exec('COMMIT');}
 catch(err){db.exec('ROLLBACK');throw err;}
}
const host='127.0.0.1:8787',origin='http://'+host;
const env={...JSON.parse(fs.readFileSync(keys)),OWNER_EMAIL:fs.readFileSync('IFS-private/owner.txt','utf8').trim(),
 DEFAULT_ACCOUNT_PASSWORD:fs.readFileSync('IFS-private/default.txt','utf8').trim(),IFS_MODE:'rebuild',IFS_AUTH:'local',DB,SITE_ORIGIN:'https://'+host};
await setupLocal(env);
createServer(async(req,res)=>{
 try{
  if(req.headers.host!==host||req.headers.origin&&req.headers.origin!==origin||req.method==='POST'&&req.headers.origin!==origin||!/^\/(?!\/)/.test(req.url))return res.writeHead(403).end();
  const headers=new Headers(req.headers);
  if(headers.has('Origin'))headers.set('Origin',env.SITE_ORIGIN);
  const chunks=[];let n=0;
  for await(const chunk of req){n+=chunk.length;if(n>22000000)return res.writeHead(413).end();chunks.push(chunk);}
  const r=await worker.fetch(new Request(env.SITE_ORIGIN+req.url,{method:req.method,headers,body:n?Buffer.concat(chunks):undefined}),env);
  for(const [k,v] of r.headers)if(k!=='set-cookie')res.setHeader(k,v);
  const cookies=r.headers.getSetCookie().map(x=>x.replace('; Secure;',';'));
  if(cookies.length)res.setHeader('Set-Cookie',cookies);
  res.writeHead(r.status);res.end(Buffer.from(await r.arrayBuffer()));
 }catch{res.writeHead(500).end();}
}).listen(8787,'127.0.0.1',()=>console.log('IFS KPI · '+origin));
