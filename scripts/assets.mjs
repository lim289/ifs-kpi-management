import {readFile} from "node:fs/promises";
import {resolve} from 'node:path';
const root=resolve(new URL('..',import.meta.url).pathname);
const assets={};
for(const [file,type] of [['sw.js','text/javascript; charset=utf-8'],['offline.html','text/html; charset=utf-8']])assets['/'+file]={type,content:await readFile(root+'/web/'+file,'utf8')};
assets['/app.webmanifest']={type:'application/manifest+json',content:await readFile(root+'/web/app.webmanifest','utf8')};
for(const n of [192,512])assets['/icon-'+n+'.png']={type:'image/png',binary:true,content:(await readFile(root+'/web/icon-'+n+'.png.b64','utf8')).trim()};
for(const [file,type] of [['index.html','text/html; charset=utf-8'],['styles.css','text/css; charset=utf-8'],['app.js','text/javascript; charset=utf-8'],['model.js','text/javascript; charset=utf-8']])assets['/'+file]={type,content:await readFile(root+'/web/'+file,'utf8')};
// Exclude fixture accounts and synthetic reports from the browser bundle.
assets['/model.js'].content=assets['/model.js'].content.replace(/export function initial[(][^]*?(?=export function encodeCsv)/,'');
export {assets};
