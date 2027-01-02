import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import * as M from '../web/model.js';
const c=JSON.parse(fs.readFileSync(new URL('../web/catalog.private.json',import.meta.url),'utf8'));
test('catalog preserves 77 KPI and six units',()=>{assert.equal(c.kpis.length,77);assert.equal(c.units.length,6);assert.equal(new Set(c.kpis.map(k=>k.id)).size,77);assert.deepEqual(c.units.map(u=>c.kpis.filter(k=>k.unitId===u.id).length),[11,12,12,12,15,15]);});
test('strict thresholds and unknown targets',()=>{assert.equal(M.attained({op:'lt',target:5},5),false);assert.equal(M.attained({op:'lt',target:5},4.9),true);assert.equal(M.attained({op:'gte',target:null},10),false);assert.equal(M.targetProgress({op:'gte',target:4},5),100);});
test('unit cross-view, write isolation and annual lock',()=>{const s=M.initial(c,false),a=s.accounts.find(a=>a.role==='unit'),k=s.kpis.find(k=>k.unitId===a.unitId),other=s.kpis.find(k=>k.unitId!==a.unitId);assert(M.canReport(a,k,s));assert(M.canSee(a,other));assert(!M.canReport(a,other,s));assert(!M.canSeeEvidence(a,other));assert(M.canSeeEvidence(a,k));assert.throws(()=>M.addReport(s,a,other,[1],'',[],'2027-01-01'));s.years[2027].locked=true;assert(!M.canReport(a,k,s));});
test('cumulative reports do not add: preserve history, reviews and audit',()=>{const s=M.initial(c,false),a=s.accounts.find(a=>a.role==='unit'),k=s.kpis.find(k=>k.unitId===a.unitId),v=s.accounts.find(a=>a.role==='dev');M.addReport(s,a,k,[50],'first',[],'2027-01-01');M.addReview(s,v,k,'request','more evidence');assert.equal(M.assess(s,k).status,'need');M.addReport(s,a,k,[95],'second',[],'2027-01-02');assert.equal(M.latest(s,k).values[0],95);assert.equal(s.reports.length,2);assert.equal(s.reviews[0].status,'responded');assert.equal(M.assess(s,k).status,'need');assert.equal(s.audit.length,3);s.reviews[0].status='resolved';assert.equal(M.assess(s,k).status,'done');});
test('compound targets require every condition',()=>{const s=M.initial(c,false),a=s.accounts.find(a=>a.role==='unit'&&a.unitId==='LS'),k=s.kpis.find(k=>k.unitId==='LS'&&k.metrics.length===2&&k.metrics.every(m=>m.op==='lt'));assert(k);M.addReport(s,a,k,[4,10],'',[],'2027-01-01');assert.equal(M.assess(s,k).complete,false);assert.equal(M.assess(s,k).percent,50);});
test('clone year without reports',()=>{const s=M.initial(c,true),a=s.accounts[0];M.cloneYear(s,a,2027,2028);assert.equal(s.kpis.filter(k=>k.year===2028).length,77);assert(s.reports.every(r=>r.kpiId.startsWith('2027-')));assert.throws(()=>M.cloneYear(s,s.accounts[2],2027,2029));});

test('review roles and year lock',()=>{const s=M.initial(c,false),k=s.kpis[0];for(const role of ['owner','dev','institute','unit']){const a=s.accounts.find(a=>a.role===role);assert.equal(M.canReview(a,k,s),['owner','dev','institute'].includes(role));}s.years[k.year].locked=true;assert(!M.canReview(s.accounts.find(a=>a.role==='dev'),k,s));});

test('CSV UTF-8 BOM, quoted commas and quotes, newline and formula-injection guards',()=>{
 const csv=M.encodeCsv([['Mã KPI','Tên'],['CL-01','Việt Nam, "IFS"'],['CL-02','=1+1'],['CL-03','  @SUM(1)'],['CL-04','line\nnew']]);
 assert(csv.startsWith('\uFEFF'));assert(csv.includes('"Việt Nam, ""IFS"""'));assert(csv.includes(`"'=1+1"`));assert(csv.includes(`"'  @SUM(1)"`));assert(csv.includes('"line\nnew"'));assert(csv.includes('\r\n'));
});

