import {readFile,mkdir,writeFile,cp,rm} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {assets} from './assets.mjs';
process.chdir(fileURLToPath(new URL('..',import.meta.url)));
const mode=process.argv[2];
if(!['qa','recovery'].includes(mode))throw Error('Choose qa or recovery');
const dir='dist/'+mode;
await rm(dir,{recursive:true,force:true});
const read=path=>readFile(path,'utf8');
const catalog=JSON.parse(await read(mode==='qa'?'web/catalog.private.json':'catalog-lock.json'));
if(mode==='recovery'){
 if(!/^[A-Za-z0-9_-]{43}$/.test(catalog.digest)||catalog.count!==77||Object.keys(catalog).length!==2)
  throw Error('A verified 77-row catalog lock is required');
}else{
 if(!catalog.source?.includes('giả lập')||catalog.kpis.length!==77)throw Error('Expected synthetic data');
 assets['/index.html'].content=assets['/index.html'].content.replace('<body>','<body><div role="status">IFS KPI · Dữ liệu thử nghiệm</div>');
}
assets['/app.js'].content='globalThis.IFS_BUILD_MODE='+JSON.stringify(mode)+';\n'+assets['/app.js'].content;
const source=[await read('worker/backend.js'),await read('worker/standalone.js'),
 'const app=createWorker('+JSON.stringify(assets)+','+JSON.stringify(catalog)+');',
 'export default standalone(app,'+JSON.stringify(mode)+',{sha,random,json,sql,first,tokenRequest});'].join('\n');
await mkdir(dir,{recursive:true});
await cp('drizzle',dir+'/migrations',{recursive:true});
await cp('cloudflare/standalone/auth.sql',dir+'/migrations/0003_independent_auth.sql');
await writeFile(dir+'/index.js',source);
