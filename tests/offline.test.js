import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {spawnSync} from 'node:child_process';
test('offline backup manifest detects missing, changed and valid files',()=>{
 const dir=mkdtempSync(join(tmpdir(),'ifs-evidence-'));try{
  const id=randomUUID(),bytes=Buffer.from('synthetic evidence'),file=id+'.bin',manifest=join(dir,'manifest.json');
  writeFileSync(manifest,JSON.stringify({format:'IFS-KPI-EVIDENCE-MANIFEST-1',total:1,next:null,files:[{id,filename:file,size:bytes.length,sha256:createHash('sha256').update(bytes).digest('base64url')}]}));
  const run=()=>spawnSync(process.execPath,['scripts/verify-evidence.mjs',manifest,dir],{encoding:'utf8'});
  assert.equal(run().status,1);writeFileSync(join(dir,file),Buffer.alloc(bytes.length));assert.equal(run().status,1);
  writeFileSync(join(dir,file),bytes);const r=run();assert.equal(r.status,0,r.stderr);assert.equal(JSON.parse(r.stdout).verified,1);
 }finally{rmSync(dir,{recursive:true,force:true});}
});
test('full archive checks page chain and restores verified originals only to a fresh directory',()=>{
 const dir=mkdtempSync(join(tmpdir(),'ifs-full-'));try{
 const bytes=Buffer.from('Kiểm thử khôi phục'),id=randomUUID(),file=id+'.bin',page='IFS-evidence-first.json',target=join(dir,'out');
 const record={id,filename:file,name:'tài liệu.txt',size:bytes.length,sha256:createHash('sha256').update(bytes).digest('base64url'),year:2028,code:'QA',reportId:'test'};
 const base={total:1,bytes:bytes.length};
 const save=(f,obj)=>writeFileSync(join(dir,f),JSON.stringify(obj));
 save('complete.json',{...base,pages:[page]});
 const manifest={...base,format:'IFS-KPI-EVIDENCE-MANIFEST-1',after:null,next:null,files:[record]};
 save(page,manifest);
 const run=()=>spawnSync(process.execPath,['scripts/recover-files.mjs',dir,target],{encoding:'utf8'});
 assert.notEqual(run().status,0);
 writeFileSync(join(dir,file),bytes);save(page,{...manifest,next:id});assert.notEqual(run().status,0);
 save(page,manifest);
 const encrypted=JSON.stringify({format:'IFS-KPI-ENCRYPTED-1',encrypted:'fixture'});
 save('complete.json',{...base,format:2,pages:[page],database:{filename:'data.ifsbak',sha256:createHash('sha256').update(encrypted).digest('base64url')}});
 assert.notEqual(run().status,0);
 writeFileSync(join(dir,'data.ifsbak'),'wrong');assert.notEqual(run().status,0);
 writeFileSync(join(dir,'data.ifsbak'),encrypted);const r=run();assert.equal(r.status,0,r.stderr);assert.equal(JSON.parse(r.stdout).restored,1);
 assert.notEqual(run().status,0);
 }finally{rmSync(dir,{recursive:true,force:true});}
});
