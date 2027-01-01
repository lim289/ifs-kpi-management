import test from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
test('preview is strictly read-only and contains only the pinned synthetic fixture',async()=>{
 execFileSync(process.execPath,['scripts/build-preview.mjs'])
 const worker=(await import('../dist/preview/index.js')).default
 const get=(path,method='GET')=>worker.fetch(new Request('https://example.org'+path,{method}))
 const s=await (await get('/api/state')).json()
 assert.equal(s.kpis.length,77)
 assert.equal(s.units.length,6)
 assert.equal(s.accounts.length,0)
 assert.ok(s.actor.previewOnly&&s.years[2027].locked)
 assert.match(await (await get('/')).text(),/DỮ LIỆU MẪU/)
 assert.equal((await get('/api/mutate','POST')).status,405)
 assert.equal((await get('/api/backup/list')).status,404)
 assert.equal((await get('/api/login','POST')).status,405)
 assert.equal((await get('/api/revision')).status,200)
})
