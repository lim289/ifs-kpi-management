// Usage: node scripts/recover-files.mjs /secure/copy [new-output-directory]
import {readFile, mkdir, copyFile, lstat} from 'node:fs/promises';
import {createReadStream,constants} from 'node:fs';
import {resolve,join} from 'node:path';
import {createHash} from 'node:crypto';
const [src,dest]=process.argv.slice(2);
if(!src)throw Error('Thiếu thư mục sao lưu');
const read=async name=>JSON.parse(await readFile(join(src,name),'utf8'));
const complete=await read('complete.json'),records=new Map();
if(complete.format===2||complete.database){
 const db=complete.database;
 if(db?.filename!=='data.ifsbak')throw Error('Thiếu dữ liệu sao lưu');
 const file=join(src,db.filename);
 if(!(await lstat(file)).isFile())throw Error('Bản dữ liệu không hợp lệ');
 const raw=await readFile(file);
 if(createHash('sha256').update(raw).digest('base64url')!==db.sha256||JSON.parse(raw).format!=='IFS-KPI-ENCRYPTED-1')throw Error('Sai dữ liệu sao lưu');
}
if(!Array.isArray(complete.pages)||!complete.pages.length)throw Error('Thiếu danh sách trang');
let cursor=null,bytes=0;
for(const [index,name] of complete.pages.entries()){
 if(name!=='IFS-evidence-'+(cursor||'first')+'.json'||(index>0&&!cursor))throw Error('Sai thứ tự trang');
 const page=await read(name);
 if(page.format!=='IFS-KPI-EVIDENCE-MANIFEST-1'||page.after!==cursor||page.total!==complete.total||page.bytes!==complete.bytes||!Array.isArray(page.files)||page.files.length>50)throw Error('Manifest không khớp');
 for(const f of page.files){
  if(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(f.id)||records.has(f.id)||f.filename!==f.id+'.bin'||!Number.isSafeInteger(f.size)||f.size<1)throw Error('Mã tệp không hợp lệ hoặc trùng');
  records.set(f.id,f);bytes+=f.size;
 }
 cursor=page.next;
 if(cursor!==null&&(!cursor||cursor!==page.files.at(-1)?.id))throw Error('Thiếu trang');
}
if(cursor!==null||records.size!==complete.total||bytes!==complete.bytes)throw Error('Bộ sao lưu chưa đủ');
async function verify(path,f){
 const info=await lstat(path);if(!info.isFile()||info.size!==f.size)throw Error('Sai kích thước '+f.id);
 const h=createHash('sha256');for await(const chunk of createReadStream(path))h.update(chunk);
 if(h.digest('base64url')!==f.sha256)throw Error('Sai SHA-256 '+f.id);
}
for(const f of records.values())await verify(join(src,f.filename),f);
if(dest){
 await mkdir(resolve(dest),{mode:0o700});
 if(complete.database)await copyFile(join(src,'data.ifsbak'),join(dest,'data.ifsbak'),constants.COPYFILE_EXCL);
 const safe=s=>String(s).replace(/[^\p{L}\p{N}._ -]/gu,'_').replace(/^\.+|[ .]+$/g,'_').slice(0,120)||'_';
 for(const f of records.values()){
  const dir=join(dest,'year-'+safe(f.year),'kpi-'+safe(f.code),'report-'+safe(f.reportId));
  await mkdir(dir,{recursive:true,mode:0o700});
  const path=join(dir,f.id+'-'+safe(f.name));
  await copyFile(join(src,f.filename),path,constants.COPYFILE_EXCL);await verify(path,f);
 }
}
console.log(JSON.stringify({verified:records.size,bytes,restored:dest?records.size:0}));
