export const statuses={done:'Đạt theo báo cáo',work:'Đang thực hiện',none:'Chưa cập nhật',need:'Cần bổ sung'};
export const uid=()=>crypto.randomUUID();
export const latest=(s,k)=>s.reports.filter(r=>r.kpiId===k.id).at(-1);
export const reviews=(s,k)=>s.reviews.filter(r=>r.kpiId===k.id);
export const unmetRequest=(s,k)=>reviews(s,k).some(r=>r.type==='request'&&r.status!=='resolved');
export const isKnown=(v)=>typeof v==='number'&&Number.isFinite(v);
export function attained(m,v){
 if(!isKnown(v)||!isKnown(m.target))return false;
 return m.op==='lt'?v<m.target:m.op==='lte'?v<=m.target:m.op==='gt'?v>m.target:m.op==='eq'?v===m.target:v>=m.target;
}
export function targetProgress(m,v){
 if(!isKnown(v)||!isKnown(m.target))return null;
 if(m.op==='lt'||m.op==='lte'||m.op==='eq'||m.target===0)return attained(m,v)?100:0;
 return Math.min(!attained(m,v)?99.99:100,Math.max(0,100*v/m.target));
}
export function assess(s,k){
 const report=latest(s,k), values=report?.values||[];
 const complete=k.metrics.every((m,i)=>attained(m,values[i]));
 let percent=null;
 if(report){
   if(k.metrics.length===1)percent=targetProgress(k.metrics[0],values[0]);
   else if(k.metrics.every(m=>isKnown(m.target)))percent=100*k.metrics.filter((m,i)=>attained(m,values[i])).length/k.metrics.length;
 }
 return {report,percent,status:unmetRequest(s,k)?'need':!report?'none':complete?'done':'work',complete};
}
export const isAdmin=a=>['owner','dev'].includes(a.role);
export const canManageCatalog=a=>isAdmin(a)||a.role==='institute';
export const canSee=(a,k)=>!!a&&!!k&&(canManageCatalog(a)||k.active)&&['owner','dev','institute','unit'].includes(a.role);
export const canSeeEvidence=(a,k)=>canSee(a,k)&&!a.previewOnly&&(a.role!=='unit'||a.unitId===k.unitId);
export const canReport=(a,k,s)=>canSeeEvidence(a,k)&&a.role!=='dev'&&k.active&&!s.years[k.year]?.locked;
export const canReview=(a,k,s)=>!!a&&!a.previewOnly&&(isAdmin(a)||a.role==='institute')&&k.active&&!s.years[k.year]?.locked;
export const canComment=(a,k,s)=>canReview(a,k,s)||(a?.role==='unit'&&canReport(a,k,s));
export const stats=(s,items)=>items.reduce((acc,k)=>(acc[assess(s,k).status]++,acc),{done:0,work:0,none:0,need:0});
export function validateValues(k,values){
 if(values.length!==k.metrics.length)throw Error('Sai số lượng chỉ tiêu');
 for(let i=0;i<values.length;i++){
  const v=values[i],m=k.metrics[i];
  if(v===null)continue;
  if(!isKnown(v)||v<0||(['percent','milestone'].includes(m.kind)&&v>(m.kind==='milestone'?1:100))||(['milestone','count'].includes(m.kind)&&!Number.isInteger(v))||v>1e15)throw Error('Giá trị không hợp lệ: '+m.label);
 }
}
export function addReport(s,a,k,values,notes,files,date){
 if(!canReport(a,k,s))throw Error('Không có quyền cập nhật KPI này');
 validateValues(k,values);
 if(!values.some(isKnown)&&!notes.trim()&&!files.length)throw Error('Nhập kết quả, ghi chú hoặc chọn minh chứng.');
 const report={id:uid(),kpiId:k.id,metrics:structuredClone(k.metrics),values,notes,files,date,actor:a.name,createdAt:new Date().toISOString()};
 s.reports.push(report);for(const r of reviews(s,k))if(r.type==='request'&&r.status==='open')r.status='responded';
 audit(s,a,'Cập nhật KPI',k.code+' • '+k.year);return report;
}
export function addReview(s,a,k,type,message){
 if(!(type==='comment'?canComment(a,k,s):canReview(a,k,s))||!['comment','request'].includes(type)||!message.trim())throw Error('Không thể gửi nhận xét');
 s.reviews.push({id:uid(),kpiId:k.id,type,message:message.trim(),status:type==='request'?'open':'posted',actor:a.name,createdAt:new Date().toISOString()});
 audit(s,a,type==='request'?'Yêu cầu bổ sung':'Nhận xét',k.code+' • '+k.year);
}
export function audit(s,a,action,detail){s.audit.push({id:uid(),actor:a.name,action,detail,createdAt:new Date().toISOString()});}
export function cloneYear(s,a,from,to){
 if(!isAdmin(a)||s.years[to]||!s.years[from]||!Number.isInteger(to)||to<2020||to>2100)throw Error('Năm không hợp lệ hoặc đã tồn tại');
 s.years[to]={locked:false};
 s.kpis.push(...s.kpis.filter(k=>k.year===from&&k.active).map(k=>({...structuredClone(k),id:to+'-'+k.code,year:to,sourceRow:null})));
 audit(s,a,'Sao chép năm KPI',from+' → '+to);
}
export function initial(catalog,seed=true){
 const s={units:catalog.units,kpis:catalog.kpis,years:{[catalog.year]:{locked:false}},reports:[],reviews:[],audit:[],accounts:[
 {id:'owner',role:'owner',name:'Chủ sở hữu (cá nhân)',active:true},
 {id:'dev',role:'dev',name:'Quản trị kỹ thuật (Dev)',active:true},
 {id:'institute',role:'institute',name:'Viện',active:true},
 ...catalog.units.map(u=>({id:'unit-'+u.id,role:'unit',unitId:u.id,name:u.short,active:true}))]};
 if(seed){
  for(const [i,k] of catalog.kpis.entries())if(i%4===0||i%7===1){
   const done=i%3===0,values=k.metrics.map(m=>{
     if(!isKnown(m.target))return null;
     if(m.kind==='milestone')return done?1:0;
     if(['lt','lte'].includes(m.op))return +(m.target*(done?.6:1.1)).toFixed(2);
     if(m.op==='gt')return +(m.target*(done?1.1:.7)).toFixed(2);
     return +(m.target*(done?1:.55)).toFixed(m.kind==='count'?0:2);
   });
   s.reports.push({id:'demo-'+k.id,kpiId:k.id,values,notes:'Dữ liệu minh họa, không phải báo cáo thực tế.',files:[],date:catalog.year+'-01-15',actor:catalog.units.find(u=>u.id===k.unitId).short,createdAt:catalog.year+'-01-15T08:00:00+07:00'});
  }
  for(const k of catalog.kpis.filter((k,i)=>i%19===0))s.reviews.push({id:'demo-review-'+k.id,kpiId:k.id,type:'request',message:'Vui lòng bổ sung tài liệu minh chứng cho kết quả đã báo cáo. (Minh họa)',status:'open',actor:'Viện',createdAt:catalog.year+'-01-16T08:00:00+07:00'});
 }
 return s;
}

