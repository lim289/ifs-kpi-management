import {readFileSync as read,writeFileSync as write,mkdirSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
const load=f=>read(f,'utf8').trim();
execFileSync(process.execPath,['scripts/build-standalone.mjs','rebuild']);
const src=load('dist/rebuild/index.js').split('export async function setupLocal')[0].replace('globalThis.IFS_BUILD_MODE=', 'globalThis.IFS_CLOUD=true;globalThis.IFS_BUILD_MODE=');
const sql=[
 ...load('drizzle/0000_initial.sql').split('--> statement-breakpoint'),
 ...load('drizzle/0001_local_auth.sql').replace(/^--.*$/gm,'').split(';'),
 load('cloudflare/standalone/institute.sql').replace(/^--.*$/gm,''),
 'CREATE TABLE access_codes(account_id TEXT PRIMARY KEY REFERENCES accounts(id),digest TEXT NOT NULL)',
 'CREATE TABLE file_parts(id TEXT REFERENCES evidence(id) ON DELETE CASCADE,part INTEGER NOT NULL,body BLOB NOT NULL,PRIMARY KEY(id,part))',
 'CREATE TABLE ifs_settings(id INTEGER PRIMARY KEY,auth TEXT NOT NULL)'
].map(x=>x.trim()).filter(Boolean);
const cfg=JSON.parse(load('IFS-private/cloud.json'));
if(!/^https:\/\/[a-z0-9.-]+$/.test(cfg.origin)||!/^[a-zA-Z0-9_-]{43}$/.test(cfg.ownerHash))throw Error('Missing configuration');
const config={SITE_ORIGIN:cfg.origin,OWNER_EMAIL:load('IFS-private/owner.txt'),OWNER_HASH:cfg.ownerHash,IFS_MODE:'rebuild',IFS_AUTH:'local',DEFAULT_ACCOUNT_PASSWORD:load('IFS-private/default.txt'),CLOUD:true};
const data=src.replace(/^export \{.*$/gm,'').replace(/^export /gm,'')+'\nconst schema='+JSON.stringify(sql)+',settings='+JSON.stringify(config)+';\n'+load('worker/cloud.js');
mkdirSync('dist/cloud',{recursive:true});
write('dist/cloud/index.js',data);
console.log('Cloud build',Buffer.byteLength(data),createHash('sha256').update(data).digest('hex').slice(0,16));
