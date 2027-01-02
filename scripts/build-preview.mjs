import {assets} from './assets.mjs'
import {readFile,writeFile,mkdir} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {gzipSync} from 'node:zlib'
import {initial} from '../web/model.js'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('..',import.meta.url)))
// Pin the exact public fixture. Never package an operator's replacement.
const raw=await readFile('web/catalog.private.json')
if(createHash('sha256').update(raw).digest('hex')!=='e2d3b76de3ca5a4ce69b871ac71115def35eb79667d2677b15e3a76c0510f679')throw Error('Unknown catalog')
const s=initial(JSON.parse(raw))
s.actor={id:'preview',role:'institute',name:'Dữ liệu mẫu',previewOnly:true}
s.accounts=[]
s.rev=1
s.asOf='2027-01-16T15:00:00+07:00'
s.drive={connected:false}
s.years[2027].locked=true
for(const r of s.reports)r.metrics=s.kpis.find(k=>k.id===r.kpiId).metrics
assets['/app.js'].content=assets['/app.js'].content
 .replace('Bộ KPI chính thức năm 2027','KPI minh họa năm 2027')
 .replace("if('serviceWorker' in navigator)navigator.serviceWorker.register","if(false)navigator.serviceWorker.register")
 .replace('Có thể cập nhật kết quả; nộp tệp sẽ được bật sau khi được cấp quyền Google Drive.','Dữ liệu mẫu, chỉ xem. Không nhận báo cáo hoặc minh chứng.')
 .replace('a.download=name;', "a.download='MINH-HOA-'+name;")
 .replace("setInterval(()=>syncState(),30000);","")
assets['/index.html'].content=assets['/index.html'].content.replace('<title>IFS KPI','<title>Minh họa · IFS KPI').replace('<body>','<body><div class="preview-label">IFS KPI · DỮ LIỆU MẪU · CHỈ XEM</div>')
assets['/styles.css'].content+='\n.preview-label{text-align:center;padding:6px;background:#ffdf88;color:#392b00;font:bold 12px system-ui;position:relative;z-index:500}.top-actions [data-action="switch-local"],.top-actions a,.install-note{display:none!important}'
delete assets['/sw.js']
delete assets['/offline.html']
const packed={}
for(const [key,obj] of Object.entries({...assets,'/api/state':{type:'application/json',content:JSON.stringify(s)}}))
 packed[key]=[obj.type,gzipSync(Buffer.from(obj.content,obj.binary?'base64':'utf8')).toString('base64')]
await mkdir('dist/preview',{recursive:true})
await writeFile('dist/preview/index.js','const files='+JSON.stringify(packed)+';\n'+await readFile('worker/preview.js','utf8'))
