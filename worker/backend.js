// Hosted authorization is provided by Sites dispatch. Never accept actor identity from request JSON.
const MAX_FILE=20*1024*1024, MAX_FILES=10;
class HttpError extends Error{constructor(status,message){super(message);this.status=status;this.revisionRace=false;}}
const fail=(status,message)=>{throw new HttpError(status,message)};
const assert=(condition,status,message)=>{if(!condition)fail(status,message)};
const iso=()=>new Date().toISOString();
const uuid=()=>crypto.randomUUID();
const validId=v=>typeof v==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(v);
const validUUID=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const clean=(x,n)=>typeof x==='string'?x.trim().slice(0,n):'';
const email=v=>clean(v,254).toLowerCase();
const validEmail=v=>/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
const admin=a=>a.role==='owner'||a.role==='dev';
const canManageCatalog=a=>admin(a)||a.role==='institute';
const actorLabel=a=>a.role==='owner'?'Quản trị hệ thống':a.name;
const protectedKpi=k=>k.year===2027&&k.source_row!==null;
const safeHeaders={'X-Robots-Tag':'noindex, nofollow','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Permissions-Policy':'camera=(), microphone=(), geolocation=()','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'self'; form-action 'self' https://accounts.google.com"};
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{...safeHeaders,'Content-Type':'application/json; charset=utf-8'}});
const sql=(env,statement,...args)=>env.DB.prepare(statement).bind(...args);
const rows=async(env,st,...args)=>(await sql(env,st,...args).all()).results;
const first=(env,st,...args)=>sql(env,st,...args).first();
const dbparse=s=>JSON.parse(s);
const ownerEmail=env=>email(env.OWNER_EMAIL);
const expectedDrive=env=>email(env.DRIVE_EXPECTED_EMAIL);
const siteOrigin=env=>{const value=env.SITE_ORIGIN;assert(typeof value==='string'&&/^https:\/\/[^/]+$/.test(value),503,'Chưa cấu hình địa chỉ hệ thống.');return value;};
function identity(req,required=true){
 const principal=clean(req.headers.get('oai-authenticated-user-id'),256),mail=email(req.headers.get('oai-authenticated-user-email'));
 if(!principal||!validEmail(mail)){if(required)fail(401,'Cần đăng nhập bằng tài khoản được cấp quyền.');return null;}
 return {principal,email:mail};
}
function postGuard(req){
 assert(req.headers.get('Origin')===new URL(req.url).origin,403,'Yêu cầu phải đến từ chính website.');
}
async function input(req){
 const n=Number(req.headers.get('Content-Length')||0);assert(n<=200000,413,'Nội dung quá lớn');
 const t=await req.text();assert(t.length<=200000,413,'Nội dung quá lớn');
 let d;try{d=JSON.parse(t)}catch{fail(400,'JSON không hợp lệ')};assert(d&&typeof d==='object'&&!Array.isArray(d),400,'Dữ liệu không hợp lệ');return d;
}
async function getMeta(env){return await first(env,'SELECT rev,initialized FROM app_meta WHERE id=1')||{rev:0,initialized:0};}
// Reserved unit preview accounts may browse the dashboard only.
const previewOnly=a=>a.role==='unit'&&/^qa[.]edge@/i.test(a.username||'');
const mapAccount=a=>({archived:a.principal==="archived:"+a.id,id:a.id,previewOnly:previewOnly(a),role:a.role,name:a.name,unitId:a.unit_id,active:!!a.active,email:a.auth_kind==='local'?null:a.email,username:a.username||null,authKind:a.sessionKind||a.auth_kind||'site',linked:!!a.principal});
async function getActor(env,who){
 const a=await first(env,"SELECT * FROM accounts WHERE email=? AND principal=? AND active=1 AND auth_kind='site'",who.email,who.principal);
 assert(a,403,'Tài khoản chưa được cấp quyền, chưa kích hoạt hoặc đã khóa.');
 if(a.role==='owner')assert(who.email===ownerEmail(env),403,'quản trị viên không hợp lệ.');
 return a;
}
function auditStmt(env,a,action,detail){return sql(env,'INSERT INTO audit(id,actor_id,actor_label,action,detail,created_at) VALUES(?,?,?,?,?,?)',uuid(),a.id,a.username?actorLabel(a)+' ('+a.username+')':actorLabel(a),action,typeof detail==='string'?detail:JSON.stringify(detail),iso());}
async function commit(env,rev,stmts){
 try{return await env.DB.batch([sql(env,'UPDATE app_meta SET rev=CASE WHEN rev=? THEN rev+1 ELSE NULL END WHERE id=1',rev),...stmts]);}
 catch(e){if(String(e?.message).match(/NOT NULL constraint failed: (?:qa_)?app_meta[.]rev/)){const err=new HttpError(409,'Dữ liệu vừa được cập nhật ở nơi khác. Tải lại và thử lại.');err.revisionRace=true;throw err;}if(/UNIQUE constraint failed/.test(String(e?.message)))fail(409,'Dữ liệu đã tồn tại hoặc bị cập nhật đồng thời.');throw e;}
}
async function init(env,who,catalog,initialPassword){
 assert(who.email===ownerEmail(env),403,'Không có quyền thực hiện thao tác này.');
 // An explicit POST by the verified Owner seeds only the canonical catalog; no sample progress.
 await sql(env,'INSERT OR IGNORE INTO app_meta(id,rev,initialized) VALUES(1,0,0)').run();
 const meta=await getMeta(env);
 if(meta.initialized)return;
 assert(!catalog.digest,409,'Chỉ được phục hồi dữ liệu đã sao lưu.');
 const owner={id:uuid(),name:'Chủ sở hữu',role:'owner'};
 const st=[...catalog.units.map(u=>sql(env,'INSERT INTO units(id,data) VALUES(?,?)',u.id,JSON.stringify(u))),sql(env,'INSERT INTO years(year,locked) VALUES(?,0)',catalog.year),
 ...catalog.kpis.map(k=>sql(env,'INSERT INTO kpis(id,unit_id,year,code,no,title,metrics,active,source_row) VALUES(?,?,?,?,?,?,?,?,?)',k.id,k.unitId,k.year,k.code,k.no,k.title,JSON.stringify(k.metrics),1,k.sourceRow)),
 sql(env,'INSERT INTO accounts(id,email,principal,role,unit_id,name,active,created_at) VALUES(?,?,?,?,?,?,1,?)',owner.id,who.email,who.principal,'owner',null,owner.name,iso()),
 sql(env,'UPDATE app_meta SET initialized=1 WHERE id=1'),auditStmt(env,owner,'Khởi tạo hệ thống','77 KPI năm 2027; kết quả trống')];
 if(initialPassword){
  assert(env.IFS_AUTH==='local'&&validEmail(who.email)&&validUsername(who.email)&&initialPassword.length>=8,400,'Kiểm tra cấu hình nội bộ.');
  if(env.CLOUD)st.push(sql(env,'INSERT INTO access_codes VALUES(?,?)',owner.id,env.OWNER_HASH));
  st.push(sql(env,'INSERT INTO local_credentials(account_id,username,password_mac,created_at,changed_at) VALUES(?,?,?,?,?)',owner.id,who.email,await passwordHash(env,who.email,initialPassword),iso(),iso()));
 }
 await commit(env,meta.rev,st);
}
async function activate(env,who){
 const a=await first(env,"SELECT * FROM accounts WHERE email=? AND active=1 AND auth_kind='site'",who.email);assert(a,403,'Email chưa được cấp tài khoản trong IFS KPI.');
 if(a.role==='owner')assert(who.email===ownerEmail(env),403,'quản trị viên không hợp lệ');
 if(a.principal){assert(a.principal===who.principal,403,'Danh tính không khớp tài khoản đã kích hoạt.');return;}
 const meta=await getMeta(env);
 await commit(env,meta.rev,[sql(env,'UPDATE accounts SET principal=? WHERE id=? AND principal IS NULL AND active=1',who.principal,a.id),auditStmt(env,a,'Kích hoạt tài khoản','Đăng nhập và gắn danh tính đã xác thực')]);
}
function kpiMap(k){return{id:k.id,unitId:k.unit_id,year:k.year,code:k.code,no:k.no,title:k.title,metrics:dbparse(k.metrics),active:!!k.active,sourceRow:k.source_row};}
async function state(env,a){
 const unit=a.role==='unit'?a.unit_id:null;
 const visible=canManageCatalog(a)?'':' WHERE k.active=1';
 const evidenceWhere=previewOnly(a)?' WHERE k.unit_id=? AND 0':unit?" WHERE k.unit_id=? AND k.active=1 AND e.state='committed'":(canManageCatalog(a)?" WHERE e.state='committed'":" WHERE k.active=1 AND e.state='committed'");
 const q=await env.DB.batch([
 sql(env,'SELECT data FROM units'),
 sql(env,'SELECT year,locked FROM years ORDER BY year'),
 sql(env,'SELECT k.* FROM kpis k'+visible+' ORDER BY k.year,k.unit_id,k.no'),
 sql(env,'SELECT r.* FROM reports r JOIN kpis k ON k.id=r.kpi_id'+visible+' ORDER BY r.created_at,r.rowid'),
 sql(env,'SELECT e.id,e.report_id,e.name,e.size,e.mime FROM evidence e JOIN kpis k ON k.id=e.kpi_id'+evidenceWhere+' ORDER BY e.created_at',...(unit?[unit]:[])),
 sql(env,'SELECT r.* FROM reviews r JOIN kpis k ON k.id=r.kpi_id'+visible+' ORDER BY r.created_at,r.rowid'),
 admin(a)?sql(env,"SELECT a.*,lc.username FROM accounts a LEFT JOIN local_credentials lc ON lc.account_id=a.id"+(a.role==='dev'?" WHERE a.role<>'owner'":'')+' ORDER BY a.created_at'):sql(env,'SELECT a.*,lc.username FROM accounts a LEFT JOIN local_credentials lc ON lc.account_id=a.id WHERE a.id=?',a.id),
 a.role==='owner'?sql(env,'SELECT * FROM audit ORDER BY created_at DESC,rowid DESC LIMIT 1000'):sql(env,'SELECT * FROM audit WHERE 0'),
 sql(env,'SELECT rev FROM app_meta WHERE id=1'),
 sql(env,'SELECT google_email,connected_at,root_id FROM drive_config WHERE id=1')
 ]);
 const [units,years,kpis,reports,files,reviews,accounts,audit,meta,dc]=q.map(x=>x.results);
 const fileMap=new Map;for(const f of files){if(!fileMap.has(f.report_id))fileMap.set(f.report_id,[]);fileMap.get(f.report_id).push({id:f.id,name:f.name,size:f.size,type:f.mime});}
 return {asOf:iso(),actor:mapAccount(a),units:units.map(x=>dbparse(x.data)),years:Object.fromEntries(years.map(y=>[y.year,{locked:!!y.locked}])),kpis:kpis.map(kpiMap),reports:reports.map(r=>({id:r.id,kpiId:r.kpi_id,actor:r.actor_label,metrics:dbparse(r.metrics),values:dbparse(r.vals),notes:r.notes,date:r.report_date,createdAt:r.created_at,files:fileMap.get(r.id)||[]})),reviews:reviews.map(r=>({id:r.id,kpiId:r.kpi_id,actor:r.actor_label,type:r.type,message:r.message,status:r.status,resolvedAt:r.resolved_at,createdAt:r.created_at})),accounts:accounts.map(mapAccount),audit:audit.reverse().map(r=>({id:r.id,actor:r.actor_label,action:r.action,detail:r.detail,createdAt:r.created_at})),rev:meta[0].rev,drive:{native:!!env.CLOUD,connected:!!env.CLOUD||!!dc[0]?.google_email,configured:!!dc.length,...(a.role==='owner'?{expectedEmail:expectedDrive(env),callbackUrl:siteOrigin(env)+'/api/drive/callback',email:dc[0]?.google_email||null,connectedAt:dc[0]?.connected_at||null,rootId:dc[0]?.root_id||null}:{} )}};
}
async function writableKpi(env,id,a,role){
 assert(validId(id),400,'Mã KPI không hợp lệ');
 const k=await first(env,'SELECT k.*, y.locked FROM kpis k JOIN years y ON y.year=k.year WHERE k.id=?',id);
 assert(k,404,'Không tìm thấy KPI');
 assert(!k.locked,409,'Năm KPI đã khóa.');
 if(role==='reporter')assert(k.active&&(a.role==='unit'?a.unit_id===k.unit_id:['owner','institute'].includes(a.role)),403,'Không có quyền cập nhật KPI này.');
 if(role==='commenter')assert(a.role==='unit'&&a.unit_id===k.unit_id&&k.active,403,'Chỉ được trao đổi trên KPI thuộc đơn vị mình.');
 if(role==='reviewer')assert((admin(a)||a.role==='institute')&&k.active,403,'Không có quyền thực hiện thao tác này.');
 if(role==='catalog')assert(canManageCatalog(a),403,'Không có quyền thực hiện thao tác này.');
 return k;
}
function metricsCheck(metrics){
 assert(Array.isArray(metrics)&&metrics.length>0&&metrics.length<=12,400,'Cần 1–12 tiêu chí.');
 return metrics.map(m=>{
  assert(m&&typeof m==='object',400,'Tiêu chí không hợp lệ');
  const label=clean(m.label,300),unit=clean(m.unit,80),kind=m.kind,op=m.op,target=m.target;
  assert(label&&['count','percent','money','milestone','unknown'].includes(kind)&&['gte','gt','lte','lt','eq'].includes(op),400,'Tiêu chí không hợp lệ');
  assert(target===null||typeof target==='number'&&Number.isFinite(target)&&target>=0&&target<=1e15,400,'Mục tiêu không hợp lệ');
  assert(kind!=='percent'||target===null||target<=100,400,'Tỷ lệ phải từ 0 đến 100');
  assert(kind!=='count'||target===null||Number.isInteger(target),400,'Mục tiêu số lượng phải là số nguyên');
  assert(kind!=='milestone'||target===null||[0,1].includes(target),400,'Mốc phải bằng 0 hoặc 1');
  return {label,kind,op,target,unit};
 });
}
function valuesCheck(metrics,vals){assert(Array.isArray(vals)&&vals.length===metrics.length,400,'Sai số lượng tiêu chí');for(let i=0;i<metrics.length;i++){const v=vals[i],m=metrics[i];assert(v===null||typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=1e15,400,'Giá trị không hợp lệ');if(v===null)continue;assert(m.kind!=='percent'||v<=100,400,'Tỷ lệ không được vượt 100%');assert(m.kind!=='milestone'||[0,1].includes(v),400,'Mốc chỉ nhận 0/1');if(m.kind==='count')assert(Number.isInteger(v),400,'Số lượng phải là số nguyên');}}
function dateCheck(date,year){assert(typeof date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(date)&&Number(date.slice(0,4))===year,400,'Ngày báo cáo phải thuộc năm KPI.');const d=new Date(date+'T00:00:00Z');assert(Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===date,400,'Ngày không hợp lệ');}
async function mutate(env,a,d){
 const meta=await getMeta(env);const rev=meta.rev;const action=d.action;
 // Read the account again after rev snapshot; commit guard rejects any concurrent role/year change.
 const live=await first(env,'SELECT * FROM accounts WHERE id=? AND active=1',a.id);assert(live&&live.principal===a.principal&&live.role===a.role,403,'Quyền tài khoản đã thay đổi.');
 let st=[],label='';
 /** @type {string|Record<string,unknown>} */
 let detail='';
 /** @type {{username:string,password:string,code?:string}|null} */
 let credential=null;
 if(action==='report'){
  const k=await writableKpi(env,d.kpiId,a,'reporter');assert(validUUID(d.id),400,'Mã lần nộp không hợp lệ');
  const existing=await first(env,'SELECT id,kpi_id,actor_id,vals,notes,report_date FROM reports WHERE id=?',d.id);if(existing){assert(existing.actor_id===a.id&&existing.kpi_id===k.id,409,'Mã lần nộp không hợp lệ');
   const saved=await rows(env,"SELECT id FROM evidence WHERE report_id=? AND state='committed'",d.id);
   const ids=d.fileIds??[];
   assert(existing.vals===JSON.stringify(d.values)&&existing.notes===clean(d.notes,12000)&&existing.report_date===d.date&&Array.isArray(ids)&&ids.length===saved.length&&saved.every(f=>ids.includes(f.id)),409,'Báo cáo đã được lưu với nội dung khác. Kiểm tra lịch sử trước khi tạo lần cập nhật mới.');
   return {id:d.id,duplicate:true};
  }
  assert(Object.hasOwn(d,'lastReportId')&&(d.lastReportId===null||validUUID(d.lastReportId)),400,'Thiếu phiên bản kết quả; tải lại trang trước khi nộp.');{const latest=await first(env,'SELECT id FROM reports WHERE kpi_id=? ORDER BY created_at DESC,rowid DESC LIMIT 1',k.id);assert((latest?.id??null)===d.lastReportId,409,'KPI đã có kết quả mới từ tài khoản khác. Hãy tải lại và đối chiếu trước khi nộp.');}
  const metrics=dbparse(k.metrics);valuesCheck(metrics,d.values);dateCheck(d.date,k.year);
  const notes=clean(d.notes,12000);const ids=d.fileIds||[];assert(Array.isArray(ids)&&ids.length<=MAX_FILES&&new Set(ids).size===ids.length&&ids.every(validUUID),400,'Danh sách minh chứng không hợp lệ');
  const fs=await rows(env,"SELECT * FROM evidence WHERE report_id=? AND actor_id=? AND kpi_id=? AND state='uploaded'",d.id,a.id,k.id);
  assert(fs.length===ids.length&&ids.every(id=>fs.some(f=>f.id===id)),409,'Tệp chưa tải xong hoặc không thuộc lần nộp này.');
  if(fs.length&&env.CLOUD){for(const f of fs)assert(f.drive_id==='db_'+f.id,409,'Tệp sai kho.');}else if(fs.length){const token=await accessToken(env,await config(env));for(const f of fs)await evidenceMeta(token,f);}
  assert(d.values.some(v=>v!==null)||notes||fs.length,400,'Nhập kết quả, ghi chú hoặc minh chứng.');
  st=[sql(env,'INSERT INTO reports(id,kpi_id,actor_id,actor_label,metrics,vals,notes,report_date,created_at) VALUES(?,?,?,?,?,?,?,?,?)',d.id,k.id,a.id,actorLabel(a),k.metrics,JSON.stringify(d.values),notes,d.date,iso()),
  sql(env,"UPDATE evidence SET state='committed' WHERE report_id=? AND actor_id=? AND kpi_id=? AND state='uploaded'",d.id,a.id,k.id),
  sql(env,"UPDATE reviews SET status='responded' WHERE kpi_id=? AND type='request' AND status='open'",k.id)];
  label=env.IFS_AUTH==='local'&&!d.lastReportId?'Nộp KPI':'Cập nhật KPI';detail={kpi:k.code,year:k.year,revision:d.id,files:ids.length};
 }else if(action==='review'){
  const k=await writableKpi(env,d.kpiId,a,a.role==='unit'&&d.type==='comment'?'commenter':'reviewer');assert(['comment','request'].includes(d.type),400,'Loại nhận xét không hợp lệ');const msg=clean(d.message,12000);assert(msg,400,'Nhập nội dung nhận xét');
  assert(validUUID(d.id),400,'Mã thao tác không hợp lệ');const prior=await first(env,'SELECT * FROM reviews WHERE id=?',d.id);if(prior){assert(prior.actor_id===a.id&&prior.kpi_id===k.id,409,'Nhận xét đã tồn tại');return {duplicate:true};}
  st=[sql(env,'INSERT INTO reviews(id,kpi_id,actor_id,actor_label,type,message,status,created_at) VALUES(?,?,?,?,?,?,?,?)',d.id,k.id,a.id,actorLabel(a),d.type,msg,d.type==='request'?'open':'posted',iso())];label=d.type==='request'?'Yêu cầu bổ sung':'Nhận xét';detail={kpi:k.code,year:k.year,reviewId:d.id,type:d.type};
 }else if(action==='resolve'){
  const k=await writableKpi(env,d.kpiId,a,'reviewer');const r=await first(env,'SELECT * FROM reviews WHERE id=? AND kpi_id=?',d.id,k.id);assert(r?.type==='request',404,'Không tìm thấy yêu cầu');if(r.status==='resolved')return{duplicate:true};st=[sql(env,"UPDATE reviews SET status='resolved',resolved_at=?,resolved_by=? WHERE id=?",iso(),a.id,r.id)];label='Đóng yêu cầu';detail={kpi:k.code,reviewId:r.id};
 }else{
  const catalogAction=['save-kpi','archive-kpi','import-targets'].includes(action);
  assert(catalogAction?canManageCatalog(a):admin(a),403,'Không có quyền thực hiện thao tác này.');
  if(action==='create-account'){
   const name=clean(d.name,150),role=d.role;assert(name,400,'Nhập tên hiển thị.');assert(['unit','institute','dev'].includes(role)&&(role!=='dev'||a.role==='owner'),403,'Không được cấp vai trò này.');
   const uid=role==='unit'?d.unitId:null;assert(role!=='unit'||validId(uid)&&!!await first(env,'SELECT id FROM units WHERE id=?',uid),400,'Đơn vị không hợp lệ.');
   const id=uuid();
   if(env.IFS_AUTH==='local')assert(validEmail(normalizeUsername(d.username))&&validUsername(normalizeUsername(d.username)),400,'Tên tài khoản cần có dạng phong.khoa@ifs.vn.');
   if(d.username!==undefined){
    const username=normalizeUsername(d.username);assert(username!==ownerEmail(env),409,'Tên đăng nhập không khả dụng.');assert(validUsername(username),400,'Tên đăng nhập gồm 3–100 ký tự a-z, 0-9, dấu @, chấm, gạch dưới hoặc gạch ngang.');
    const {password,mac}=await issue(env,username,d,role);await availableUnit(env,role,uid,username);
    st=[sql(env,"INSERT INTO accounts(id,email,principal,role,unit_id,name,active,created_at,auth_kind) VALUES(?,?,?,?,?,?,1,?,'local')",id,'local-'+id+'@accounts.invalid','local:'+id,role,uid,name,iso()),sql(env,'INSERT INTO local_credentials(account_id,username,password_mac,created_at,changed_at) VALUES(?,?,?,?,?)',id,username,mac,iso(),iso())];
    credential={username,password};label='Cấp tài khoản';detail={username,role,unitId:uid};
   }else{
    await availableUnit(env,role,uid);const mail=email(d.email);assert(validEmail(mail)&&mail!==ownerEmail(env)&&!mail.endsWith('@accounts.invalid'),400,'Email không hợp lệ hoặc được bảo vệ.');
    st=[sql(env,'INSERT INTO accounts(id,email,principal,role,unit_id,name,active,created_at) VALUES(?,?,NULL,?,?,?,?,?)',id,mail,role,uid,name,1,iso())];label='Cấp tài khoản';detail={email:mail,role,unitId:uid};
   }
  }else if(action==='archive-account'||action==='toggle-account'||action==='reset-password'){
   const target=await first(env,'SELECT a.*,lc.username FROM accounts a LEFT JOIN local_credentials lc ON lc.account_id=a.id WHERE a.id=?',d.id);assert(target&&target.principal!=='archived:'+target.id&&target.role!=='owner'&&target.id!==a.id&&(target.role!=='dev'||a.role==='owner'),403,'Không được thay đổi tài khoản này.');
   if(action==='toggle-account'&&!target.active)await availableUnit(env,target.role,target.unit_id,target.username,target.id);
   if(action==='archive-account'){
    st=[sql(env,'UPDATE accounts SET active=0,principal=? WHERE id=?','archived:'+target.id,target.id),sql(env,'DELETE FROM local_sessions WHERE account_id=?',target.id),sql(env,"UPDATE local_credentials SET password_mac='retired',changed_at=? WHERE account_id=?",iso(),target.id)];
    label='Xóa tài khoản (giữ lịch sử)';
   }else if(action==='reset-password'){
    assert(target.auth_kind==='local'&&target.username,400,'Chỉ đặt lại mật khẩu cho tài khoản tên đăng nhập.');
    const {password,mac}=await issue(env,target.username,d,target.role);
    st=[sql(env,'UPDATE local_credentials SET password_mac=?,changed_at=? WHERE account_id=?',mac,iso(),target.id),sql(env,'DELETE FROM local_sessions WHERE account_id=?',target.id)];
    credential={username:target.username,password};label='Đặt lại mật khẩu';
   }else{st=[sql(env,'UPDATE accounts SET active=? WHERE id=?',target.active?0:1,target.id),sql(env,'DELETE FROM local_sessions WHERE account_id=?',target.id)];label=target.active?'Khóa tài khoản':'Mở tài khoản';}
   detail=target.username?{username:target.username}:{email:target.email};
  }else if(action==='save-kpi'){
   const title=clean(d.title,4000),metrics=metricsCheck(d.metrics);assert(title,400,'Nhập tên chỉ tiêu.');
   if(d.id){const k=await writableKpi(env,d.id,a,'catalog');assert(!protectedKpi(k)||['qa','rebuild','recovery'].includes(env.IFS_MODE),409,'KPI nguồn 2027 được bảo vệ. Dùng quy trình thay đổi danh mục đã được Viện phê duyệt.');const old=dbparse(k.metrics),r=await first(env,'SELECT id FROM reports WHERE kpi_id=? LIMIT 1',k.id);if(r)assert(metrics.length===old.length&&metrics.every((m,i)=>m.kind===old[i].kind&&m.unit===old[i].unit&&m.label===old[i].label),409,'KPI đã có báo cáo: không đổi cấu trúc hoặc ý nghĩa tiêu chí.');
    st=[sql(env,'UPDATE kpis SET title=?,metrics=? WHERE id=?',title,JSON.stringify(metrics),k.id)];label='Sửa KPI';detail={id:k.id,before:{title:k.title,metrics:old},after:{title,metrics},sourceChange:protectedKpi(k)};
   }else{const y=await first(env,'SELECT * FROM years WHERE year=?',d.year);assert(y&&!y.locked,409,'Năm không tồn tại hoặc đã khóa');assert(await first(env,'SELECT id FROM units WHERE id=?',d.unitId),400,'Đơn vị không hợp lệ');const n=await first(env,'SELECT coalesce(max(no),0)+1 AS n FROM kpis WHERE year=? AND unit_id=?',d.year,d.unitId);const code=d.unitId+'-'+String(n.n).padStart(2,'0'),id=d.year+'-'+code;
    st=[sql(env,'INSERT INTO kpis(id,unit_id,year,code,no,title,metrics,active,source_row) VALUES(?,?,?,?,?,?,?,1,NULL)',id,d.unitId,d.year,code,n.n,title,JSON.stringify(metrics))];label='Tạo KPI';detail={id,title};
   }
  }else if(action==='import-targets'){
   const yr=d.year;assert(Number.isInteger(yr)&&yr>2027&&yr<=2100,409,'Không nhập mục tiêu vào năm nguồn 2027 hoặc năm cũ.');
   assert(d.expectedRevision===rev,409,'Danh mục đã thay đổi. Tải lại và xem trước file.');
   const y=await first(env,'SELECT * FROM years WHERE year=?',yr);assert(y&&!y.locked,409,'Năm không tồn tại hoặc đã khóa.');
   assert(!await first(env,'SELECT r.id FROM reports r JOIN kpis k ON k.id=r.kpi_id WHERE k.year=? LIMIT 1',yr),409,'Năm đã có báo cáo; không nhập mục tiêu hàng loạt.');
   const reason=clean(d.reason,500);assert(reason,400,'Nhập lý do nhập mục tiêu năm mới.');
   const ks=await rows(env,'SELECT * FROM kpis WHERE year=? AND active=1 ORDER BY code',yr);
   const expected=ks.flatMap(k=>dbparse(k.metrics).map((m,i)=>({k,m,i})));
   assert(expected.length>0&&Array.isArray(d.targets)&&d.targets.length===expected.length&&d.targets.length<=1500,400,'File phải có đủ toàn bộ tiêu chí đang hoạt động của năm.');
   const map=new Map();for(const t of d.targets){assert(t&&typeof t.code==='string'&&Number.isInteger(t.index)&&t.index>=1&&(t.target===null||typeof t.target==='number'),400,'Dòng mục tiêu không hợp lệ.');const key=t.code+':'+t.index;assert(!map.has(key),400,'Tiêu chí trùng trong file.');map.set(key,t);}
   const changes=[];
   for(const k of ks){const before=dbparse(k.metrics);const after=metricsCheck(before.map((m,i)=>{const t=map.get(k.code+':'+(i+1));assert(t&&t.label===m.label,400,'Mã hoặc nhãn tiêu chí không khớp danh mục: '+k.code);return {...m,target:t.target};}));if(after.some((m,i)=>m.target!==before[i].target))changes.push({id:k.id,before,after});}
   assert(changes.length>0,400,'Không có mục tiêu thay đổi.');
   // Bounded batches: 25 rows × 3 parameters + year, below D1 parameter cap.
   for(let i=0;i<changes.length;i+=25){const c=changes.slice(i,i+25);st.push(sql(env,'UPDATE kpis SET metrics=CASE id '+c.map(()=> 'WHEN ? THEN ?').join(' ')+' ELSE metrics END WHERE year=? AND id IN ('+c.map(()=>'?').join(',')+')',...c.flatMap(x=>[x.id,JSON.stringify(x.after)]),yr,...c.map(x=>x.id)));}
   label='Nhập mục tiêu năm mới';detail={year:yr,reason,changes};
  }else if(action==='archive-kpi'){
   const k=await writableKpi(env,d.id,a,'catalog');assert(!protectedKpi(k)||['qa','rebuild','recovery'].includes(env.IFS_MODE),409,'Không thể lưu trữ KPI nguồn 2027.');st=[sql(env,'UPDATE kpis SET active=? WHERE id=?',k.active?0:1,k.id)];label=k.active?'Lưu trữ KPI':'Khôi phục KPI';detail={id:k.id,title:k.title,sourceChange:protectedKpi(k),before:{active:k.active},after:{active:k.active?0:1}};
  }else if(action==='lock-year'){
   const y=await first(env,'SELECT * FROM years WHERE year=?',d.year);assert(y,404,'Không có năm KPI');st=[sql(env,'UPDATE years SET locked=? WHERE year=?',y.locked?0:1,y.year)];label=y.locked?'Mở khóa năm':'Khóa năm';detail=String(y.year);
  }else if(action==='clone-year'){
   const from=Number(d.from),to=Number(d.to);assert(Number.isInteger(to)&&to>=2020&&to<=2100&&from!==to,400,'Năm mới không hợp lệ');assert(await first(env,'SELECT year FROM years WHERE year=?',from),404,'Không có năm nguồn');assert(!await first(env,'SELECT year FROM years WHERE year=?',to),409,'Năm đã tồn tại');
   st=[sql(env,'INSERT INTO years(year,locked) VALUES(?,0)',to),sql(env,"INSERT INTO kpis(id,unit_id,year,code,no,title,metrics,active,source_row) SELECT ?||'-'||code,unit_id,?,code,no,title,metrics,1,NULL FROM kpis WHERE year=? AND active=1",String(to),to,from)];label='Sao chép năm KPI';detail=from+' → '+to;
  }else fail(400,'Thao tác không được hỗ trợ');
 }
 if(env.CLOUD&&credential){
  credential.code=random().slice(0,20);
  st.push(sql(env,'INSERT OR REPLACE INTO access_codes SELECT account_id,? FROM local_credentials WHERE username=?',await sha(credential.code),credential.username));
 }
 await commit(env,rev,[...st,auditStmt(env,a,label,detail)]);return{ok:true,...(credential?{credential}:{})};
}
const enc=new TextEncoder(),dec=new TextDecoder();
function b64(bytes){let s='';for(const x of bytes)s+=String.fromCharCode(x);return btoa(s).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');}
function unb64(s){return Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-s.length%4)%4)),c=>c.charCodeAt(0));}
const random=()=>b64(crypto.getRandomValues(new Uint8Array(32)));
const sha=async x=>b64(new Uint8Array(await crypto.subtle.digest('SHA-256',typeof x==='string'?enc.encode(x):x)));
const normalizeUsername=v=>typeof v==='string'?v.trim().toLowerCase():'';
const validUsername=v=>typeof v==='string'&&v.length>=3&&v.length<=100&&/^[a-z0-9][a-z0-9_.-]*(?:@[a-z0-9][a-z0-9_.-]*)?$/.test(v);
const SESSION_AGE=43200,PERSONAL_AGE=30*86400;
const sessionCookie=(token,maxAge=SESSION_AGE)=>'ifs_session='+token+'; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age='+maxAge;
function cookieToken(req){const m=(req.headers.get('Cookie')||'').match(/(?:^|;\s*)ifs_session=([^;]*)/);return m?m[1]:null;}
async function passwordMac(env,username,password){
 let raw;try{raw=unb64(env.LOCAL_AUTH_KEY||'')}catch{}
 assert(raw?.length===32,503,'Đăng nhập tên tài khoản chưa được cấu hình.');
 const key=await crypto.subtle.importKey('raw',raw,{name:'HMAC',hash:'SHA-256'},false,['sign']);
 return b64(new Uint8Array(await crypto.subtle.sign('HMAC',key,enc.encode('ifs-local-v1\n'+username+'\n'+password))));
}
// New passwords use salted, peppered PBKDF2. Existing credentials remain valid until reset.
async function availableUnit(env,role,unitId,username,exceptId=''){
 if(role==='institute'){
  const existing=await first(env,"SELECT id FROM accounts WHERE role='institute' AND id<>? AND (principal IS NULL OR principal<>('archived:'||id)) LIMIT 1",exceptId);
  assert(!existing,409,'Đã có tài khoản Viện. Hãy mở khóa hoặc đặt lại mật khẩu cho tài khoản hiện có.');
  return;
 }
 if(role!=='unit'||previewOnly({role,username}))return;
 const active=await first(env,`SELECT a.id FROM accounts a LEFT JOIN local_credentials c ON c.account_id=a.id
 WHERE a.active=1 AND a.role='unit' AND a.unit_id=? AND coalesce(c.username,'') NOT LIKE 'qa.edge@%' LIMIT 1`,unitId);
 assert(!active,409,'Đơn vị đã có tài khoản hoạt động. Đặt lại mật khẩu hoặc khóa tài khoản cũ trước.');
}
async function issue(env,username,d,role){
 assert(!d.password,400,'Hệ thống cấp mật khẩu ban đầu.');
 const password=env.IFS_AUTH==='local'?env.DEFAULT_ACCOUNT_PASSWORD:random().slice(0,18);
 assert(typeof password==='string'&&password.length>=8&&password.length<=128,503,'Chưa cấu hình mật khẩu mặc định.');
 return {password,mac:await passwordHash(env,username,password)};
}
function personal(value){
 assert(typeof value==='string'&&value.trim().length>=12&&!value.includes('12345678'),400,'Chọn mật khẩu riêng từ 12 đến 128 ký tự, không chứa mật khẩu mặc định.');
 return choosePassword(value);
}
function choosePassword(value){
 if(value===undefined||value==='')return random();
 assert(typeof value==='string'&&value.length>=12&&value.length<=128&&!!value.trim(),400,'Mật khẩu phải có 12–128 ký tự, không được chỉ gồm khoảng trắng.');
 return value;
}
async function passwordHash(env,username,password,previous){
 const mac=await passwordMac(env,username,password);
 if(previous!==undefined&&!previous.startsWith('v2$'))return mac;
 const salt=previous?previous.split('$')[2]:b64(crypto.getRandomValues(new Uint8Array(16)));
 const key=await crypto.subtle.importKey('raw',unb64(mac),'PBKDF2',false,['deriveBits']);
 const bits=await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:unb64(salt),iterations:100000},key,256);
 return 'v2$100000$'+salt+'$'+b64(new Uint8Array(bits));
}
function sameMac(a,b){if(typeof a!=='string'||typeof b!=='string'||a.length!==b.length)return false;let diff=0;for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);return diff===0;}
async function throttle(env,key,bucket,limit){
 const hit=await first(env,'INSERT INTO login_throttle(key,bucket,attempts) VALUES(?,?,1) ON CONFLICT(key) DO UPDATE SET attempts=CASE WHEN bucket=excluded.bucket THEN attempts+1 ELSE 1 END,bucket=excluded.bucket RETURNING attempts',key,bucket);
 assert(hit.attempts<=limit,429,'Quá nhiều lần đăng nhập. Vui lòng thử lại sau 15 phút.');
}
const savedCookie=(id,token,age)=>sessionCookie(token,age).replace('ifs_session','ifs_saved_'+id);
function savedTokens(req){
 return [...(req.headers.get('Cookie')||'').matchAll(/(?:^|;\s*)ifs_saved_([a-f0-9-]{36})=([-a-zA-Z0-9_]{43})(?=;|$)/g)].slice(0,16).map(([,id,token])=>({id,token}));
}
async function savedSessions(req,env,path){
 const list=savedTokens(req),now=Math.floor(Date.now()/1000);
 if(path==='/api/forget'){
  const res=json({ok:true});
  for(const {id,token} of list){
   await sql(env,'DELETE FROM local_sessions WHERE token_hash=? AND account_id=?',await sha(token),id).run();
   res.headers.append('Set-Cookie',savedCookie(id,'',0));
   if(token===cookieToken(req))res.headers.append('Set-Cookie',sessionCookie('',0));
  }
  return res;
 }
 const wanted=path==='/api/switch'?(await input(req)).id:null,accounts=[];
 for(const {id,token} of list){
  const a=await first(env,'SELECT a.*,lc.username,ls.expires_at FROM local_sessions ls JOIN accounts a ON a.id=ls.account_id JOIN local_credentials lc ON lc.account_id=a.id WHERE ls.token_hash=? AND a.id=? AND ls.expires_at>? AND a.active=1',await sha(token),id,now);
  if(!a||!credentialAllowed(env,a))continue;
  if(wanted===id){
   await auditStmt(env,a,'Chuyển tài khoản',{method:'local'}).run();
   const res=json({ok:true});res.headers.set('Set-Cookie',sessionCookie(token,a.expires_at-now));return res;
  }
  accounts.push({id,username:a.username});
 }
 assert(path==='/api/saved',401,'Phiên đã hết hạn. Vui lòng đăng nhập lại.');
 return json({accounts});
}
async function login(req,env){
 const d=await input(req),username=normalizeUsername(d.username),password=typeof d.password==='string'?d.password:'';
 assert(validUsername(username)&&password.length<=128,401,'Tên đăng nhập hoặc mật khẩu không đúng.');
 const bucket=Math.floor(Date.now()/900000);
 const ipKey='ip:'+await sha(req.headers.get('CF-Connecting-IP')||'unknown'),userKey='user:'+await sha(username);
 await throttle(env,ipKey,bucket,40);
 await throttle(env,userKey,bucket,6);
 await sql(env,'DELETE FROM login_throttle WHERE bucket<?',bucket-1).run();
 const ac=await first(env,"SELECT a.*,lc.username,lc.password_mac FROM accounts a JOIN local_credentials lc ON lc.account_id=a.id WHERE lc.username=?",username);
 const mac=await passwordHash(env,username,password,ac?.password_mac??'legacy');
 const codeOK=!env.CLOUD||sameMac((await first(env,'SELECT digest FROM access_codes WHERE account_id=?',ac?.id||''))?.digest,await sha(String(d.code||'').trim()));
 if(!codeOK||!ac||!credentialAllowed(env,ac)||!sameMac(ac.password_mac,mac)||!ac.active){
  await auditStmt(env,ac||{id:'anonymous',name:'Chưa xác thực'},'Đăng nhập thất bại',{method:'local'}).run();
  fail(401,'Tên đăng nhập hoặc mật khẩu không đúng.');
 }
 const token=random(),hash=await sha(token),now=Math.floor(Date.now()/1000),age=d.keepSession===true?PERSONAL_AGE:SESSION_AGE;
 const result=await sql(env,'INSERT INTO local_sessions(token_hash,account_id,expires_at,created_at) SELECT ?,a.id,?,? FROM accounts a JOIN local_credentials lc ON lc.account_id=a.id WHERE a.id=? AND a.active=1 AND lc.password_mac=?',hash,now+age,iso(),ac.id,mac).run();
 assert(result.meta?.changes===1,401,'Tên đăng nhập hoặc mật khẩu không đúng.');
 // Release only this successful attempt. Keep earlier failures and any concurrent attempts.
 await env.DB.batch([
  sql(env,'UPDATE login_throttle SET attempts=attempts-1 WHERE key IN (?,?) AND bucket=? AND attempts>0',ipKey,userKey,bucket),
  sql(env,'DELETE FROM local_sessions WHERE expires_at<=?',now)
 ]);
 const previous=cookieToken(req),saved=env.IFS_AUTH==='local'?savedTokens(req):[];
 const old=saved.find(x=>x.id===ac.id);
 if(old)await sql(env,'DELETE FROM local_sessions WHERE token_hash=? AND account_id=?',await sha(old.token),ac.id).run();
 if(previous&&!saved.some(x=>x.token===previous))await sql(env,'DELETE FROM local_sessions WHERE token_hash=?',await sha(previous)).run();
 await auditStmt(env,ac,'Đăng nhập thành công',{method:'local'}).run();
 const r=json({ok:true});r.headers.set('Set-Cookie',sessionCookie(token,age));
 if(env.IFS_AUTH==='local'){
  if(age===PERSONAL_AGE){
   if(!old&&saved.length>=12){
    const first=saved[0];r.headers.append('Set-Cookie',savedCookie(first.id,'',0));
    await sql(env,'DELETE FROM local_sessions WHERE token_hash=? AND account_id=?',await sha(first.token),first.id).run();
   }
   r.headers.append('Set-Cookie',savedCookie(ac.id,token,age));
  }else if(old)r.headers.append('Set-Cookie',savedCookie(ac.id,'',0));
 }
 return r;
}
function credentialAllowed(env,a){
 if(a.role!=='owner')return a.auth_kind==='local'&&a.username!==ownerEmail(env);
 return a.auth_kind==='site'&&!!a.principal&&a.email===ownerEmail(env)&&a.username===a.email;
}
async function localActor(req,env){
 const token=cookieToken(req);if(!token||!/^[-_a-zA-Z0-9]{43}$/.test(token))return null;
 const a=await first(env,"SELECT a.*,lc.username FROM local_sessions ls JOIN accounts a ON a.id=ls.account_id JOIN local_credentials lc ON lc.account_id=a.id WHERE ls.token_hash=? AND ls.expires_at>? AND a.active=1",await sha(token),Math.floor(Date.now()/1000));
 return a&&credentialAllowed(env,a)?{...a,sessionKind:'local'}:null;
}
async function logout(req,env){
 const a=await localActor(req,env),token=cookieToken(req);if(token)await sql(env,'DELETE FROM local_sessions WHERE token_hash=?',await sha(token)).run();
 if(a)await auditStmt(env,a,'Đăng xuất',{method:'local'}).run();
 const r=json({ok:true});r.headers.set('Set-Cookie',sessionCookie('',0));if(a&&env.IFS_AUTH==='local')r.headers.append('Set-Cookie',savedCookie(a.id,'',0));return r;
}
async function encryptionKey(env){assert(typeof env.DRIVE_TOKEN_KEY==='string',503,'Khóa bảo mật Drive chưa được thiết lập.');let raw;try{raw=unb64(env.DRIVE_TOKEN_KEY)}catch{fail(503,'Khóa bảo mật Drive không hợp lệ.');}assert(raw.length===32,503,'Khóa bảo mật Drive không hợp lệ.');return crypto.subtle.importKey('raw',raw,'AES-GCM',false,['encrypt','decrypt']);}
async function encrypt(env,text){const iv=crypto.getRandomValues(new Uint8Array(12));return b64(iv)+'.'+b64(new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv},await encryptionKey(env),enc.encode(text))));}
async function decrypt(env,data){const [iv,ct]=String(data).split('.');try{return dec.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:unb64(iv)},await encryptionKey(env),unb64(ct)));}catch{fail(503,'Không đọc được cấu hình bảo mật Drive; liên hệ quản trị viên.');}}
async function config(env){return first(env,'SELECT * FROM drive_config WHERE id=1');}
function ownerOnly(a){assert(a.role==='owner',403,'Không có quyền thực hiện thao tác này.');}
async function saveDriveConfig(env,a,d){
 ownerOnly(a);const c=await config(env);assert(!c?.refresh_enc,409,'Drive đã kết nối. Không thay OAuth client vì các minh chứng cũ có thể mất quyền truy cập.');
 const ci=clean(d.clientId,300),cs=clean(d.clientSecret,500);assert(/^[a-zA-Z0-9_.-]+\.apps\.googleusercontent\.com$/.test(ci)&&cs.length>=10,400,'OAuth Client ID hoặc Client Secret không hợp lệ.');
 const secret=await encrypt(env,cs),meta=await getMeta(env);
 await commit(env,meta.rev,[sql(env,'INSERT INTO drive_config(id,client_id,client_secret_enc) VALUES(1,?,?) ON CONFLICT(id) DO UPDATE SET client_id=excluded.client_id,client_secret_enc=excluded.client_secret_enc',ci,secret),auditStmt(env,a,'Cấu hình OAuth Drive','OAuth client đã được mã hóa')]);
}
async function oauthStart(env,a){
 ownerOnly(a);assert(validEmail(expectedDrive(env)),503,'Chưa cấu hình email Drive');const c=await config(env);assert(c,409,'Cần cấu hình OAuth Client ID và Client Secret trước.');
 const state=random(),verifier=random(),stateHash=await sha(state),challenge=await sha(verifier);
 await env.DB.batch([sql(env,'DELETE FROM oauth_states WHERE expires_at<?',Date.now()),sql(env,'INSERT INTO oauth_states(state_hash,principal,verifier_enc,expires_at) VALUES(?,?,?,?)',stateHash,a.principal,await encrypt(env,verifier),Date.now()+600000)]);
 const u=new URL('https://accounts.google.com/o/oauth2/v2/auth');for(const [k,v]of Object.entries({client_id:c.client_id,redirect_uri:siteOrigin(env)+'/api/drive/callback',response_type:'code',scope:'openid email https://www.googleapis.com/auth/drive.file',access_type:'offline',prompt:'consent',login_hint:expectedDrive(env),state,code_challenge:challenge,code_challenge_method:'S256'}))u.searchParams.set(k,v);
 return {url:u.href};
}
async function tokenRequest(body){
 let r;try{r=await fetch('https://oauth2.googleapis.com/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams(body)});}catch{fail(502,'Không kết nối được máy chủ xác thực Google.');}
 let d={};try{d=await r.json();}catch{}
 assert(r.ok&&typeof d.access_token==='string',502,'Google từ chối token hoặc quyền đã hết hạn. Quản trị viên cần cấp quyền lại.');return d;
}
async function accessToken(env,c){
 assert(validEmail(expectedDrive(env))&&c?.google_email===expectedDrive(env)&&c.refresh_enc,503,'Drive chưa được kết nối. Chưa thể nộp tệp minh chứng.');
 const t=await tokenRequest({client_id:c.client_id,client_secret:await decrypt(env,c.client_secret_enc),refresh_token:await decrypt(env,c.refresh_enc),grant_type:'refresh_token'});return t.access_token;
}
async function driveFetch(token,path,init={},allow404=false){
 const r=await fetch('https://www.googleapis.com/drive/v3'+path,{...init,headers:{Authorization:'Bearer '+token,...init.headers}});
 if(allow404&&r.status===404)return null;
 if(!r.ok)fail(r.status===429?429:502,'Google Drive từ chối thao tác ('+r.status+'). Có thể do quyền, dung lượng hoặc kết nối.');
 return r;
}
async function generateDriveId(token){const d=await (await driveFetch(token,'/files/generateIds?count=1&space=drive')).json();assert(Array.isArray(d.ids)&&d.ids.length===1,502,'Không tạo được mã tệp Drive.');return d.ids[0];}
const driveID=id=>encodeURIComponent(id);
async function driveInfo(token,id){return (await driveFetch(token,'/files/'+driveID(id)+'?fields=id,name,mimeType,parents,trashed,size,md5Checksum,appProperties',{},true))?.json()||null;}
async function ensureFolder(env,token,pathKey,name,parent=null){
 let row=await first(env,'SELECT drive_id FROM drive_folders WHERE path_key=?',pathKey);
 if(!row){const id=await generateDriveId(token);await sql(env,'INSERT OR IGNORE INTO drive_folders(path_key,drive_id) VALUES(?,?)',pathKey,id).run();row=await first(env,'SELECT drive_id FROM drive_folders WHERE path_key=?',pathKey);}
 const id=row.drive_id;let f=await driveInfo(token,id);
 if(!f){const metadata={id,name,mimeType:'application/vnd.google-apps.folder',appProperties:{ifsPath:pathKey}};if(parent)metadata.parents=[parent];
  const r=await fetch('https://www.googleapis.com/drive/v3/files?fields=id,name,mimeType,parents,trashed,appProperties',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(metadata)});
  if(r.ok)f=await r.json();else if(r.status===409)f=await driveInfo(token,id);else fail(502,'Không tạo được thư mục minh chứng trên Drive ('+r.status+').');
 }
 assert(f&&f.id===id&&!f.trashed&&f.mimeType==='application/vnd.google-apps.folder'&&f.appProperties?.ifsPath===pathKey&&(!parent||f.parents?.includes(parent)),409,'Thư mục minh chứng đã bị di chuyển hoặc thay đổi. Quản trị viên cần kiểm tra Drive.');
 return id;
}
async function oauthCallback(req,env,who){
 const a=await getActor(env,who);ownerOnly(a);const p=new URL(req.url).searchParams;
 assert(!p.get('error'),400,'Google chưa cấp quyền Drive. Vui lòng quay lại hệ thống.');
 const s=p.get('state'),code=p.get('code');assert(s&&code&&s.length<150&&code.length<3000,400,'Thiếu mã xác thực Google.');
 const stateHash=await sha(s),row=await first(env,'SELECT * FROM oauth_states WHERE state_hash=?',stateHash);
 assert(row&&row.principal===a.principal&&row.expires_at>Date.now(),400,'Phiên cấp quyền hết hạn hoặc không đúng quản trị viên.');
 const consumed=await sql(env,'DELETE FROM oauth_states WHERE state_hash=? AND principal=? AND expires_at>?',stateHash,a.principal,Date.now()).run();assert(consumed.meta.changes===1,409,'Phiên cấp quyền đã được sử dụng.');
 const c=await config(env);assert(c,409,'Chưa có cấu hình OAuth');
 const t=await tokenRequest({code,client_id:c.client_id,client_secret:await decrypt(env,c.client_secret_enc),redirect_uri:siteOrigin(env)+'/api/drive/callback',code_verifier:await decrypt(env,row.verifier_enc),grant_type:'authorization_code'});
 const ur=await fetch('https://openidconnect.googleapis.com/v1/userinfo',{headers:{Authorization:'Bearer '+t.access_token}});assert(ur.ok,502,'Không xác minh được tài khoản Google');const user=await ur.json();
 assert(user.email_verified===true&&email(user.email)===expectedDrive(env),403,'Tài khoản Google không đúng. Phải cấp quyền bằng '+expectedDrive(env)+'. Không lưu token.');
 assert((t.scope||'').split(' ').includes('https://www.googleapis.com/auth/drive.file'),403,'Google chưa cấp quyền tạo tệp Drive.');
 assert(t.refresh_token||c.refresh_enc,400,'Google chưa cấp refresh token. Vui lòng cấp lại quyền offline.');
 const root=await ensureFolder(env,t.access_token,'root','IFS - KPI');
 const meta=await getMeta(env);await commit(env,meta.rev,[sql(env,'UPDATE drive_config SET refresh_enc=?,google_email=?,root_id=?,connected_at=? WHERE id=1',t.refresh_token?await encrypt(env,t.refresh_token):c.refresh_enc,expectedDrive(env),root,iso()),auditStmt(env,a,'Kết nối Drive','Đã xác minh email và tạo thư mục gốc IFS - KPI')]);
 return new Response(null,{status:303,headers:{...safeHeaders,Location:'/?drive=connected'}});
}
async function driveHealth(env,a){
 ownerOnly(a);const c=await config(env),token=await accessToken(env,c);
 const about=await (await driveFetch(token,'/about?fields=user(emailAddress),storageQuota')).json();
 assert(email(about.user?.emailAddress)===expectedDrive(env),409,'Tài khoản lưu trữ Google không đúng');
 const root=await driveInfo(token,c.root_id);assert(root&&!root.trashed&&root.mimeType==='application/vnd.google-apps.folder',409,'Không tìm thấy thư mục gốc IFS - KPI.');
 return{email:expectedDrive(env),rootId:c.root_id,storageQuota:about.storageQuota||{},checkedAt:iso()};
}
const safeFileName=n=>clean(n,180).replace(/[\x00-\x1f\x7f/\\]/g,'_')||'minh-chung';
async function nativeBytes(env,e){
 const parts=await rows(env,'SELECT body FROM file_parts WHERE id=? ORDER BY part',e.id);
 const out=new Uint8Array(e.size);let pos=0;
 for(const part of parts){const chunk=new Uint8Array(part.body);out.set(chunk,pos);pos+=chunk.length;}
 assert(pos===e.size&&await sha(out)===e.sha256,409,'Không thể xác minh tệp.');
 return out;
}
async function upload(req,env,a){
 const len=Number(req.headers.get('Content-Length')||0);assert(len<=MAX_FILE+250000,413,'Tệp vượt quá giới hạn 20 MB.');
 const form=await req.formData(),id=form.get('id'),reportId=form.get('reportId'),kpiId=form.get('kpiId'),file=form.get('file');
 assert(validUUID(id)&&validUUID(reportId)&&validId(kpiId)&&file instanceof File&&file.size>0&&file.size<=MAX_FILE,400,'Tệp hoặc mã lần nộp không hợp lệ (tối đa 20 MB).');
 const k=await writableKpi(env,kpiId,a,'reporter'),c=await config(env),token=env.CLOUD?null:await accessToken(env,c);
 assert(!await first(env,'SELECT id FROM reports WHERE id=?',reportId),409,'Lần nộp đã hoàn thành; không được thêm tệp trực tiếp.');
 const name=safeFileName(file.name),mime=/^[a-zA-Z0-9.+-]+\/[a-zA-Z0-9.+-]+$/.test(file.type)?file.type:'application/octet-stream';
 const hash=await sha(await file.arrayBuffer());let e=await first(env,'SELECT * FROM evidence WHERE id=?',id);
 if(!e){
  const n=await first(env,'SELECT count(*) AS n FROM evidence WHERE report_id=? AND actor_id=? AND kpi_id=?',reportId,a.id,k.id);assert(n.n<MAX_FILES,413,'Tối đa 10 tệp mỗi lần nộp.');
  if(env.CLOUD){
   const data=await file.arrayBuffer(),st=[sql(env,"INSERT INTO evidence(id,report_id,kpi_id,actor_id,name,size,mime,sha256,drive_id,state,created_at) VALUES(?,?,?,?,?,?,?,?,?,'uploaded',?)",id,reportId,k.id,a.id,name,file.size,mime,hash,'db_'+id,iso())];
   const chunk=768*1024;
   for(let i=0;i<data.byteLength;i+=chunk)st.push(sql(env,'INSERT INTO file_parts VALUES(?,?,?)',id,i/chunk,data.slice(i,i+chunk)));
   st.push(auditStmt(env,a,'Tải lên minh chứng',{kpi:k.code,reportId,id,size:file.size}));
   await env.DB.batch(st);
   return {id,name,size:file.size,type:mime};
  }
  const driveId=await generateDriveId(token);
  await sql(env,"INSERT OR IGNORE INTO evidence(id,report_id,kpi_id,actor_id,name,size,mime,sha256,drive_id,state,created_at) VALUES(?,?,?,?,?,?,?,?,?,'pending',?)",id,reportId,k.id,a.id,name,file.size,mime,hash,driveId,iso()).run();
  e=await first(env,'SELECT * FROM evidence WHERE id=?',id);
 }
 assert(e.actor_id===a.id&&e.kpi_id===k.id&&e.report_id===reportId&&e.sha256===hash&&e.size===file.size&&e.name===name,409,'Mã upload đã được dùng cho tệp khác.');
 if(e.state==='uploaded'||e.state==='committed')return{id:e.id,name:e.name,size:e.size,type:e.mime};
 const root=await ensureFolder(env,token,'root','IFS - KPI');assert(root===c.root_id,409,'Thư mục gốc không khớp.');
 const fy=await ensureFolder(env,token,'year-'+k.year,String(k.year),root);
 const u=await first(env,'SELECT data FROM units WHERE id=?',k.unit_id);
 const fu=await ensureFolder(env,token,k.year+'-'+k.unit_id,k.unit_id+' - '+dbparse(u.data).short,fy);
 const fk=await ensureFolder(env,token,'kpi-'+k.id,k.code,fu);
 const fr=await ensureFolder(env,token,'report-'+reportId,reportId, fk);
 let actual=await driveInfo(token,e.drive_id);
 if(!actual){
  const meta={id:e.drive_id,name:e.name,parents:[fr],appProperties:{ifsEvidence:e.id,sha256:hash}};
  const start=await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,name,size,mimeType,parents,trashed,appProperties',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json; charset=UTF-8','X-Upload-Content-Type':mime,'X-Upload-Content-Length':String(file.size)},body:JSON.stringify(meta)});
  if(start.status===409)actual=await driveInfo(token,e.drive_id);
  else{
   assert(start.ok,502,'Không khởi tạo được tải tệp Drive ('+start.status+').');
   const location=start.headers.get('Location');assert(location&&new URL(location).origin==='https://www.googleapis.com',502,'Google không trả về phiên tải tệp hợp lệ.');
   const r=await fetch(location,{method:'PUT',headers:{'Content-Type':mime,'Content-Length':String(file.size)},body:file});
   if(r.ok)actual=await r.json();else if(r.status===409)actual=await driveInfo(token,e.drive_id);else fail(502,'Tải tệp chưa hoàn tất ('+r.status+'). Bấm nộp lại để kiểm tra và tiếp tục.');
  }
 }
 assert(actual&&actual.id===e.drive_id&&Number(actual.size)===file.size&&!actual.trashed&&actual.appProperties?.ifsEvidence===id&&actual.appProperties?.sha256===hash&&actual.parents?.includes(fr),409,'Không xác minh được minh chứng trên Drive.');
 // No report is published until all uploads have been verified. Pending uploads are retained for recovery.
 await sql(env,"UPDATE evidence SET state='uploaded' WHERE id=? AND state='pending'",id).run();
 return{id:e.id,name:e.name,size:e.size,type:e.mime};
}
async function downloadEvidence(env,a,id){
 assert(validUUID(id),400,'Mã tệp không hợp lệ.');
 const e=await first(env,"SELECT e.*,k.unit_id,k.active AS kpi_active FROM evidence e JOIN kpis k ON k.id=e.kpi_id JOIN reports r ON r.id=e.report_id WHERE e.id=? AND e.state='committed'",id);
 assert(e&&(canManageCatalog(a)||e.kpi_active)&&(a.role!=='unit'||a.unit_id===e.unit_id),404,'Không tìm thấy tệp hoặc không có quyền.');
 const bytes=env.CLOUD?await nativeBytes(env,e):await verifiedEvidence(env,await accessToken(env,await config(env)),e);
 await auditStmt(env,a,'Tải minh chứng',{evidenceId:e.id,kpiId:e.kpi_id,verified:true}).run();
 return new Response(bytes,{headers:{...safeHeaders,'Content-Type':'application/octet-stream','Content-Disposition':"attachment; filename*=UTF-8''"+encodeURIComponent(e.name).replace(/['()*]/g,c=>'%'+c.charCodeAt(0).toString(16)),'Content-Length':String(e.size)}});
}
async function evidenceMeta(token,e){
 const info=await driveInfo(token,e.drive_id);
 assert(info&&!info.trashed&&Number(info.size)===e.size&&e.size<=MAX_FILE&&info.appProperties?.ifsEvidence===e.id&&info.appProperties?.sha256===e.sha256,409,'Minh chứng trên Drive đã mất hoặc thay đổi; liên hệ quản trị viên.');
 return info;
}
async function verifiedEvidence(env,token,e){
 await evidenceMeta(token,e);
 const r=await driveFetch(token,'/files/'+driveID(e.drive_id)+'?alt=media');
 const bytes=await r.arrayBuffer();
 assert(bytes.byteLength===e.size&&await sha(bytes)===e.sha256,409,'Nội dung minh chứng không khớp SHA-256; không tải tệp thay đổi.');
 return bytes;
}
async function evidenceManifest(env,a,after){
 backupOwner(a);assert(after===null||validUUID(after),400,'Trang minh chứng không hợp lệ.');
 const result=await rows(env,"SELECT e.id,e.name,e.size,e.sha256,e.created_at,e.report_id,k.year,k.code,k.unit_id FROM evidence e JOIN kpis k ON k.id=e.kpi_id WHERE e.state='committed' AND e.id>? ORDER BY e.id LIMIT 51",after||'');
 const page=result.slice(0,50).map(e=>({id:e.id,name:e.name,filename:e.id+'.bin',size:e.size,sha256:e.sha256,year:e.year,code:e.code,unitId:e.unit_id,reportId:e.report_id,createdAt:e.created_at}));
 const summary=await first(env,"SELECT count(*) AS total,coalesce(sum(size),0) AS bytes FROM evidence WHERE state='committed'");
 const pending=await first(env,"SELECT count(*) AS n FROM evidence WHERE state<>'committed'");
 return {format:'IFS-KPI-EVIDENCE-MANIFEST-1',generatedAt:iso(),after,next:result.length>50?page.at(-1).id:null,files:page,total:summary.total,bytes:summary.bytes,pending:pending.n};
}
// Encrypted logical backup: no session tokens, temporary OAuth states or throttle counters.
// All identifiers are static; snapshots never supply SQL identifiers or statements.
const BACKUP_TABLES={
 units:['id','data'],years:['year','locked'],
 accounts:['id','email','principal','role','unit_id','name','active','created_at','auth_kind'],
 kpis:['id','unit_id','year','code','no','title','metrics','active','source_row'],
 local_credentials:['account_id','username','password_mac','created_at','changed_at'],
 reports:['id','kpi_id','actor_id','actor_label','metrics','vals','notes','report_date','created_at'],
 evidence:['id','report_id','kpi_id','actor_id','name','size','mime','sha256','drive_id','state','created_at'],
 reviews:['id','kpi_id','actor_id','actor_label','type','message','status','created_at','resolved_at','resolved_by'],
 audit:['id','actor_id','actor_label','action','detail','created_at'],
 drive_config:['id','client_id','client_secret_enc','refresh_enc','google_email','root_id','connected_at'],
 drive_folders:['path_key','drive_id']
};
const BACKUP_FORMAT='IFS-KPI-ENCRYPTED-1', BACKUP_MAX=4*1024*1024, BACKUP_FILE_MAX=6*1024*1024;
const BACKUP_CONFIRM='KHOI PHUC CO SO DU LIEU TRONG';
function backupOwner(a){assert(a?.role==='owner'&&a.auth_kind==='site',403,'Không có quyền thực hiện thao tác này.');}
// A single JSON parameter per chunk avoids the 90-parameter restore bottleneck.
function* restoreChunks(t){
 for(const [table,cols] of Object.entries(BACKUP_TABLES)){
  let batch=[],bytes=2;
  for(const row of t[table]){
   const line=JSON.stringify(cols.map(c=>row[c])),size=enc.encode(line).length+1;
   assert(size<=1024*1024,413,'Một bản ghi quá lớn để khôi phục.');
   if(batch.length&&bytes+size>512*1024){yield {table,cols,data:'['+batch.join(',')+']'};batch=[];bytes=2;}
   batch.push(line);bytes+=size;
  }
  if(batch.length)yield {table,cols,data:'['+batch.join(',')+']'};
 }
}
function snapSummary(s){
 const t=s.tables,restoreStatements=1+Array.from(restoreChunks(t),()=>1).length;return {restoreStatements,restoreReady:restoreStatements<=45,createdAt:s.createdAt,revision:s.revision,kpis:t.kpis.length,official2027:t.kpis.filter(k=>k.year===2027&&k.source_row!==null).length,active2027:t.kpis.filter(k=>k.year===2027&&k.active===1).length,accounts:t.accounts.length,reports:t.reports.length,evidence:t.evidence.filter(e=>e.state==='committed').length,reviews:t.reviews.length,audit:t.audit.length,years:t.years.length};
}
// Compare the original catalog with the baseline reconstructed from the
// append-only change log. Keep the current rows intact for restoration.
function sourceBaseline(t){
 const byId=new Map(t.kpis.filter(k=>k.year===2027&&k.source_row!==null).map(k=>[k.id,{...k}]));
 for(let i=t.audit.length-1;i>=0;i--){
  const a=t.audit[i];
  if(!['Sửa KPI','Lưu trữ KPI','Khôi phục KPI'].includes(a.action))continue;
  const d=dbparse(a.detail);
  if(!d.sourceChange)continue;
  const k=byId.get(d.id);
  assert(k&&t.accounts.some(x=>x.id===a.actor_id&&canManageCatalog(x)),409,'Sai lịch sử sửa KPI nguồn.');
  if(a.action==='Sửa KPI'){
   assert(k.title===d.after.title&&k.metrics===JSON.stringify(d.after.metrics),409,'KPI không khớp lịch sử sửa.');
   metricsCheck(d.after.metrics);
   k.title=d.before.title;k.metrics=JSON.stringify(d.before.metrics);
  }else{
   assert(k.active===d.after.active&&d.before.active===1-k.active,409,'Sai lịch sử lưu trữ.');
   k.active=d.before.active;
  }
 }
 return byId;
}
async function checkSnapshot(s,catalog,env,who){
 assert(s?.format===1&&typeof s.createdAt==='string'&&Number.isSafeInteger(s.revision)&&s.revision>0&&s.tables&&Object.keys(s.tables).length===Object.keys(BACKUP_TABLES).length,400,'Bản sao không đúng định dạng.');
 for(const [table,columns] of Object.entries(BACKUP_TABLES)){
  const list=s.tables[table];assert(Array.isArray(list),400,'Thiếu bảng dữ liệu trong bản sao.');
  const unique=new Set();for(const r of list){
   assert(r&&Object.keys(r).length===columns.length&&columns.every(c=>Object.hasOwn(r,c)&&(r[c]===null||typeof r[c]==='string'||typeof r[c]==='number'&&Number.isFinite(r[c]))),400,'Bản sao có hàng dữ liệu không hợp lệ.');
   assert(!unique.has(r[columns[0]])&&r[columns[0]]!==null,400,'Bản sao có mã trùng.');unique.add(r[columns[0]]);
  }
 }
 const t=s.tables,owner=t.accounts.filter(a=>a.role==='owner');
 assert(t.accounts.filter(a=>a.role==='institute'&&a.principal!=='archived:'+a.id).length<=1,409,'Bản sao có nhiều tài khoản Viện.');
 assert(t.accounts.every(a=>a.role==='unit'?a.unit_id!==null:a.unit_id===null),409,'Phạm vi tài khoản không hợp lệ.');
 assert(owner.length===1&&owner[0].email===ownerEmail(env)&&owner[0].principal===who.principal&&owner[0].active===1&&owner[0].auth_kind==='site',403,'Bản sao không thuộc quản trị viên của hệ thống này.');
 const ids=(table,key='id')=>new Set(t[table].map(r=>r[key]));
 const units=ids('units'),years=ids('years','year'),accounts=ids('accounts'),kpis=ids('kpis'),reports=ids('reports');
 const km=new Map(t.kpis.map(r=>[r.id,r])),rm=new Map(t.reports.map(r=>[r.id,r])),am=new Map(t.accounts.map(r=>[r.id,r]));
 const original=sourceBaseline(t);
 if(catalog.digest){
  const canonical=[...original.values()]
   .map(k=>[k.id,k.year,k.unit_id,k.code,k.no,k.source_row,k.active,k.title,dbparse(k.metrics)])
   .sort((a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:0);
  assert(canonical.length===catalog.count&&await sha(JSON.stringify(canonical))===catalog.digest,409,'Danh mục gốc không khớp.');
 }else assert(t.kpis.filter(k=>k.year===2027&&k.source_row!==null).length===catalog.kpis.length&&catalog.kpis.every(c=>{const k=original.get(c.id);return k&&k.year===c.year&&k.unit_id===c.unitId&&k.code===c.code&&k.no===c.no&&k.source_row===c.sourceRow&&k.active===1&&k.title===c.title&&JSON.stringify(dbparse(k.metrics))===JSON.stringify(c.metrics);}),409,'Bản sao không khớp toàn bộ KPI nguồn chính thức. Không khôi phục.');
 assert(t.kpis.every(k=>units.has(k.unit_id)&&years.has(k.year))&&t.accounts.every(a=>a.unit_id===null||units.has(a.unit_id))&&t.local_credentials.every(c=>typeof c.username==='string'&&(am.get(c.account_id)?.auth_kind==='local'||(c.account_id===owner[0].id&&c.username===owner[0].email)))&&t.reports.every(r=>kpis.has(r.kpi_id)&&accounts.has(r.actor_id))&&t.reviews.every(r=>kpis.has(r.kpi_id)&&accounts.has(r.actor_id)&&(r.resolved_by===null||accounts.has(r.resolved_by)))&&t.evidence.every(e=>kpis.has(e.kpi_id)&&accounts.has(e.actor_id)&&(e.state!=='committed'||(reports.has(e.report_id)&&rm.get(e.report_id)?.kpi_id===e.kpi_id&&rm.get(e.report_id)?.actor_id===e.actor_id))),400,'Bản sao có liên kết dữ liệu không hợp lệ.');
 return snapSummary(s);
}
async function captureSnapshot(env,catalog,a){
 const entries=Object.entries(BACKUP_TABLES);
 const q=await env.DB.batch([sql(env,'SELECT rev,initialized FROM app_meta WHERE id=1'),...entries.map(([t,cols])=>sql(env,'SELECT '+cols.join(',')+' FROM '+t+' ORDER BY rowid'))]);
 assert(q[0].results[0]?.initialized===1,409,'Hệ thống chưa được khởi tạo.');
 const snapshot={format:1,createdAt:iso(),revision:q[0].results[0].rev,tables:Object.fromEntries(entries.map(([t],i)=>[t,q[i+1].results]))};
 await checkSnapshot(snapshot,catalog,env,a);return snapshot;
}
async function encodeBackup(env,snapshot){
 const payload=JSON.stringify(snapshot);assert(enc.encode(payload).byteLength<=BACKUP_MAX,413,'Bản sao dữ liệu vượt 4 MB; cần phương án sao lưu phân lô.');
 return JSON.stringify({format:BACKUP_FORMAT,encrypted:await encrypt(env,payload)});
}
async function decodeBackup(env,catalog,a,text){
 assert(typeof text==='string'&&text.length<=BACKUP_FILE_MAX,413,'Bản sao vượt giới hạn.');
 let wrapper,snapshot;try{wrapper=JSON.parse(text);}catch{fail(400,'Tệp sao lưu không hợp lệ.');}
 assert(wrapper?.format===BACKUP_FORMAT&&typeof wrapper.encrypted==='string',400,'Tệp sao lưu không đúng định dạng.');
 try{snapshot=JSON.parse(await decrypt(env,wrapper.encrypted));}catch{fail(400,'Không giải mã được bản sao: sai khóa hoặc tệp bị thay đổi.');}
 const summary=await checkSnapshot(snapshot,catalog,env,a);return {snapshot,summary};
}
async function backupContext(env,a){
 backupOwner(a);const c=await config(env),token=await accessToken(env,c);
 const root=await ensureFolder(env,token,'root','IFS - KPI');assert(root===c.root_id,409,'Thư mục gốc không khớp.');
 const folder=await ensureFolder(env,token,'backup-private','Sao lưu dữ liệu (mã hóa)',root);
 return {token,folder};
}
async function readBackupFile(env,ctx,id){
 assert(validId(id),400,'Mã bản sao không hợp lệ.');
 const info=await driveInfo(ctx.token,id);
 assert(info&&!info.trashed&&info.parents?.includes(ctx.folder)&&info.appProperties?.ifsBackup===BACKUP_FORMAT&&Number(info.size)>0&&Number(info.size)<=BACKUP_FILE_MAX,404,'Không tìm thấy bản sao hoặc tệp không hợp lệ.');
 const response=await driveFetch(ctx.token,'/files/'+driveID(id)+'?alt=media');
 const blob=await response.blob();assert(blob.size===Number(info.size)&&blob.size<=BACKUP_FILE_MAX,409,'Kích thước bản sao không khớp.');
 const text=await blob.text();assert(await sha(text)===info.appProperties.sha256,409,'Mã kiểm tra bản sao không khớp.');
 return {text,info};
}
async function createBackup(env,catalog,a){
 const ctx=await backupContext(env,a),snapshot=await captureSnapshot(env,catalog,a),text=await encodeBackup(env,snapshot);
 const id=await generateDriveId(ctx.token),name='IFS-KPI-'+snapshot.createdAt.replace(/[:.]/g,'-')+'-r'+snapshot.revision+'.ifsbak',hash=await sha(text),blob=new Blob([text],{type:'application/octet-stream'});
 const metadata={id,name,parents:[ctx.folder],appProperties:{ifsBackup:BACKUP_FORMAT,sha256:hash}};
 const start=await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,name,size,mimeType,parents,trashed,appProperties',{method:'POST',headers:{Authorization:'Bearer '+ctx.token,'Content-Type':'application/json; charset=UTF-8','X-Upload-Content-Type':'application/octet-stream','X-Upload-Content-Length':String(blob.size)},body:JSON.stringify(metadata)});
 assert(start.ok,502,'Không tạo được phiên tải bản sao Drive.');const location=start.headers.get('Location');
 assert(location&&new URL(location).origin==='https://www.googleapis.com',502,'Google không trả về phiên tải tệp hợp lệ.');
 const sent=await fetch(location,{method:'PUT',headers:{'Content-Type':'application/octet-stream','Content-Length':String(blob.size)},body:blob});
 assert(sent.ok,502,'Chưa lưu được bản sao trên Drive.');
 // Read the stored bytes back, check SHA-256, decrypt and validate before declaring success.
 const stored=await readBackupFile(env,ctx,id),{summary}=await decodeBackup(env,catalog,a,stored.text);
 await env.DB.batch([sql(env,'UPDATE app_meta SET rev=rev+1 WHERE id=1'),auditStmt(env,a,'Tạo bản sao lưu mã hóa',{name,revision:summary.revision,verified:true})]);
 return {id,name,size:blob.size,verified:true,summary};
}
// Owner visit only. An atomic reservation prevents duplicate uploads from multiple tabs.
async function weeklyBackup(env,catalog,a){
 backupOwner(a);
 const now=Date.now(),week=new Date(now-7*86400000).toISOString(),retry=new Date(now-3600000).toISOString();
 const claim=await sql(env,"INSERT INTO audit(id,actor_id,actor_label,action,detail,created_at) SELECT ?,?,?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM audit WHERE (action=? AND created_at>=?) OR (action=? AND created_at>=?))",
  uuid(),a.id,actorLabel(a),'Kiểm tra sao lưu tuần','quản trị viên mở hệ thống',iso(),'Tạo bản sao lưu mã hóa',week,'Kiểm tra sao lưu tuần',retry).run();
 if(!claim.meta.changes)return {skipped:true};
 try{return await createBackup(env,catalog,a);}
 catch(e){await auditStmt(env,a,'Sao lưu tuần thất bại','Kiểm tra kết nối Drive và giới hạn bản sao.').run();throw e;}
}
async function listBackups(env,a){
 const ctx=await backupContext(env,a),q="'"+ctx.folder.replace(/'/g,"\\'")+"' in parents and trashed = false and appProperties has { key='ifsBackup' and value='"+BACKUP_FORMAT+"' }";
 const params=new URLSearchParams({q,fields:'files(id,name,size,createdTime),nextPageToken',pageSize:'50',orderBy:'createdTime desc'});
 const d=await (await driveFetch(ctx.token,'/files?'+params)).json();
 return {nextPage:!!d.nextPageToken,files:(d.files||[]).map(f=>({id:f.id,name:f.name,size:Number(f.size),createdAt:f.createdTime}))};
}
async function restoreEmpty(req,env,catalog,who){
 assert(who&&who.email===ownerEmail(env),403,'Không có quyền thực hiện thao tác này.');
 const meta=await getMeta(env);assert(!meta.initialized&&meta.rev===0,409,'Cơ sở dữ liệu đang hoạt động. Không cho ghi đè.');
 const length=Number(req.headers.get('Content-Length')||0);assert(length<=BACKUP_FILE_MAX+100000,413,'Tệp sao lưu quá lớn.');
 const form=await req.formData(),file=form.get('backup');
 assert(form.get('confirm')===BACKUP_CONFIRM&&file instanceof File&&file.size>0&&file.size<=BACKUP_FILE_MAX,400,'Cần tệp sao lưu và xác nhận chính xác.');
 const {snapshot,summary}=await decodeBackup(env,catalog,who,await file.text());
 const entries=Object.entries(BACKUP_TABLES), counts=await env.DB.batch(entries.map(([table])=>sql(env,'SELECT count(*) AS n FROM '+table)));
 assert(counts.every(x=>x.results[0]?.n===0),409,'Cơ sở dữ liệu không trống. Không khôi phục ghi đè.');
 const st=[sql(env,'INSERT INTO app_meta(id,rev,initialized) VALUES(1,?,1) ON CONFLICT(id) DO UPDATE SET rev=CASE WHEN app_meta.initialized=0 AND app_meta.rev=0 THEN excluded.rev ELSE NULL END,initialized=1',snapshot.revision+1)];
 st.push(...restoreStatements(env,snapshot));
 assert(st.length<=45,413,'Bản sao quá lớn để khôi phục nguyên tử trên hạ tầng hiện tại. Liên hệ quản trị kỹ thuật.');
 const owner=snapshot.tables.accounts.find(a=>a.role==='owner');
 st.push(auditStmt(env,owner,'Khôi phục từ bản sao mã hóa',{revision:snapshot.revision,createdAt:snapshot.createdAt}));
 // Any uniqueness/foreign-key error rolls back the entire transaction, including initialization.
 await env.DB.batch(st);return {restored:true,summary};
}

// Rehearse inside one D1 batch. No backup rows survive either success or rollback.
async function rehearse(env,catalog,a,{id,offset=0,digest}){
 const ctx=await backupContext(env,a),file=await readBackupFile(env,ctx,id);
 const {snapshot,summary}=await decodeBackup(env,catalog,a,file.text);
 const tables=Object.keys(BACKUP_TABLES);
 const committed=snapshot.tables.evidence.filter(e=>e.state==='committed');
 const fingerprint=await sha(file.text);
 assert(Number.isSafeInteger(offset)&&offset>=0&&(!offset||offset<committed.length),400,'Vị trí kiểm tra không hợp lệ.');
 assert(!offset||digest===fingerprint,409,'Bản sao đã thay đổi. Hãy chạy lại từ đầu.');
 if(!offset){
 const st=restoreStatements(env,snapshot,'dr_');
 assert(summary.restoreReady&&st.length+2*tables.length<=44,413,'Cần tách bản sao để diễn tập.');
 const count=st.length;
 for(const t of tables)st.push(sql(env,'SELECT '+BACKUP_TABLES[t].join(',')+' FROM dr_'+t+' ORDER BY rowid'));
 for(const t of [...tables].reverse())st.push(sql(env,'DELETE FROM dr_'+t));
 const results=await env.DB.batch(st);
 for(const [i,t] of tables.entries()){
  const rows=results[count+i].results,source=snapshot.tables[t];
  assert(rows.length===source.length&&rows.every((r,j)=>BACKUP_TABLES[t].every(c=>r[c]===source[j][c])),409,'Dữ liệu khôi phục không khớp.');
 }
 }
 // Bound extra Drive reads and Worker memory on archives with many large attachments.
 let checked=0,bytes=0;
 for(const e of committed.slice(offset)){
  if(checked>=3||bytes+e.size>25*1024*1024)break;
  await verifiedEvidence(env,ctx.token,e);
  checked++;bytes+=e.size;
 }
 assert(checked||!committed.length,413,'Tệp vượt giới hạn kiểm tra.');
 return {summary,name:file.info.name,verifiedTables:offset?0:tables.length,checked,bytes,digest:fingerprint,next:offset+checked<committed.length?offset+checked:null};
}
function restoreStatements(env,snapshot,prefix=''){
 const st=[];
 for(const {table,cols,data} of restoreChunks(snapshot.tables)){
  const values=cols.map((_,i)=>"json_extract(value,'$["+i+"]')").join(',');
  st.push(sql(env,'INSERT INTO '+prefix+table+'('+cols.join(',')+') SELECT '+values+' FROM json_each(?) ORDER BY CAST(key AS INTEGER)',data));
 }
 return st;
}
// Only internal fixed SQL reaches this adapter. Reject every unknown relation.
const labTables=['local_sessions','local_credentials','login_throttle','evidence','reviews','reports','audit','accounts','kpis','years','units','app_meta'];
function labEnv(env){
 const DB=env.DB;
 return {LOCAL_AUTH_KEY:env.LOCAL_AUTH_KEY,DB:{
  prepare(q){
   const scoped=q.replace(/\b(FROM|JOIN|INTO|UPDATE)\s+(\w+)/gi,(m,op,t)=>{
    if(t==='SET')return m;
    assert(labTables.includes(t),500,'Bảng thử nghiệm không hợp lệ');
    return op+' qa_'+t;
   });
   assert(scoped!==q,500,'Truy vấn ngoài phạm vi thử nghiệm');
   return DB.prepare(scoped);
  },batch:st=>DB.batch(st)
 }};
}
async function drill(env,d){
 const lab=labEnv(env),clear=()=>labTables.map(t=>sql(lab,'DELETE FROM '+t));
 if(d.step==='start'){
  const run=uuid(),st=[...clear(),sql(lab,'INSERT INTO app_meta VALUES(1,1,1)'),sql(lab,'INSERT INTO years VALUES(2099,0)')];
  for(let i=0;i<3;i++){
   const unit=run+i;
   st.push(sql(lab,'INSERT INTO units VALUES(?,?)',unit,'{}'),
    sql(lab,'INSERT INTO kpis VALUES(?,?,2099,?,?,?,?,1,NULL)',unit,unit,'QA'+i,i,'QA','[{"kind":"count","target":10}]'));
  }
  await lab.DB.batch(st);return {run};
 }
 assert(validUUID(d.run),400,'Mã thử không hợp lệ');
 const run=d.run;
 assert(await first(lab,'SELECT id FROM units WHERE id=?',run+'0'),409,'Đã hết lượt thử.');
 if(d.step==='finish'){
  const [r,s]=await lab.DB.batch([sql(lab,'SELECT actor_id,kpi_id FROM reports'),sql(lab,'SELECT count(*) AS n FROM local_sessions'),...clear()]);
  return {saved:r.results.length,distinct:new Set(r.results.map(x=>x.actor_id)).size,sessions:s.results[0].n};
 }
 const i=d.index;
 assert(d.step==='send'&&Number.isInteger(i)&&i>=0&&i<=11,400,'Sai lượt thử');
 const id=run+i,username='qa.'+i+'@test',password=random(),now=iso();
 await lab.DB.batch([
  sql(lab,"INSERT INTO accounts(id,email,name,role,unit_id,created_at,auth_kind) VALUES(?,?,?,?,?,?,'local')",id,username,'QA '+i,i>=3?'institute':'unit',i>=3?null:id,now),
  sql(lab,'INSERT INTO local_credentials VALUES(?,?,?,?,?)',id,username,await passwordHash(lab,username,password),now,now)
 ]);
 const url='https://qa.invalid/';
 const res=await login(new Request(url,{method:'POST',body:JSON.stringify({username,password})}),lab);
 const actor=await localActor(new Request(url,{headers:{Cookie:res.headers.get('Set-Cookie').split(';')[0]}}),lab);
 assert(actor?.id===id,409,'Sai phiên thử');
 const data={action:'report',id:uuid(),kpiId:run+(i%3),lastReportId:null,values:[i+1],date:'2099-01-01'};
 if(i===1){
  let denied=false;
  try{await mutate(lab,actor,{...data,kpiId:run+'2'});}catch(e){if(e.status!==403)throw e;denied=true;}
  assert(denied,409,'Lỗi phân quyền thử');
 }
 for(let retry=0;retry<4;retry++){
  try{await mutate(lab,actor,data);return {saved:true,retry};}
  catch(e){
   if(e.status!==409)throw e;
   if(await first(lab,'SELECT id FROM reports WHERE kpi_id=?',data.kpiId))return {conflict:true,retry};
  }
 }
 fail(409,'Hết lượt thử lại');
}

async function api(req,env,catalog){
 const u=new URL(req.url),path=u.pathname;
 assert(env.DB,503,'Cơ sở dữ liệu chưa sẵn sàng.');
 if(req.method==='POST')postGuard(req);
 if(env.IFS_AUTH==='local'&&((path==='/api/saved'&&req.method==='GET')||(['/api/switch','/api/forget'].includes(path)&&req.method==='POST')))return savedSessions(req,env,path);
 if(path==='/api/login'&&req.method==='POST')return login(req,env);
 if(path==='/api/logout'&&req.method==='POST')return logout(req,env);
 if(path==='/api/drive/callback'&&req.method==='GET')return oauthCallback(req,env,identity(req));
 const hasCookie=cookieToken(req)!==null,local=hasCookie?await localActor(req,env):null,who=hasCookie?null:identity(req,false);
 if(path==='/api/session'&&req.method==='GET'){
  const meta=await getMeta(env);
  assert(validEmail(ownerEmail(env)),503,'Chưa cấu hình email quản trị viên.');
  if(!meta.initialized)return json({initialized:false,canInitialize:!!who&&who.email===ownerEmail(env)});
  if(local)return json({initialized:true,authorized:true,authKind:'local'});
  if(!who)return json({initialized:true,authorized:false,localLogin:true});
  const a=await first(env,"SELECT * FROM accounts WHERE email=? AND active=1 AND auth_kind='site'",who.email);
  return json({initialized:true,canActivate:!!a&&!a.principal,authorized:!!a&&a.principal===who.principal&&(a.role!=='owner'||who.email===ownerEmail(env)),email:who.email,authKind:'site',localLogin:true});
 }
 if(path==='/api/backup/restore'&&req.method==='POST')return json(await restoreEmpty(req,env,catalog,who));
 if(path==='/api/init'&&req.method==='POST'){assert(who,401,'Cần đăng nhập quản trị viên.');await init(env,who,catalog);return json({ok:true});}
 if(path==='/api/activate'&&req.method==='POST'){assert(who,401,'Cần đăng nhập email đã cấp.');await activate(env,who);return json({ok:true});}
 assert(local||who,401,'Cần đăng nhập bằng tài khoản được cấp quyền.');
 const a=local||await getActor(env,who);
 const tabActor=req.headers.get('X-IFS-Actor');if(tabActor!==null)assert(tabActor===a.id,409,'Phiên đăng nhập đã đổi ở tab khác. Tải lại trang.');
 if(path==='/api/state'&&req.method==='GET')return json(await state(env,a));
 if(path==='/api/revision'&&req.method==='GET')return json({revision:(await getMeta(env)).rev,actorId:a.id,asOf:iso()});
 const mutation=path==='/api/mutate'&&req.method==='POST'?await input(req):null;
 if(mutation){
  const d=mutation;
  if(d.action==='enroll-password'){
   assert(!local&&who&&a.role==='owner'&&a.email===ownerEmail(env)&&who.principal===a.principal,403,'Không có quyền thực hiện thao tác này.');
   const password=personal(d.password),username=a.email;
   assert(validUsername(username),400,'Tên đăng nhập không hợp lệ.');
   const rev=(await getMeta(env)).rev,now=iso();
   const existing=await first(env,'SELECT account_id FROM local_credentials WHERE username=?',username);
   assert(!existing||existing.account_id===a.id,409,'Tên đăng nhập không khả dụng.');
   await commit(env,rev,[
    sql(env,'INSERT INTO local_credentials(account_id,username,password_mac,created_at,changed_at) VALUES(?,?,?,?,?) ON CONFLICT(account_id) DO UPDATE SET password_mac=excluded.password_mac,changed_at=excluded.changed_at',a.id,username,await passwordHash(env,username,password),now,now),
    sql(env,'DELETE FROM local_sessions WHERE account_id=?',a.id),
    auditStmt(env,a,existing?'Đặt lại mật khẩu đăng nhập chung':'Kích hoạt đăng nhập chung',{method:'site'})
   ]);
   return json({ok:true});
  }
  if(d.action==='change-password'){
   assert(local&&a.username,403,'Mật khẩu quản trị viên do nhà cung cấp đăng nhập quản lý.');
   const rev=(await getMeta(env)).rev;
   await throttle(env,'change:'+a.id,Math.floor(Date.now()/900000),6);
   const row=await first(env,'SELECT password_mac FROM local_credentials WHERE account_id=?',a.id);
   const valid=typeof d.current==='string'&&sameMac(row.password_mac,await passwordHash(env,a.username,d.current,row.password_mac));
   assert(valid,403,'Mật khẩu hiện tại không đúng.');
   const next=personal(d.password);assert(next!==d.current,400,'Mật khẩu mới phải khác mật khẩu cũ.');
   await commit(env,rev,[sql(env,'UPDATE local_credentials SET password_mac=?,changed_at=? WHERE account_id=?',await passwordHash(env,a.username,next),iso(),a.id),sql(env,'DELETE FROM local_sessions WHERE account_id=?',a.id),auditStmt(env,a,'Tự đổi mật khẩu',{username:a.username})]);
   return json({ok:true});
  }
 }
 let op=path,verb=req.method,params=u.searchParams;
 const shared=mutation?.action==='management';
 if(shared){
  backupOwner(a);
  const reads=['audit','backup/evidence','backup/list'];
  const writes=['backup/drill','backup/weekly','backup/offline','backup/create','backup/verify','backup/file','drive/config','drive/start','drive/health','qa'];
  assert(reads.includes(mutation.operation)||writes.includes(mutation.operation),400,'Thao tác không hợp lệ.');
  op='/api/'+mutation.operation;
  verb=reads.includes(mutation.operation)?'GET':'POST';
  params=new URLSearchParams(mutation.query||'');
 }
 if(env.CLOUD)assert(!/^\/api\/(qa|backup|drive)/.test(op),403,'Đã sử dụng kho dữ liệu riêng.');
 const payload=()=>shared?(mutation.data||{}):input(req);
 if(op==='/api/audit'&&verb==='GET'){
  assert(a.role==='owner',403,'Không có quyền thực hiện thao tác này.');
  const before=Number(params.get('before')||Number.MAX_SAFE_INTEGER);
  assert(Number.isSafeInteger(before)&&before>0,400,'Trang không hợp lệ.');
  const clauses=['t.rowid<?'];
  /** @type {(string|number)[]} */
  const args=[before];
  const actorId=params.get('actorId'),action=params.get('action')?.trim();
  if(actorId){clauses.push('t.actor_id=?');args.push(actorId);}
  if(action){clauses.push('instr(t.action,?)>0');args.push(action);}
  let start;
  for(const key of ['from','to']){
   const date=params.get(key);if(!date)continue;
   const day=Date.parse(date+'T00:00:00Z');
   assert(/^\d{4}-\d{2}-\d{2}$/.test(date)&&Number.isFinite(day)&&new Date(day).toISOString().startsWith(date),400,'Ngày không hợp lệ.');
   if(key==='from')start=day;
   assert(start===undefined||start<=day,400,'Ngày kết thúc phải từ ngày bắt đầu.');
   clauses.push(key==='from'?'t.created_at>=?':'t.created_at<?');
   args.push(new Date(day-7*3600000+(key==='to'?86400000:0)).toISOString());
  }
  const q=await sql(env,'SELECT t.rowid AS cursor,t.actor_label AS actor,t.action,t.detail,t.created_at AS createdAt,t.actor_id AS actorId,c.username FROM audit t LEFT JOIN local_credentials c ON c.account_id=t.actor_id WHERE '+clauses.join(' AND ')+' ORDER BY t.rowid DESC LIMIT 101',...args).all();
  return json({rows:q.results.slice(0,100),next:q.results.length>100?q.results[99].cursor:null});
 }
 assert(!previewOnly(a),403,'Tài khoản thử chỉ được xem KPI.');
 if(op==='/api/qa'&&verb==='POST'){backupOwner(a);return json(await drill(env,await payload()));}
 if(op==='/api/backup/drill'&&verb==='POST'){backupOwner(a);return json(await rehearse(env,catalog,a,await payload()));}
 if(op==='/api/backup/weekly'&&verb==='POST')return json(await weeklyBackup(env,catalog,a));
 if(op==='/api/backup/offline'&&verb==='POST'){
  backupOwner(a);
  const snapshot=await captureSnapshot(env,catalog,a);
  const payload=await encodeBackup(env,snapshot);
  const {summary}=await decodeBackup(env,catalog,a,payload);
  assert(summary.restoreReady,409,'Dữ liệu vượt giới hạn khôi phục một lần.');
  const files=snapshot.tables.evidence.filter(f=>f.state==='committed').map(f=>[f.id,f.sha256]);
  await auditStmt(env,a,'Xuất dữ liệu sao lưu độc lập',{revision:summary.revision,files:files.length}).run();
  return json({payload,files,revision:summary.revision,sha256:await sha(payload)});
 }
 if(op==='/api/backup/create'&&verb==='POST')return json(await createBackup(env,catalog,a));
 if(op==='/api/backup/list'&&verb==='GET')return json(await listBackups(env,a));
 if(op==='/api/backup/evidence'&&verb==='GET')return json(await evidenceManifest(env,a,params.get('after')));
 if(op==='/api/backup/verify'&&verb==='POST'){const d=await payload(),ctx=await backupContext(env,a),f=await readBackupFile(env,ctx,d.id),{summary}=await decodeBackup(env,catalog,a,f.text);return json({verified:true,name:f.info.name,summary});}
 if(op==='/api/backup/file'&&verb==='POST'){
  const d=await payload(),ctx=await backupContext(env,a),f=await readBackupFile(env,ctx,d.id);
  await decodeBackup(env,catalog,a,f.text);
  return json({name:f.info.name,text:f.text});
 }
 if(path.startsWith('/api/backup/download/')&&verb==='GET'){const ctx=await backupContext(env,a),f=await readBackupFile(env,ctx,path.slice('/api/backup/download/'.length));await decodeBackup(env,catalog,a,f.text);return new Response(f.text,{headers:{...safeHeaders,'Content-Type':'application/octet-stream','Content-Disposition':"attachment; filename*=UTF-8''"+encodeURIComponent(f.info.name)}});}

 if(op==='/api/drive/config'&&verb==='POST'){await saveDriveConfig(env,a,await payload());return json({ok:true});}
 if(op==='/api/drive/start'&&verb==='POST')return json(await oauthStart(env,a));
 if(op==='/api/drive/health'&&verb==='POST')return json(await driveHealth(env,a));
 if(mutation){
  const data=mutation;
  for(let attempt=0;;attempt++){
   try{return json(await mutate(env,a,data));}
   catch(e){
    // Reread ACLs, year, latest report and all fields before attempting the same report ID.
    if(attempt>=2||data.action!=='report'||!e.revisionRace)throw e;
   }
  }
 }
 if(path==='/api/upload'&&req.method==='POST')return json(await upload(req,env,a));
 if(path.startsWith('/api/evidence/')&&req.method==='GET')return downloadEvidence(env,a,path.slice('/api/evidence/'.length));
 fail(404,'Không tìm thấy API.');
}
export function createWorker(assets,catalog){return {async fetch(req,env){
 const u=new URL(req.url);try{
 if(u.pathname.startsWith('/api/')){
  const response=await api(req,env,catalog);
  if(u.pathname==='/api/session'&&env.IFS_AUTH==='local')response.headers.set('X-IFS-Auth','local');
  if(u.pathname==='/api/session')response.headers.set('X-IFS-Session-Days','30');
  return response;
 }
 if(req.method!=='GET'&&req.method!=='HEAD')return json({error:'Phương thức không hỗ trợ'},405);
 const key=u.pathname==='/'?'/index.html':u.pathname;const asset=Object.hasOwn(assets,key)?assets[key]:null;if(!asset)return json({error:'Không tìm thấy trang'},404);
 // HTML/CSS/client JS expose no KPI catalog, identities, tokens, or records.
 return new Response(req.method==='HEAD'?null:asset.binary?unb64(asset.content):asset.content,{headers:{...safeHeaders,'Content-Type':asset.type}});
 }catch(e){const status=e instanceof HttpError?e.status:500;const message=e instanceof HttpError?e.message:'Lỗi máy chủ. Vui lòng thử lại hoặc báo quản trị kỹ thuật.';if(status===500)console.error('IFS KPI backend failure',e?.name||'Error');if(u.pathname==='/api/drive/callback')return new Response(message+' Quay lại trang chính để tiếp tục.',{status,headers:{...safeHeaders,'Content-Type':'text/plain; charset=utf-8'}});return json({error:message},status);}
 }};}
export { identity,validEmail,metricsCheck,valuesCheck,dateCheck,postGuard,MAX_FILE,MAX_FILES };

// Used only by the offline inventory tool. This does not authorize a restore.
export async function inventoryBackup(text,env){
 assert(typeof text==='string'&&text.length<=BACKUP_FILE_MAX,413,'Invalid size');
 const wrapper=JSON.parse(text);
 assert(wrapper.format===BACKUP_FORMAT&&/^[A-Za-z0-9_-]{16}\.[A-Za-z0-9_-]+$/.test(wrapper.encrypted),400,'Invalid backup');
 const snapshot=JSON.parse(await decrypt(env,wrapper.encrypted));
 const t=snapshot.tables,owner=t.accounts.find(a=>a.role==='owner');
 assert(validEmail(ownerEmail(env))&&owner?.principal,400,'Missing owner');
 const rows=[...sourceBaseline(t).values()]
  .map(k=>[k.id,k.year,k.unit_id,k.code,k.no,k.source_row,k.active,k.title,dbparse(k.metrics)])
  .sort((a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:0);
 const digest=await sha(JSON.stringify(rows));
 const summary=await checkSnapshot(snapshot,{digest,count:77},env,owner);
 assert(new Set(rows.map(r=>r[2])).size===6,400,'Unexpected units');
 return {summary,units:t.units.length,catalogFingerprint:digest,ownerPrincipalMatches:env.OWNER_PRINCIPAL?owner.principal===env.OWNER_PRINCIPAL:null};
}
