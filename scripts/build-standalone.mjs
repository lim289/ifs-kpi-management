import {readFile,mkdir,writeFile,cp,rm} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {assets} from './assets.mjs';
process.chdir(fileURLToPath(new URL('..',import.meta.url)));
const mode=process.argv[2];
if(!['qa','recovery','rebuild'].includes(mode))throw Error('Choose qa, recovery or rebuild');
const dir='dist/'+mode;
await rm(dir,{recursive:true,force:true});
const read=path=>readFile(path,'utf8');
const catalog=JSON.parse(await read(mode==='rebuild'?'IFS-private/catalog.measurement-proposal.json':mode==='qa'?'web/catalog.private.json':'catalog-lock.json'));
if(mode==='recovery'){
 if(!/^[A-Za-z0-9_-]{43}$/.test(catalog.digest)||catalog.count!==77||Object.keys(catalog).length!==2)
  throw Error('A verified 77-row catalog lock is required');
 }else if(mode==='rebuild'){
 const {createHash}=await import('node:crypto');
 const {metricsCheck}=await import('../worker/backend.js');
 const lock=JSON.parse(await read('IFS-private/catalog-lock.json'));
 if(catalog.year!==2027||catalog.units.length!==6||catalog.kpis.length!==77||lock.count!==77||
   !catalog.source?.endsWith('.xlsx')||catalog.source.includes('giả lập'))throw Error('Invalid internal catalog');
 const units=new Set(catalog.units.map(u=>u.id));
 if(units.size!==6||new Set(catalog.kpis.map(k=>k.id)).size!==77)throw Error('Duplicate identifiers');
 const canonical=catalog.kpis.map(k=>{
  if(!units.has(k.unitId)||!k.active||k.year!==2027||!Number.isInteger(k.sourceRow))throw Error('Invalid source');
  metricsCheck(k.metrics);
  return [k.id,k.year,k.unitId,k.code,k.no,k.sourceRow,1,k.title,k.metrics]
 }).sort((a,b)=>a[0]<b[0]?-1:1);
 if(createHash('sha256').update(JSON.stringify(canonical)).digest('base64url')!==lock.digest)throw Error('Catalog differs from reviewed rows');
 // No personal assignment notes or source workbook names in this bundle.
 catalog.units=catalog.units.map(({id,name,short,icon})=>({id,name,short,icon}));
 delete catalog.source;
}else{
 if(!catalog.source?.includes('giả lập')||catalog.kpis.length!==77)throw Error('Expected synthetic data');
 assets['/index.html'].content=assets['/index.html'].content.replace('<body>','<body><div role="status">IFS KPI · Dữ liệu thử nghiệm</div>');
}
assets['/app.js'].content='globalThis.IFS_BUILD_MODE='+JSON.stringify(mode)+';\n'+assets['/app.js'].content;
const source=[await read('worker/backend.js'),await read('worker/standalone.js'),
 'const seed='+JSON.stringify(catalog)+';const app=createWorker('+JSON.stringify(assets)+',seed);',
 mode==='rebuild'?"export async function setupLocal(env){if(env.IFS_AUTH!=='local'||!env.DEFAULT_ACCOUNT_PASSWORD)throw Error('Local setup only');await init(env,{email:ownerEmail(env),principal:'internal:'+ownerEmail(env)},seed,env.DEFAULT_ACCOUNT_PASSWORD);}":'',
 'export default standalone(app,'+JSON.stringify(mode)+',{sha,random,json,sql,first,tokenRequest});'].join('\n');
await mkdir(dir,{recursive:true});
await cp('drizzle',dir+'/migrations',{recursive:true});
await cp('cloudflare/standalone/auth.sql',dir+'/migrations/0003_independent_auth.sql');
await writeFile(dir+'/index.js',source);
await cp('cloudflare/standalone/institute.sql',dir+'/migrations/0004_single_institute.sql');
