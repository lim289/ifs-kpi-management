import {readFile,stat} from 'node:fs/promises';
import {inventoryBackup} from '../worker/backend.js';
try {
 const path=process.argv[2];
 if(!path?.endsWith('.ifsbak')||!process.env.DRIVE_TOKEN_KEY||!process.env.OWNER_EMAIL||
    (await stat(path)).size>6*1024*1024)throw Error();
 const report=await inventoryBackup(await readFile(path,'utf8'),process.env);
 console.log(JSON.stringify(report,null,2));
} catch {
 console.error('Không xác minh được tệp. Kiểm tra đường dẫn, khóa Drive gốc, email Owner và định dạng bản sao.');
 process.exitCode=1;
}
