import {readFile,writeFile,mkdir,rm,cp} from 'node:fs/promises';
import {resolve} from 'node:path';
const root=resolve(new URL('..',import.meta.url).pathname);
const src=await readFile(root+'/worker/backend.js','utf8');
const assets={};
for(const [file,type] of [['sw.js','text/javascript; charset=utf-8'],['offline.html','text/html; charset=utf-8']])assets['/'+file]={type,content:await readFile(root+'/web/'+file,'utf8')};
assets['/app.webmanifest']={type:'application/manifest+json',content:await readFile(root+'/web/app.webmanifest','utf8')};
for(const n of [192,512])assets['/icon-'+n+'.png']={type:'image/png',binary:true,content:(await readFile(root+'/web/icon-'+n+'.png.b64','utf8')).trim()};
for(const [file,type] of [['index.html','text/html; charset=utf-8'],['styles.css','text/css; charset=utf-8'],['app.js','text/javascript; charset=utf-8'],['model.js','text/javascript; charset=utf-8']])assets['/'+file]={type,content:await readFile(root+'/web/'+file,'utf8')};
// Exclude fixture accounts and synthetic reports from the browser bundle.
assets['/model.js'].content=assets['/model.js'].content.replace(/export function initial[(][^]*?(?=export function encodeCsv)/,'');
const catalog=JSON.parse(await readFile(root+'/catalog-lock.json','utf8').catch(e=>{
 if(e.code!=='ENOENT')throw e;
 return readFile(root+'/web/catalog.private.json','utf8');
}));
await rm(root+'/dist',{recursive:true,force:true});await mkdir(root+'/dist/server',{recursive:true});await mkdir(root+'/dist/.openai',{recursive:true});
await writeFile(root+'/dist/server/index.js',src+'\nconst ASSETS='+JSON.stringify(assets)+';\nconst CATALOG='+JSON.stringify(catalog)+';\nexport default createWorker(ASSETS,CATALOG);\n');
await cp(root+'/.openai/hosting.json',root+'/dist/.openai/hosting.json');
console.log('Built Worker: catalog validation ready, assets explicit allowlist.');

await cp(root+'/drizzle',root+'/dist/.openai/drizzle',{recursive:true});
