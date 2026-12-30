// Free offline verifier: node scripts/verify-evidence.mjs manifest.json /path/to/copied-files
import { readFile, stat } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
const [manifest,dir]=process.argv.slice(2);
if(!manifest||!dir){console.error('Usage: node scripts/verify-evidence.mjs manifest.json evidence-directory');process.exit(2);}
const m=JSON.parse(await readFile(manifest,'utf8'));
if(m.format!=='IFS-KPI-EVIDENCE-MANIFEST-1'||!Array.isArray(m.files)||m.files.length>50)throw Error('Manifest không hợp lệ');
let ok=0,bad=0;
for(const f of m.files){
 if(!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(f.id)||f.filename!==f.id+'.bin'||!Number.isInteger(f.size)||f.size<=0||!/^[-_A-Za-z0-9]{43}$/.test(f.sha256))throw Error('Manifest có bản ghi không hợp lệ');
 try{
  const path=resolve(dir,f.filename),meta=await stat(path);if(!meta.isFile()||meta.size!==f.size)throw Error('Sai kích thước');
  const h=createHash('sha256');for await(const chunk of createReadStream(path))h.update(chunk);
  if(h.digest('base64url')!==f.sha256)throw Error('Sai SHA-256');
  ok++;
 }catch(e){bad++;console.error(f.id+': '+e.message);}
}
console.log(JSON.stringify({verified:ok,failed:bad,pageFiles:m.files.length,totalAtExport:m.total,hasNextPage:!!m.next}));
if(bad)process.exitCode=1;