test('every catalog criterion: exact threshold, unknown and compound semantics',()=>{
 for(const k of c.kpis)for(const m of k.metrics){
  if(m.target===null){assert.equal(M.targetProgress(m,1),null);assert.equal(M.attained(m,1),false);continue;}
  const target=m.target;
  assert.equal(M.attained(m,target),['gte','lte','eq'].includes(m.op),k.code+' '+m.op);
  assert.equal(M.targetProgress(m,null),null);
  const delta=m.kind==='count'||m.kind==='milestone'?1:0.001;
  if(target>=delta){const v=target-delta;assert.equal(M.attained(m,v),['lt','lte'].includes(m.op));if(!M.attained(m,v))assert(M.targetProgress(m,v)<100);}
  if((m.kind!=='percent'||target+delta<=100)&&(m.kind!=='milestone'||target+delta<=1)){const v=target+delta;assert.equal(M.attained(m,v),['gt','gte'].includes(m.op));if(!M.attained(m,v))assert(M.targetProgress(m,v)<100);}
 }
 assert.equal(M.targetProgress({op:'gte',target:100},99.999),99.99);
});

test('CSV target template round trip, strict year and formula rejection',()=>{
 const items=c.kpis.map(k=>({...k,year:2028}));const csv=M.targetTemplate(items),parsed=M.parseTargetCsv(csv,2028);
 assert.equal(parsed.length,c.kpis.flatMap(k=>k.metrics).length);
 assert.deepEqual(parsed,items.flatMap(k=>k.metrics.map((m,i)=>({code:k.code,index:i+1,target:m.target,label:m.label}))));
 assert.throws(()=>M.parseTargetCsv(csv,2027));assert.throws(()=>M.parseTargetCsv('Nam,MaKPI,TieuChi,MucTieu,Nhan\n2028,CL-01,1,=1+1,Test',2028));
 assert.deepEqual(M.parseTargetCsv('Nam;MaKPI;TieuChi;MucTieu;Nhan\n2028;CL-01;1;1.5;"Tiêu chí; Việt Nam"',2028),[{code:'CL-01',index:1,target:1.5,label:'Tiêu chí; Việt Nam'}]);
});

test('v0.21 Vietnam midnight, revisions, gains vs net, open requests and quarter close',()=>{
 const items=['a','b','c'].map(id=>({id,metrics:[{target:1,op:'gte'}]}));
 const add=(kpiId,createdAt,value)=>({kpiId,createdAt,values:[value],date:'2027-01-01'});
 const s={reviews:[],reports:[
  add('a','2027-01-31T16:59:59.999Z',1),
  add('a','2027-01-31T17:00:00.000Z',0),
  add('b','2027-01-31T17:00:00.000Z',1),
  add('b','2027-02-01T00:01:00.000Z',8),
  add('c','2027-02-28T17:00:00.000Z',1)
 ]};
 const now=Date.parse('2027-04-12T00:00:00Z');
 const months=()=>M.periodSeries(s,items,2027,1,now);
 assert.deepEqual(months().rows.map(r=>[r.done,r.gained,r.net]),[[1,1,1],[1,1,0],[2,1,1],[2,0,0]]);
 s.reviews.push({type:'request',kpiId:'b',createdAt:'2027-03-30T00:00:00Z',resolvedAt:'2027-03-31T17:00:00Z',status:'resolved'});
 assert.deepEqual(M.periodSeries(s,items,2027,3,now).rows.map(r=>[r.done,r.gained,r.net,r.partial]),[[1,1,1,false],[2,1,1,true]]);
 s.reviews[0].status='responded';assert.equal(months().rows.at(-1).done,1);
 s.reviews[0].status='resolved';delete s.reviews[0].resolvedAt;assert(months().incomplete);
 assert.equal(M.periodSeries(s,items,2028,1,now).rows.length,0);assert.equal(M.tally(s,[]).pct,null);
});

test('role boundaries for unit interaction, institute, Dev, and Owner',()=>{
 const s=M.initial(c,false),k=s.kpis[0],other=s.kpis.find(x=>x.unitId!==k.unitId);
 const unit=s.accounts.find(x=>x.unitId===k.unitId),dev=s.accounts[1],inst=s.accounts[2];
 for(const item of [k,other]){
  for(const actor of [s.accounts[0],inst]){assert(M.canReport(actor,item,s));assert(M.canReview(actor,item,s));}
  assert(!M.canReport(dev,item,s));assert(M.canReview(dev,item,s));
  assert(!M.canReview(unit,item,s));
 }
 assert(M.canComment(unit,k,s));assert(!M.canComment(unit,other,s));
 assert.throws(()=>M.addReview(s,unit,k,'request','test'));
 assert.throws(()=>M.addReview(s,unit,other,'comment','test'));
 M.addReview(s,unit,k,'comment','test');assert.equal(s.reviews.length,1);
 assert(!M.canComment({...inst,previewOnly:true},k,s));
 s.years[2027].locked=true;assert(!M.canComment(unit,k,s));
});