// CSV escapes quotes and guards spreadsheets from interpreting untrusted text as formulas.
export function encodeCsv(rows){return '\uFEFF'+rows.map(row=>row.map(value=>{let t=String(value??'');if(/^(?:[\t\r\n]|\s*[=+\-@])/.test(t))t="'"+t;return '"'+t.replace(/"/g,'""')+'"';}).join(',')).join('\r\n');}

/** Strict CSV import for future-year target templates; no formula execution. */
export function parseTargetCsv(text,year){
 text=String(text).replace(/^\uFEFF/,'');if(text.length>200000)throw Error('File CSV quá lớn.');
 const rows=[];let row=[],field='',quoted=false,closed=false;
 const sep=text.split(/\r?\n/,1)[0].includes(';')?';':',';
 const push=()=>{row.push(field);field='';closed=false;};
 for(let i=0;i<text.length;i++){const c=text[i];
  if(quoted){if(c==='"'){if(text[i+1]==='"'){field+='"';i++;}else{quoted=false;closed=true;}}else field+=c;continue;}
  if(c===sep){push();continue;}
  if(c==='\r'||c==='\n'){if(c==='\r'&&text[i+1]==='\n')i++;push();if(row.some(x=>x!==''))rows.push(row);row=[];continue;}
  if(closed)throw Error('CSV có ký tự sau dấu ngoặc kép.');
  if(c==='"'){if(field!=='')throw Error('CSV có dấu ngoặc kép không hợp lệ.');quoted=true;}else field+=c;
 }
 if(quoted)throw Error('CSV chưa đóng ngoặc kép.');push();if(row.some(x=>x!==''))rows.push(row);
 const header=rows.shift();if(!header||header.join(',')!=='Nam,MaKPI,TieuChi,MucTieu,Nhan')throw Error('Sai mẫu CSV. Hãy xuất mẫu từ hệ thống.');
 return rows.map((r,i)=>{
  if(r.length!==5||r[0]!==String(year)||!/^[-A-Za-z0-9_]+$/.test(r[1])||!/^\d+$/.test(r[2])||!(r[3]===''||/^(?:\d+)(?:\.\d+)?$/.test(r[3])))throw Error('Dòng '+(i+2)+' không hợp lệ; chỉ sửa MucTieu, dùng dấu chấm thập phân.');
  return {code:r[1],index:Number(r[2]),target:r[3]===''?null:Number(r[3]),label:r[4]};
 });
}
export function targetTemplate(items){return encodeCsv([['Nam','MaKPI','TieuChi','MucTieu','Nhan'],...items.flatMap(k=>k.metrics.map((m,i)=>[k.year,k.code,i+1,m.target??'',m.label]))]);}

// A KPI is counted once. Missing evidence is an independent follow-up flag.
export function noEvidence(s,k){
 return !!latest(s,k)&&!s.reports.some(r=>r.kpiId===k.id&&r.files?.length);
}
export function tally(s,items){
 const counts=stats(s,items);
 const ids=new Set(items.map(k=>k.id));
 const last=s.reports.reduce((v,r)=>ids.has(r.kpiId)&&r.createdAt>v?r.createdAt:v,'');
 return {...counts,total:items.length,pct:items.length?Math.round(1000*counts.done/items.length)/10:null,
  missing:items.filter(k=>noEvidence(s,k)).length,last};
}
export function byUnit(s,items,asc=false){
 return s.units.map(unit=>({unit,...tally(s,items.filter(k=>k.unitId===unit.id))}))
  .sort((a,b)=>!a.total||!b.total?b.total-a.total:(asc?1:-1)*(a.done/a.total-b.done/b.total));
}
// Half-open intervals in Vietnam time. Use server submission order, never add revisions.
export function periodSeries(s,items,year,step=1,now=Date.now()){
 if(![1,3].includes(step))throw Error('Kỳ không hợp lệ');
 const boundary=m=>Date.UTC(year,m,1,-7);
 const keys=new Map(items.map(k=>[k.id,k]));
 const reports=s.reports.filter(r=>keys.has(r.kpiId));
 const requests=s.reviews.filter(r=>keys.has(r.kpiId)&&r.type==='request');
 const incomplete=reports.some(r=>!Number.isFinite(Date.parse(r.createdAt)))||
  requests.some(r=>!Number.isFinite(Date.parse(r.createdAt))||r.status==='resolved'&&!Number.isFinite(Date.parse(r.resolvedAt)));
 function snapshot(end){
  const last=new Map(),done=new Set();
  for(const r of reports)if(Date.parse(r.createdAt)<end)last.set(r.kpiId,r);
  for(const [id,r] of last)if(keys.get(id).metrics.every((m,i)=>attained(m,r.values[i])))done.add(id);
  for(const r of requests)if(Date.parse(r.createdAt)<end&&!(r.status==='resolved'&&Date.parse(r.resolvedAt)<end))done.delete(r.kpiId);
  return done;
 }
 let previous=snapshot(boundary(0));
 const rows=[];
 for(let m=0;m<12&&boundary(m)<=now;m+=step){
  const end=boundary(m+step),current=snapshot(Math.min(end,now+1));
  const gained=[...current].filter(id=>!previous.has(id)).length;
  rows.push({label:(step===1?'Tháng ':'Quý ')+(m/step+1),partial:end>now,
   before:previous.size,done:current.size,gained,net:current.size-previous.size});
  previous=current;
 }
 return {rows,incomplete};
}
