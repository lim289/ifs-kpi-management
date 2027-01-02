import {readFile,writeFile,mkdir,rm,cp} from 'node:fs/promises';
import {resolve} from 'node:path';
const root=resolve(new URL('..',import.meta.url).pathname);
const src=await readFile(root+'/worker/backend.js','utf8');
import {assets} from './assets.mjs';
const catalog=JSON.parse(await readFile(root+'/catalog-lock.json','utf8').catch(e=>{
 if(e.code!=='ENOENT')throw e;
 return readFile(root+'/web/catalog.private.json','utf8');
}));
await rm(root+'/dist',{recursive:true,force:true});await mkdir(root+'/dist/server',{recursive:true});await mkdir(root+'/dist/.openai',{recursive:true});
await writeFile(root+'/dist/server/index.js',src+'\nconst ASSETS='+JSON.stringify(assets)+';\nconst CATALOG='+JSON.stringify(catalog)+';\nexport default createWorker(ASSETS,CATALOG);\n');
await cp(root+'/.openai/hosting.json',root+'/dist/.openai/hosting.json');
console.log('Built Worker: catalog validation ready, assets explicit allowlist.');

await cp(root+'/drizzle',root+'/dist/.openai/drizzle',{recursive:true});
