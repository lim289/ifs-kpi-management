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
