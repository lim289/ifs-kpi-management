import * as M from './model.js';
const $=s=>document.querySelector(s);
const app=$('#app'),overlay=$('#overlay');
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=v=>typeof v==='number'?v.toLocaleString('vi-VN',{maximumFractionDigits:2}):'—';
const icons={leaf:'<path d="M20 4C9 4 4 8 4 15a5 5 0 0 0 5 5c7 0 11-5 11-16ZM4 20l10-10"/>',grid:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',list:'<path d="M8 6h13M8 12h13M8 18h13M3 6h1M3 12h1M3 18h1"/>',message:'<path d="M20 11a8 8 0 0 1-8 8H4l2-4a8 8 0 1 1 14-4Z"/>',settings:'<circle cx="12" cy="12" r="4"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2"/>',history:'<path d="M3 12a9 9 0 1 0 3-7M3 4v8h8m1-5v5l3 2"/>',flask:'<path d="M9 3h6m-5 0v7L4 19a1 1 0 0 0 1 2h14a1 1 0 0 0 1-2l-6-9V3M7 15h10"/>',globe:'<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a18 18 0 0 1 0 18M12 3a18 18 0 0 0 0 18"/>',briefcase:'<rect x="3" y="7" width="18" height="14" rx="2"/><path d="M8 7V4h8v3M3 13h18"/>',trees:'<path d="M7 3 1 13h4l-3 5h10l-3-5h4ZM7 18v3m9-18-5 9h3l-3 6h11l-4-6h3ZM16 18v3"/>',mountain:'<path d="m2 20 8-15 5 8 3-5 4 12ZM7 11l3 3 2-4"/>',check:'<path d="m5 12 4 4L19 6"/>',clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l4 3"/>',alert:'<circle cx="12" cy="12" r="9"/><path d="M12 7v6m0 4h.01"/>',file:'<path d="M6 3h8l4 4v14H6zM14 3v5h5M9 13h6m-6 4h6"/>',download:'<path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/>',search:'<circle cx="10" cy="10" r="6"/><path d="m15 15 5 5"/>',chevron:'<path d="m9 18 6-6-6-6"/>',close:'<path d="m6 6 12 12M6 18 18 6"/>',upload:'<path d="M12 16V4m-5 5 5-5 5 5M4 15v6h16v-6"/>',plus:'<path d="M12 5v14M5 12h14"/>',menu:'<path d="M4 6h16M4 12h16M4 18h16"/>',lock:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>'};
const icon=n=>'<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(icons[n]||icons.leaf)+'</svg>';
let s,actor,year=2027,page='dashboard',unitFilter='',statusFilter='',query='',selected=null,tab='overview',modal=null,metricEdits=[];
const catalog={source:'Bộ KPI chính thức năm 2027'};
async function api(path,body,method=body===undefined?'GET':'POST'){
 if(actor?.role==='owner'&&actor.authKind==='local'&&/^(audit(?:[?]|$)|backup[/]|drive[/]|qa$)/.test(path)){
  const [operation,query]=path.split('?');
  return api('mutate',{action:'management',operation,query,data:body},'POST');
 }
 const opts={method,credentials:'same-origin',cache:'no-store'};
 if(method==='POST'){if(body instanceof FormData)opts.body=body;else{opts.headers={'Content-Type':'application/json'};opts.body=JSON.stringify(body||{});}}
 if(actor&&path!=='login'&&path!=='logout'&&path!=='session'&&path!=='revision'){opts.headers={...opts.headers,'X-IFS-Actor':actor.id};}
 const r=await fetch('/api/'+path,opts);if(path==='session')localOnly=r.headers.get('X-IFS-Auth')==='local';if(path==='session')longSessions=r.headers.get('X-IFS-Session-Days')==='30';let d;try{d=await r.json();}catch{throw Error('Không kết nối được máy chủ. Kiểm tra phiên đăng nhập.');}
 if(!r.ok||d.error){const e=Error(d.error||'Yêu cầu thất bại');e.status=r.status;throw e;}return d;
}
async function loadState(){s=await api('state');actor=s.actor;remoteRevision=s.rev;lastSync=new Date().toLocaleTimeString('vi-VN');if(!s.years[year])year=Number(Object.keys(s.years).sort().at(-1));}
const mutate=(action,payload={})=>api('mutate',{action,...payload});
let syncBusy=false,interactionBusy=0,lastSync='',remoteRevision=null;
function syncDisplay(){const el=$('#sync-label');if(el)el.textContent=remoteRevision!==null&&remoteRevision!==s?.rev?'Có cập nhật mới · lưu hoặc đóng biểu mẫu trước khi làm mới':'Máy chủ · đồng bộ '+(lastSync||'đang kiểm tra');}
async function syncState(force=false){
 if(!s||!actor||syncBusy||(!force&&document.hidden))return;
 const previous=s,actorId=actor.id;
 syncBusy=true;
 try{
  const revision=await api('revision');lastSync=new Date().toLocaleTimeString('vi-VN');remoteRevision=revision.revision;
  if(revision.actorId!==actorId){clearSessionView();await start();return;}
  if(!force&&page==='audit'&&(previous.history||document.querySelector('#log-filters [data-dirty]'))){syncDisplay();return;}
  if(page==='dashboard'&&s===previous&&!selected&&!modal&&!interactionBusy&&revision.revision===previous.rev&&!force&&revision.asOf){
   const vnDay=v=>Math.floor((Date.parse(v)+7*3600000)/86400000);
   const dayChanged=vnDay(revision.asOf)!==vnDay(s.asOf);
   s.asOf=revision.asOf;
   if(dayChanged)render();
   else if(view21.meeting&&$('#stamp21'))$('#stamp21').textContent=time(asOf());
  }
  if(revision.revision!==previous.rev||force||page==='audit'){
   if(selected||modal||interactionBusy>(force?1:0)||(!force&&document.activeElement?.matches('input,textarea,select'))){syncDisplay();if(force)toast('Hãy đóng biểu mẫu trước khi làm mới để không mất nội dung.');return;}
   const updated=await api('state');
   if(s!==previous||actor?.id!==actorId||selected||modal||interactionBusy>(force?1:0)||(!force&&document.activeElement?.matches('input,textarea,select')))return;
   if(updated.actor.id!==actorId){clearSessionView();await start();return;}s=updated;actor=s.actor;if(!s.years[year])year=Number(Object.keys(s.years).sort().at(-1));remoteRevision=s.rev;render();
  }
  syncDisplay();
 }catch(e){if(e.status===401||e.status===403){clearSessionView();await start();return;}const el=$('#sync-label');if(el)el.textContent='Chưa đồng bộ · kiểm tra kết nối hoặc đăng nhập lại';if(force)toast(e.message);}
 finally{syncBusy=false;}
}
setInterval(()=>syncState(),30000);window.addEventListener('focus',()=>syncState());
document.addEventListener('visibilitychange',()=>{if(!document.hidden)syncState();});

async function persist(msg){await loadState();render();if(msg)toast(msg);}
let installEvent;
function enableInstall(){
 const el=document.getElementById('install-ifs');
 if(el)el.hidden=!installEvent;
}
window.addEventListener('beforeinstallprompt',e=>{
 e.preventDefault();installEvent=e;enableInstall();
});
window.addEventListener('appinstalled',()=>{installEvent=null;enableInstall();});
if('serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js',{updateViaCache:'none'}).catch(()=>{});
window.addEventListener('pageshow',e=>{if(e.persisted){clearSessionView();start();}});
function networkStatus(){
 const el=document.getElementById('network-status');
 if(el)el.hidden=navigator.onLine!==false;
}
window.addEventListener('offline',networkStatus);
window.addEventListener('online',()=>{networkStatus();if(actor)syncState();});
const offlineWarning='Đang mất mạng. Giữ trang này mở và thử lại khi có kết nối.';
let sendingReport=false;
function warnBeforeExit(e){if(sendingReport){e.preventDefault();e.returnValue=true;}}
window.addEventListener('beforeunload',warnBeforeExit);
const installHelp='<details class="install-note"><summary>Dùng IFS KPI như ứng dụng</summary><p>Trên iPhone, mở bằng Safari, chọn Chia sẻ rồi Thêm vào Màn hình chính. Trên Android, tìm Cài đặt ứng dụng hoặc Thêm vào màn hình chính trong menu Chrome.</p><p>Cần mạng để xem và nộp báo cáo. Trên máy dùng chung, nhớ đăng xuất khi làm xong.</p></details>';
const online=globalThis.IFS_CLOUD===true;
const loginForm='<form id="login-form" method="post" autocomplete="on" style="margin-top:20px"><div id="quick-users"></div><datalist id="login-names"></datalist><div class="form-field"><label class="label" for="login-user">Tên đăng nhập</label><input list="login-names" id="login-user" name="username" autocapitalize="none" spellcheck="false" autocomplete="username" required maxlength="100"></div><div class="form-field"><label class="label" for="login-pass">Mật khẩu</label><div class="secret-field"><input id="login-pass" type="password" name="password" autocomplete="current-password" required maxlength="128"><button type="button" data-action="show-pass" aria-controls="login-pass" aria-label="Hiện mật khẩu" aria-pressed="false">Hiện</button></div></div>'+(online?'<div class="form-field"><label class="label" for="access-code">Mã truy cập riêng</label><input id="access-code" type="password" name="code" autocomplete="off" required maxlength="100"><small>Nhập mã đi kèm tài khoản do quản trị viên cấp.</small></div>':'')+'<div class="login-options"><label><input type="checkbox" id="remember-name">Nhớ tên đăng nhập</label><button hidden type="button" data-action="forget-name">Xóa các tên đã nhớ</button></div><label class="login-options" id="long-choice" hidden><input type="checkbox" id="keep-session">Duy trì đăng nhập 30 ngày</label><p class="inline-note">Chỉ chọn trên máy riêng. Người dùng máy có thể mở các phiên đã lưu mà không cần nhập lại mật khẩu. Để lưu mật khẩu, dùng trình quản lý mật khẩu của thiết bị.</p><button class="btn primary" type="submit">Đăng nhập</button><p id="login-error" role="alert" class="inline-note"></p></form>';
const nameKey='ifs.login.username';
let longSessions=false,localOnly=false;
function knownNames(){
 const raw=localStorage.getItem(nameKey);
 if(!raw)return [];
 try{const list=JSON.parse(raw);if(Array.isArray(list))return list.filter(x=>typeof x==='string').slice(0,12);}catch{}
 return [raw];
}
function savedName(value){
 try{
  if(value===undefined)return knownNames()[0]||'';
  if(value)localStorage.setItem(nameKey,JSON.stringify([...new Set([value.trim(),...knownNames()])].slice(0,12)));else localStorage.removeItem(nameKey);
  return true;
 }catch{return value===undefined?'':false;}
}
function initLogin(){
 const input=$('#login-user');if(!input)return;
 const name=savedName();
 if(name&&!input.value)input.value=name;
 $('#remember-name').checked=!!name;
 $('[data-action="forget-name"]').hidden=!name;
 $('#long-choice').hidden=!longSessions;
 try{$('#login-names').innerHTML=knownNames().map(x=>'<option value="'+esc(x)+'"></option>').join('');}catch{}
 if(localOnly){
  const panel=$('#quick-users');
  api('saved').then(({accounts})=>{
   if(!accounts.length||!panel.isConnected)return;
   panel.innerHTML='<h3>Phiên đã lưu trên máy này</h3>'+accounts.map(x=>btn(x.username,'use-session','','data-id="'+esc(x.id)+'"')).join(' ')+btn('Đăng xuất tất cả trên máy này','forget-sessions','','','text')+'<hr>';
  }).catch(()=>{});
 }
}

const credit='<small class="lim-credit">Phát triển bởi <strong>Lim</strong></small>';
function gate(title,description,button=''){
 app.innerHTML='<div class="login-screen"><div class="login-panel"><div class="unit-icon" style="margin-bottom:18px">'+icon('leaf')+'</div><h1>IFS KPI</h1><h2>'+esc(title)+'</h2><p class="inline-note">'+esc(description)+'</p>'+button+'<button class="btn" id="install-ifs" data-action="install" hidden>Cài IFS KPI</button>'+installHelp+credit+'</div></div>';
 enableInstall();initLogin();
}
function clearSessionView(){resetOverview();clearDrafts();logFilter={};s=null;actor=null;selected=null;modal=null;page='dashboard';targetPreview=null;evidencePage=null;overlay.innerHTML='';app.innerHTML='';}
const standaloneMode=globalThis.IFS_BUILD_MODE||'';
const ownerSignIn=standaloneMode?'<a class="btn" href="/api/owner/start">Đăng nhập quản trị bằng Google</a>':'';
async function start(){
 try{const session=await api('session');
 if(!session.initialized&&standaloneMode&&!session.canInitialize){gate('IFS KPI','Chờ quản trị viên chuẩn bị dữ liệu.',ownerSignIn);return;}
 if(!session.initialized&&standaloneMode==='rebuild'){gate('Khởi tạo IFS KPI','Chỉ nhập danh mục năm 2027. Báo cáo và lịch sử cũ chưa được phục hồi.',btn('Khởi tạo danh mục nội bộ','initialize','plus','','primary'));return;}
 if(!session.initialized&&standaloneMode==='qa'){gate('Môi trường thử','Chỉ sử dụng dữ liệu giả lập.',btn('Khởi tạo 77 KPI mẫu','initialize','plus','','primary'));return;}
 if(!session.initialized){gate('Khởi tạo hệ thống',standaloneMode==='recovery'?'Chỉ phục hồi vào cơ sở dữ liệu trống.':session.canInitialize?'Bạn đã đăng nhập đúng tài khoản Owner. Khởi tạo 77 KPI năm 2027 và cơ sở dữ liệu trống, không sao chép kết quả giả lập.':'Hệ thống đang chờ khởi tạo dữ liệu.',session.canInitialize?(standaloneMode?'':btn('Khởi tạo KPI 2027','initialize','plus','','primary'))+'<hr><form id="restore-form"><h3>Khôi phục cơ sở dữ liệu trống</h3><p class="inline-note">Chỉ dùng tệp mã hóa từ hệ thống này và giữ nguyên khóa bảo mật gốc. Không thể ghi đè dữ liệu đang hoạt động.</p><div class="form-field"><label class="label" for="restore-file">Tệp sao lưu .ifsbak</label><input id="restore-file" name="backup" type="file" accept=".ifsbak" required></div><div class="form-field"><label class="label" for="restore-confirm">Nhập KHOI PHUC CO SO DU LIEU TRONG</label><input id="restore-confirm" name="confirm" required autocomplete="off"></div><button class="btn primary" type="submit">Khôi phục từ bản sao</button></form>':'');return;}
 if(session.canActivate){gate('Kích hoạt tài khoản','Email '+session.email+' đã được cấp vai trò. Kích hoạt để gắn danh tính đăng nhập với tài khoản IFS KPI.',btn('Kích hoạt tài khoản','activate','check','','primary'));return;}
 if(!session.authorized){gate('Đăng nhập hệ thống','Nhập tài khoản được Viện cấp để tiếp tục.',loginForm+(localOnly?'':ownerSignIn));return;}
 await loadState();render();checkWeeklyBackup();
 if(actor.role==='owner'&&actor.authKind==='site'&&location.hash==='#password'){modal={type:'enroll'};renderModal();}
 }catch(e){gate('Không thể kết nối',e.message,btn('Thử lại','reload','history','','primary'));}
}
const unit=id=>s.units.find(u=>u.id===id);
const time=v=>new Date(v).toLocaleString('vi-VN',{dateStyle:'short',timeStyle:'medium',timeZone:'Asia/Ho_Chi_Minh'});
const abbreviation=a=>({owner:'OW',dev:'DV',institute:'IFS',unit:a.unitId})[a.role];
const allItems=()=>s.kpis.filter(k=>k.year===year&&k.active&&M.canSee(actor,k));
const pill=status=>'<span class="pill '+status+'"><span class="dot"></span>'+M.statuses[status]+'</span>';
const bar=(p,status='done')=>'<div class="bar '+(status==='need'?'red':status==='work'?'amber':'')+'"><i style="width:'+Math.max(0,Math.min(p||0,100))+'%"></i></div>';
function metricValue(m,v){return m.kind==='milestone'?(v===1?'Đạt':v===0?'Không đạt':'Chưa cập nhật'):num(v);}
function fmtTarget(m){if(m.kind==='milestone'&&m.op==='eq'&&(m.target===0||m.target===1))return metricValue(m,m.target);return M.isKnown(m.target)?({gte:'≥ ',lte:'≤ ',lt:'< ',gt:'> ',eq:'= '}[m.op]||'')+num(m.target)+(m.unit?' '+m.unit:''):'Chưa định lượng';}
function metricLine(m,v){
 const known=M.isKnown(v),target=m.target;
 const unitText=m.unit?' '+m.unit:'';
 if(!M.isKnown(target))return (known?num(v)+unitText+' · ':'')+'Chưa định lượng';
 if(m.kind==='milestone')return metricValue(m,v);
 if(!known)return '— / '+fmtTarget(m);
 const gap=Number((target-v).toPrecision(12));
 if(m.op==='gte'&&target>0){
  return num(v)+'/'+num(target)+unitText+(gap>0?' · Còn '+num(gap)+unitText:gap<0?' · Vượt '+num(-gap)+unitText:' · Đạt');
 }
 const result=M.attained(m,v)?'Đạt':gap===0?'Chưa đạt':(gap>0?'Cần tăng ':'Cần giảm ')+(['gt','lt'].includes(m.op)?'hơn ':'')+num(Math.abs(gap))+unitText;
 return num(v)+unitText+' / '+fmtTarget(m)+' · '+result;
}
function progress(k){
 const p=M.assess(s,k),values=p.report?.values||[],multi=k.metrics.length>1;
 const count=k.metrics.filter((m,i)=>M.attained(m,values[i])).length;
 const ratio=p.percent===null?'':num(p.percent)+'%';
 const label=multi?count+'/'+k.metrics.length+' tiêu chí đạt':metricLine(k.metrics[0],values[0]);
 return '<div class="progress-cell"><div class="pval"><strong>'+esc(label)+'</strong><b>'+ratio+'</b></div>'+
 (ratio?bar(p.percent,p.status):'')+(multi?'<ul>'+k.metrics.map((m,i)=>'<li>'+esc(m.label)+' · '+esc(metricLine(m,values[i]))+'</li>').join('')+'</ul>':'')+'</div>';
}
function hasDraft(k){try{return Boolean(sessionStorage.getItem(draftKey(k)));}catch{return false;}}
function orderedKpis(items){
 const rank=k=>!k.active?4:M.assess(s,k).status==='done'?3:hasDraft(k)?0:M.unmetRequest(s,k)?1:2;
 return items.map(k=>[k,rank(k)]).sort((a,b)=>a[1]-b[1]).map(([k])=>k);
}
function ownPanel(items){
 const mine=items.filter(k=>k.unitId===actor.unitId),t=M.stats(s,mine),pct=mine.length?100*t.done/mine.length:null;
 return '<section class="card my-unit"><div class="card-head"><div><small>ĐƠN VỊ CỦA BẠN · '+year+'</small><h2>'+esc(unit(actor.unitId).short)+'</h2></div>'+btn('Xem tất cả','unit','chevron','data-unit="'+esc(actor.unitId)+'"')+'</div><div class="unit-total"><div><strong>'+t.done+'/'+mine.length+' KPI đạt</strong><b>'+(pct===null?'—':num(pct)+'%')+'</b></div>'+bar(pct)+'<p>'+t.none+' chưa cập nhật · '+t.work+' đang làm · '+t.need+' cần bổ sung</p></div>'+table(orderedKpis(mine).slice(0,3))+'</section>';
}
function kpiRow(k){
 const p=M.assess(s,k),see=M.canSeeEvidence(actor,k),write=M.canReport(actor,k,s);
 const n=see?s.reports.filter(r=>r.kpiId===k.id).reduce((sum,r)=>sum+r.files.length,0):0;
 const id='data-id="'+esc(k.id)+'"';
 const files=!see?'':n?' · '+n+' minh chứng':p.report?' · <strong class="missing">Chưa có minh chứng</strong>':' · 0 minh chứng';
 const updated=p.report?new Date(p.report.createdAt).toLocaleDateString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'}):'';
 return '<article class="kpi-row"><div class="kpi-title"><div class="kpi-meta"><span class="kpi-code">'+esc(k.code)+'</span>'+(k.active?pill(p.status):'<span class="pill lock">Đã lưu trữ</span>')+(write&&hasDraft(k)?'<span class="draft-label">Có nháp</span>':'')+'</div><h3>'+esc(k.title)+'</h3><small>'+esc(unit(k.unitId).short)+'</small></div><div>'+progress(k)+'<small>'+(updated?'Cập nhật '+updated:'Chưa báo cáo')+files+'</small></div><div class="row-actions">'+(write?btn('Cập nhật','details','plus',id+' data-edit="1"','primary'):btn('Chi tiết','details','chevron',id))+btn('Lịch sử','details','history',id+' data-tab="history"','text')+'</div></article>';
}

const btn=(label,action,ic='',extra='',cls='')=>'<button type="button" class="btn '+cls+'" data-action="'+action+'" '+extra+'>'+ (ic?icon(ic):'')+esc(label)+'</button>';
const options=(arr,val)=>arr.map(([v,t])=>'<option value="'+esc(v)+'" '+(String(val)===String(v)?'selected':'')+'>'+esc(t)+'</option>').join('');
function nav(label,p,ic){return '<button class="'+(page===p&&!unitFilter?'active':'')+'" data-action="nav" data-page="'+p+'">'+icon(ic)+esc(label)+'</button>';}
const view21={asc:false,step:1,saved:null,drill:false,meeting:false};
function resetOverview(){
 Object.assign(view21,{asc:false,step:1,saved:null,drill:false,meeting:false});
 unitFilter=statusFilter=query='';
}
const asOf=()=>Date.parse(s.asOf)||Date.now();
const pctText=t=>t.pct===null?'—':num(t.pct)+'%';
const sig=n=>n>0?'+'+n:String(n);
function periodPanel(items){
 const series=M.periodSeries(s,items,year,view21.step,asOf());
 const rows=series.rows.slice().reverse();
 return '<section class="card trend21"><div class="card-head"><div><h2>Biến động KPI đạt</h2><p>Theo thời điểm lưu trên máy chủ · Giờ Việt Nam</p></div><select aria-label="So sánh theo kỳ" id="period21">'+options([[1,'Theo tháng'],[3,'Theo quý']],view21.step)+'</select></div>'+
 (series.incomplete?'<p>Thiếu mốc thời gian để tính lại lịch sử.</p>':!rows.length?'<p>Năm này chưa bắt đầu.</p>':
 '<div class="period-grid"><strong>Kỳ</strong><strong>Kỳ trước</strong><strong>Cuối kỳ</strong><strong>Mới đạt</strong><strong>Ròng</strong>'+
 rows.map(r=>'<b>'+r.label+(r.partial?' *':'')+'</b><span>'+r.before+'</span><b>'+r.done+'</b><span>'+r.gained+'</span><span>'+sig(r.net)+'</span>').join('')+'</div>')+
 '<p>* Kỳ đang diễn ra, tính đến lần đồng bộ. Mới đạt là số KPI đạt ở cuối kỳ nhưng chưa đạt đầu kỳ. Ròng bằng số đạt cuối kỳ trừ đầu kỳ. Kỳ đầu so với đầu năm.</p><p>Tính lại theo danh mục và mục tiêu hiện tại. Kết quả có thể khác báo cáo đã chốt nếu chỉ tiêu thay đổi.</p></section>';
}
function institution(items){
 const t=M.tally(s,items),groups=M.byUnit(s,items,view21.asc);
 const months=M.periodSeries(s,items,year,1,asOf());
 const month=months.incomplete?null:months.rows.at(-1);
 const ranked=groups.filter(g=>g.total).sort((a,b)=>a.done/a.total-b.done/b.total);
 const low=ranked[0],ties=low?ranked.filter(g=>g.done*low.total===low.done*g.total):[];
 const lowNote=!low?'':ties.length===ranked.length?'<div class="low21">Tỷ lệ bằng nhau giữa các đơn vị có KPI · '+pctText(low)+'</div>':
  '<button type="button" class="low21" data-action="board-open" data-unit="'+esc(low.unit.id)+'">Tỷ lệ thấp nhất · <strong>'+esc(low.unit.short)+'</strong> · '+pctText(low)+(ties.length>1?' (cùng '+(ties.length-1)+' đơn vị khác)':'')+'</button>';
 const drill=(key,label,n)=>'<button type="button" data-action="board-open" data-filter="'+key+'" class="quick21"><strong>'+n+'</strong>'+label+icon('chevron')+'</button>';
 return '<section class="card board21"><div class="total21"><div><h1>Toàn Viện · '+year+'</h1><div class="score21"><strong>'+t.done+'/'+t.total+'</strong> KPI đạt <b>'+pctText(t)+'</b></div>'+bar(t.pct)+
 '<p>Đạt theo báo cáo, đã loại KPI còn yêu cầu bổ sung. Chưa phải kết quả nghiệm thu.</p></div><div class="delta21">'+
 (month?'<b>'+month.label+' · '+month.gained+' mới đạt</b><span>Thay đổi ròng '+sig(month.net)+' KPI</span>':'<b>Chưa đủ dữ liệu kỳ</b>')+
 btn('Chế độ họp','meeting21','grid')+'</div></div><div class="quick-grid">'+drill('none','Chưa cập nhật',t.none)+drill('missing','Thiếu minh chứng',t.missing)+drill('need','Cần bổ sung',t.need)+'</div>'+lowNote+'</section>'+
 '<section class="card rank21"><div class="card-head"><div><h2>Tiến độ theo đơn vị</h2><p>Chọn đơn vị để xem KPI · Lần báo cáo gần nhất</p></div><select id="sort21" aria-label="Sắp xếp tỷ lệ">'+options([['desc','Cao đến thấp'],['asc','Thấp đến cao']],view21.asc?'asc':'desc')+'</select></div>'+
 '<div class="grid21 labels21"><span>Đơn vị</span><span>Đạt/Tổng</span><span>Tỷ lệ</span></div>'+
 groups.map(g=>'<button type="button" class="grid21" data-action="board-open" data-unit="'+esc(g.unit.id)+'"><span><strong>'+esc(g.unit.short)+'</strong><small>'+ (g.last?esc(new Date(g.last).toLocaleDateString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'})):'Chưa cập nhật')+'</small></span><b>'+g.done+'/'+g.total+'</b><span><strong>'+pctText(g)+'</strong>'+bar(g.pct)+'</span></button>').join('')+
 '<div class="board-actions">'+btn('Tất cả KPI','board-open','list')+(view21.saved?btn('Mở lại bộ lọc','board-resume'):'')+btn('CSV','export','download')+managementButton()+'</div></section>'+periodPanel(items);
}
function slides21(items){
 const t=M.tally(s,items);
 return '<main class="meeting21"><header><div><h1>Tiến độ KPI toàn Viện · '+year+'</h1><p>Đồng bộ <span id="stamp21">'+esc(time(asOf()))+'</span> · Giờ Việt Nam</p></div>'+btn('Thoát trình chiếu','exit21')+'</header>'+
 '<div class="big21"><strong>'+t.done+'/'+t.total+' KPI đạt</strong><b>'+pctText(t)+'</b></div>'+
 M.byUnit(s,items,view21.asc).map(g=>'<div class="slide-row"><strong>'+esc(g.unit.short)+'</strong>'+bar(g.pct)+'<span>'+g.done+'/'+g.total+'</span><b>'+pctText(g)+'</b></div>').join('')+
 '<p>Đạt theo báo cáo · Không tính KPI còn yêu cầu bổ sung · Chưa nghiệm thu</p></main>';
}
function exitMeeting(){
 if(!view21.meeting)return;
 view21.meeting=false;
 if(document.fullscreenElement===app)document.exitFullscreen?.().catch(()=>{});
 if(s&&actor)render();
}
document.addEventListener('fullscreenchange',()=>{if(view21.meeting&&!document.fullscreenElement)exitMeeting();});

function render(){
 const items=allItems(),st=M.stats(s,items),admin=M.isAdmin(actor),requests=s.reviews.filter(r=>r.type==='request'&&r.status!=='resolved'&&items.some(k=>k.id===r.kpiId)).length;
 if(view21.meeting&&actor.role!=='unit'){
  overlay.innerHTML='';app.innerHTML=slides21(items);return;
 }
 app.innerHTML='<div class="layout"><aside class="sidebar"><div class="brand"><div class="mark">'+icon('leaf')+'</div><div><b>IFS KPI</b><small>Quản lý chỉ tiêu<br>theo năm</small></div></div><div class="nav-label">QUẢN LÝ KPI</div><nav class="nav">'+nav('Tổng quan','dashboard','grid')+nav('Danh mục KPI','list','list')+nav('Yêu cầu bổ sung'+(requests?' ('+requests+')':''),'requests','message')+(actor.authKind==='local'?btn('Đổi mật khẩu','change-password','lock','','nav-password'):actor.role==='owner'?btn('Đặt mật khẩu đăng nhập chung','enroll','lock','','nav-password'):'')+(admin?nav('Quản trị hệ thống','admin','settings')+(actor.role==='owner'?nav('Nhật ký hoạt động','audit','history'):''):'')+'</nav><div class="nav-label">ĐƠN VỊ · '+year+'</div><div class="unit-nav">'+s.units.map(u=>'<button class="'+(unitFilter===u.id?'active':'')+'" data-action="unit" data-unit="'+u.id+'">'+icon(u.icon)+'<span>'+esc(u.short)+'</span><span class="counter">'+items.filter(k=>k.unitId===u.id).length+'</span></button>').join('')+'</div><div class="side-footer"><button type="button" id="install-ifs" data-action="install" class="btn" hidden>Cài IFS KPI</button>'+installHelp+'<p>IFS KPI · 0.21.0</p>'+credit+'</div></aside><main class="main"><header class="topbar">'+btn('','mobile','menu','aria-label="Mở danh mục" aria-expanded="false"','mobile-toggle')+'<div class="crumb">IFS KPI '+icon('chevron')+' '+({dashboard:'Tổng quan',list:'Danh mục KPI',requests:'Yêu cầu bổ sung',admin:'Quản trị',audit:'Nhật ký'}[page]||'Tổng quan')+'</div><div class="top-actions"><select aria-label="Năm KPI" id="year">'+options(Object.keys(s.years).sort().reverse().map(y=>[y,'Năm '+y+(s.years[y].locked?' · Khóa':'')]),year)+'</select><div class="avatar">'+esc(abbreviation(actor))+'</div><div class="account-info"><b>'+esc(actor.name)+'</b><small>'+esc(({owner:'Owner · Quản trị',dev:'Dev · Quản trị',institute:'Viện',unit:actor.previewOnly?'Thử · Chỉ xem':'Đơn vị'})[actor.role])+'</small></div>'+(standaloneMode||actor.authKind==='local'?(localOnly?btn('Đổi tài khoản','switch-local','','','text'):'')+btn('Đăng xuất','logout','','','text'):btn('Đổi tài khoản','switch-local','','','text')+'<a class="btn text" href="/signout-with-chatgpt?return_to=/" target="_top">Đăng xuất</a>')+'</div></header><div class="content '+(page==='dashboard'&&actor.role!=='unit'?'management21':'')+'"><div class="demo-banner">'+icon(s.drive.connected?'check':'alert')+'<span><b>'+ (s.drive.native?'Kho minh chứng IFS đã sẵn sàng.':s.drive.connected?'Drive đã cấp quyền.':'Drive chưa kết nối.')+'</b> '+(s.drive.connected?'Kết quả và minh chứng được lưu trên máy chủ (quyền theo tài khoản).':'Có thể cập nhật kết quả; nộp tệp sẽ được bật sau khi được cấp quyền Google Drive.')+'</span></div><div class="sync-strip"><span id="sync-label"></span>'+btn('Làm mới dữ liệu','sync','history','','text')+'</div>'+ (page==='dashboard'?dashboard(items,st):page==='list'?listPage(items):page==='requests'?requestPage(items):page==='admin'&&admin?adminPage():page==='audit'&&actor.role==='owner'?auditPage():dashboard(items,st))+'</div></main></div>';
 enableInstall();syncDisplay();if(selected)renderDrawer();else if(modal)renderModal();else overlay.innerHTML='';
}
function heading(title,sub,actions=''){return '<div class="hero"><div><h1>'+esc(title)+'</h1><p>'+esc(sub)+'</p></div><div class="hero-actions">'+actions+'</div></div>';}
function stat(label,value,detail,ic,color=''){return '<div class="stat"><div class="stat-top">'+label+'<span class="stat-icon '+color+'">'+icon(ic)+'</span></div><strong>'+value+'</strong><small>'+detail+'</small></div>';}
function managementButton(){return actor.role==='unit'?'':btn('Báo cáo Excel','excel','download');}
function summaryRows(items){
 const row=(label,t)=>[label,t.total,t.done,t.work,t.none,t.need,t.pct??'',t.missing];
 const all=items.length===s.kpis.filter(k=>k.active&&k.year===year).length;
 return [['Đơn vị','Tổng KPI','Đạt','Đang làm','Chưa cập nhật','Cần bổ sung','Tỷ lệ đạt (%)','Đã báo cáo, chưa có tệp'],
  row(all?'Toàn Viện':'Tổng sau lọc',M.tally(s,items)),...M.byUnit(s,items,typeof view21!=='undefined'&&view21.asc).filter(t=>t.total||all).map(t=>row(t.unit.short,t))];
}
function managementExport(items,rows){
 if(actor.role==='unit')return;
 if(!items.length)throw Error('Không có KPI phù hợp.');
 const detail=rows.map((r,i)=>[...r,i?M.latest(s,items[i-1])?.date||'':'Ngày báo cáo mới nhất']);
 download(workbook([['Tổng hợp '+year,summaryRows(items)],['Chi tiết',detail],['Cần chú ý',detail.filter((r,i)=>!i||r[9]||!r[10]||!r[11])]]),'IFS-'+year+'.xlsx');
}
// OOXML inline strings keep user text (including leading "=") literal.
function workbook(sheets){
 const ns='http://schemas.openxmlformats.org/',rel=ns+'officeDocument/2006/relationships',main=ns+'spreadsheetml/2006/main';
 const xml=x=>String(x).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
 const links=body=>'<Relationships xmlns="'+ns+'package/2006/relationships">'+body+'</Relationships>';
 const files={
  '[Content_Types].xml':'<Types xmlns="'+ns+'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'+sheets.map((_,i)=>'<Override PartName="/xl/worksheets/sheet'+(i+1)+'.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join('')+'</Types>',
  '_rels/.rels':links('<Relationship Id="r1" Type="'+rel+'/officeDocument" Target="xl/workbook.xml"/>'),
  'xl/workbook.xml':'<workbook xmlns="'+main+'" xmlns:r="'+rel+'"><sheets>'+sheets.map(([name],i)=>'<sheet name="'+xml(name)+'" sheetId="'+(i+1)+'" r:id="r'+i+'"/>').join('')+'</sheets></workbook>',
  'xl/_rels/workbook.xml.rels':links(sheets.map((_,i)=>'<Relationship Id="r'+i+'" Type="'+rel+'/worksheet" Target="worksheets/sheet'+(i+1)+'.xml"/>').join(''))
 };
 sheets.forEach(([,rows],i)=>{
  files['xl/worksheets/sheet'+(i+1)+'.xml']='<worksheet xmlns="'+main+'"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" state="frozen"/></sheetView></sheetViews><cols>'+rows[0].map((h,j)=>'<col min="'+(j+1)+'" max="'+(j+1)+'" width="'+Math.min(65,Math.max(14,...rows.map(r=>String(r[j]).length+4)))+'" customWidth="1"/>').join('')+'</cols><sheetData>'+rows.map((row,n)=>'<row r="'+(n+1)+'">'+row.map(v=>typeof v==='number'?'<c><v>'+v+'</v></c>':'<c t="inlineStr"><is><t xml:space="preserve">'+xml(v)+'</t></is></c>').join('')+'</row>').join('')+'</sheetData><autoFilter ref="A1:'+String.fromCharCode(64+rows[0].length)+rows.length+'"/></worksheet>';
 });
 const parts=[],directory=[],enc=new TextEncoder(),le=n=>[n&255,n>>>8&255],word=n=>[...le(n),...le(n>>>16)];
 let offset=0,size=0;
 for(const [path,data] of Object.entries(files)){
  const name=enc.encode(path),bytes=enc.encode(data);let crc=-1;
  for(const b of bytes){crc^=b;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}
  const header=[20,0,0,0,0,0,0,0,33,0,...word(~crc),...word(bytes.length),...word(bytes.length),...le(name.length),0,0];
  parts.push(Uint8Array.from([80,75,3,4,...header,...name]),bytes);
  const entry=Uint8Array.from([80,75,1,2,20,0,...header,...Array(10).fill(0),...word(offset),...name]);
  directory.push(entry);size+=entry.length;offset+=30+name.length+bytes.length;
 }
 const count=le(directory.length);
 return new Blob([...parts,...directory,Uint8Array.from([80,75,5,6,0,0,0,0,...count,...count,...word(size),...word(offset),0,0])],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
}

function dashboard(items,st){
 if(actor.role!=='unit')return institution(items);
 const total=items.length,units=s.units;
 return (actor.role==='unit'?ownPanel(items):'')+heading('Tổng quan KPI '+year,actor.previewOnly?'Tài khoản thử · Chỉ xem':actor.role==='unit'?'Theo dõi toàn Viện · Cập nhật KPI của '+unit(actor.unitId).short:'Theo dõi chỉ tiêu và kết quả thực hiện của toàn Viện',btn('CSV','export','download')+managementButton())+
 '<div class="stats">'+stat('Tổng số KPI',total,num(st.none)+' chưa cập nhật','list')+stat('Đạt theo báo cáo',st.done,num(total?100*st.done/total:0)+'% tổng số KPI','check')+stat('Đang thực hiện',st.work,'Đã cập nhật kết quả','clock','amber')+stat('Cần bổ sung',st.need,'Yêu cầu chưa đóng','alert','red')+'</div>'+
 '<section class="card"><div class="card-head"><div><h2>Tiến độ theo đơn vị</h2><p>Số KPI đạt theo kết quả báo cáo, không phải xác nhận nghiệm thu</p></div><span class="pill">'+units.length+' đơn vị</span></div><div class="card-body unit-grid">'+units.map(u=>{const its=items.filter(k=>k.unitId===u.id),t=M.stats(s,its),p=its.length?100*t.done/its.length:0;return '<button class="unit-card" data-action="unit" data-unit="'+u.id+'"><div class="unit-card-header"><span class="unit-icon">'+icon(u.icon)+'</span><div class="unit-name">'+esc(u.short)+'</div></div><div class="unit-meta"><span><b>'+t.done+'</b> / '+its.length+' đạt</span><span>'+num(p)+'%</span></div>'+bar(p)+'<div class="unit-meta"><span>'+t.work+' đang thực hiện · '+t.none+' chưa cập nhật</span><span style="color:var(--red)">'+t.need+' bổ sung</span></div></button>'}).join('')+'</div></section>'+

 '<section class="card"><div class="card-head"><div><h2>Danh sách KPI</h2><p>'+total+' hạng mục · '+st.none+' chưa cập nhật</p></div>'+btn('Xem tất cả','nav','chevron','data-page="list"')+'</div>'+table(orderedKpis(items).slice(0,8))+'</section>';
}
function filtered(items){return items.filter(k=>(!unitFilter||k.unitId===unitFilter)&&(!statusFilter||(statusFilter==='missing'?M.noEvidence(s,k):M.assess(s,k).status===statusFilter))&&(!query||[k.title,k.code,unit(k.unitId)?.name].join(' ').toLocaleLowerCase('vi').includes(query.toLocaleLowerCase('vi'))));}
function listPage(items){
 const all=M.canManageCatalog(actor)&&!view21.drill?s.kpis.filter(k=>k.year===year):items;
 const shown=filtered(all);
 return (view21.drill?'<div class="drill21">'+btn('Về tổng quan','board-back','chevron')+'<strong id="scope21">'+shown.length+' KPI trong phạm vi lọc</strong></div>':'')+heading(unitFilter?unit(unitFilter).short:'Danh mục KPI '+year,unitFilter?'Theo dõi hạng mục được giao':'Danh mục chỉ tiêu chính thức của năm '+year,(M.canManageCatalog(actor)&&!s.years[year].locked?btn('Thêm KPI','new-kpi','plus','','primary'):'')+btn('CSV','export','download')+managementButton())+
 '<section class="card"><div class="filters"><div class="search">'+icon('search')+'<input id="query" placeholder="Tìm tên hoặc mã KPI…" value="'+esc(query)+'" aria-label="Tìm KPI"></div><select id="unit-filter" aria-label="Lọc đơn vị">'+options([['','Tất cả đơn vị'],...s.units.map(u=>[u.id,u.short])],unitFilter)+'</select><select id="status-filter" aria-label="Lọc trạng thái">'+options([['','Tất cả trạng thái'],...Object.entries(M.statuses),...(actor.role!=='unit'?[['missing','Thiếu minh chứng']]:[])],statusFilter)+'</select></div><div id="list-results">'+table(shown)+'<div class="foot">Hiển thị '+shown.length+' / '+all.length+' hạng mục</div></div></section>'+(actor.role==='institute'&&!view21.drill&&year>2027&&!s.years[year].locked?'<section class="card"><div class="card-body">'+annualTargetPanel()+'</div></section>':'');
}
function table(items){return items.length?'<div class="kpi-rows">'+orderedKpis(items).map(kpiRow).join('')+'</div>':empty('Không có hạng mục phù hợp','Thay đổi bộ lọc hoặc chọn năm khác.');}
function refreshDraftBadges(){
 for(const row of document.querySelectorAll('.kpi-row')){
  const k=s.kpis.find(k=>k.id===row.querySelector('[data-id]').dataset.id);
  if(k)row.outerHTML=kpiRow(k);
 }
}
function empty(title,sub){return '<div class="empty">'+icon('file')+'<strong>'+esc(title)+'</strong>'+esc(sub)+'</div>'}
function requestPage(items){let req=s.reviews.filter(r=>r.type==='request'&&items.some(k=>k.id===r.kpiId)).reverse();return heading('Yêu cầu bổ sung','Theo dõi trao đổi và yêu cầu bổ sung theo đơn vị')+'<section class="card"><div class="card-head"><h2>Danh sách yêu cầu</h2></div>'+ (req.length?'<div class="table-wrap"><table><thead><tr><th>KPI / Đơn vị</th><th>Yêu cầu</th><th>Trạng thái</th><th></th></tr></thead><tbody>'+req.map(r=>{const k=items.find(k=>k.id===r.kpiId);return '<tr><td><b>'+esc(k.code)+'</b><div class="unit-txt">'+esc(unit(k.unitId).short)+'</div></td><td>'+esc(r.message)+'<div class="unit-txt">'+time(r.createdAt)+'</div></td><td>'+requestStatus(r)+'</td><td>'+btn('Chi tiết','details','chevron','data-id="'+k.id+'" data-tab="reviews"')+'</td></tr>'}).join('')+'</tbody></table></div>':empty('Chưa có yêu cầu','Nhận xét và yêu cầu bổ sung sẽ xuất hiện tại đây.'))+'</section>';}
function requestStatus(r){return '<span class="pill '+(r.status==='resolved'?'done':r.status==='responded'?'work':'need')+'">'+({resolved:'Đã xử lý',responded:'Đã bổ sung',open:'Cần bổ sung',posted:'Nhận xét'}[r.status])+'</span>';}
function adminPage(){return heading('Quản trị hệ thống','Quản lý danh mục, tài khoản và năm KPI',btn('Thêm KPI','new-kpi','plus','','primary'))+
 '<div class="admin-grid"><section class="card"><div class="card-head"><h2>Năm KPI</h2>'+btn('Sao chép năm','clone','plus')+'</div><div class="card-body">'+Object.keys(s.years).sort().reverse().map(y=>'<div class="admin-row"><div><b>'+y+'</b><br><small>'+s.kpis.filter(k=>k.year==y&&k.active).length+' KPI · '+(s.years[y].locked?'Đã khóa':'Đang mở')+'</small></div>'+btn(s.years[y].locked?'Mở khóa':'Khóa năm','lock-year','lock','data-year="'+y+'"')+'</div>').join('')+'<p class="inline-note">Sao chép danh mục và mục tiêu, không sao chép báo cáo hoặc minh chứng.</p>'+annualTargetPanel()+'</div></section>'+
 '<section class="card"><div class="card-head"><h2>Tài khoản và phân quyền</h2>'+btn('Cấp tài khoản','account','plus')+'</div><div class="card-body">'+s.accounts.filter(a=>!a.archived).map(a=>'<div class="admin-row"><div class="unit-text"><b>'+esc(a.name)+'</b><br><small>'+esc(a.username||a.email)+'<br>'+esc(({owner:'Owner',dev:'Dev',institute:'Viện',unit:'Đơn vị'})[a.role])+(a.unitId?' · '+esc(unit(a.unitId).short):'')+' · '+(a.active?(a.linked?'Đã kích hoạt':'Chờ kích hoạt'):'Đã khóa')+'</small></div>'+ (a.id!==actor.id&&a.role!=='owner'&&(a.role!=='dev'||actor.role==='owner')?(a.authKind==='local'?btn('Lấy lại mật khẩu','reset-password','lock','data-id="'+esc(a.id)+'"'):'')+btn(a.active?'Khóa':'Mở khóa','toggle-account','lock','data-id="'+esc(a.id)+'"')+btn('Xóa','archive-account','','data-id="'+esc(a.id)+'"'):'')+'</div>').join('')+'<p class="inline-note">'+(localOnly?'Dùng tên dạng phong.th@ifs.vn, không cần hộp thư thật.':'Tên đăng nhập có thể gồm dấu @ và dấu chấm.')+' '+(localOnly?'Cấp hoặc đặt lại về mật khẩu mặc định. Người dùng có thể tự đổi sau khi đăng nhập.':'Mỗi lần cấp hoặc đặt lại đều tạo mật khẩu ngẫu nhiên riêng.')+'</p></div></section>'+
 '<section class="card"><div class="card-head"><h2>Danh mục KPI</h2></div><div class="card-body"><p class="inline-note">77 chỉ tiêu nguồn năm 2027 · 6 đơn vị</p>'+btn('Quản lý danh mục','nav','list','data-page="list"')+'</div></section>'+
 (actor.role==='owner'?(s.drive.native?'<section class="card"><div class="card-body"><h2>Kho dữ liệu IFS</h2><p>Minh chứng và báo cáo lưu cùng cơ sở dữ liệu. Quản lý điểm phục hồi tại Cloudflare D1 → Time Travel.</p></div></section>':drivePanel()+backupPanel()):'')+'</div>';}
let targetPreview=null;
function annualTargetPanel(){
 const ys=Object.keys(s.years).filter(y=>Number(y)>2027&&!s.years[y].locked);
 if(!ys.length)return '<p class="inline-note">Muốn nhập mục tiêu hàng loạt, sao chép KPI sang năm từ 2028 trước.</p>';
 return '<hr><h3>Nhập mục tiêu năm mới</h3><p class="inline-note">Chỉ năm mới chưa có báo cáo. Xuất mẫu CSV, mở bằng Excel, chỉ sửa cột MucTieu rồi lưu CSV UTF-8. Dùng dấu chấm thập phân, để trống nếu chưa định lượng. Không thay đổi 2027.</p><form id="target-import-form"><label class="label" for="target-year">Năm</label><select id="target-year" name="year">'+options(ys.map(y=>[y,y]),ys.includes(String(year))?year:ys[0])+'</select>'+btn('Xuất mẫu CSV','target-template','download')+'<div class="form-field"><label class="label" for="target-file">File CSV</label><input id="target-file" name="file" type="file" accept=".csv,text/csv" required></div><div class="form-field"><label class="label" for="target-reason">Lý do / văn bản phê duyệt</label><input id="target-reason" name="reason" maxlength="500" required></div><button type="submit" class="btn primary">Xem trước thay đổi</button></form><div id="target-preview" role="status"></div>';
}
function previewTargets(yr,targets,reason){
 const ks=s.kpis.filter(k=>k.year===yr&&k.active),flat=ks.flatMap(k=>k.metrics.map((m,i)=>({code:k.code,index:i+1,...m})));
 if(yr<=2027||s.years[yr]?.locked||s.reports.some(r=>ks.some(k=>k.id===r.kpiId)))throw Error('Chỉ nhập vào năm mới chưa có báo cáo.');
 const map=new Map(targets.map(t=>[t.code+':'+t.index,t]));if(map.size!==targets.length||targets.length!==flat.length)throw Error('Thiếu hoặc trùng tiêu chí trong mẫu.');
 const changes=[];for(const m of flat){const t=map.get(m.code+':'+m.index);if(!t||t.label!==m.label)throw Error('Mã hoặc nhãn không khớp: '+m.code);
 if(t.target!==null&&(!Number.isFinite(t.target)||t.target<0||t.target>1e15||(m.kind==='percent'&&t.target>100)||(m.kind==='count'&&!Number.isInteger(t.target))||(m.kind==='milestone'&&![0,1].includes(t.target))))throw Error('Mục tiêu sai kiểu: '+m.code);
 if(m.target!==t.target)changes.push({m,t});}
 if(!changes.length)throw Error('Không có mục tiêu thay đổi.');
 targetPreview={year:yr,targets,reason,expectedRevision:s.rev,actorId:actor.id};
 $('#target-preview').innerHTML='<h3>Xem trước năm '+yr+' · '+changes.length+' tiêu chí thay đổi</h3><p class="inline-note">Lý do: '+esc(reason)+'</p><div class="table-wrap" style="max-height:320px;overflow:auto"><table><thead><tr><th>KPI</th><th>Tiêu chí</th><th>Cũ</th><th>Mới</th></tr></thead><tbody>'+changes.map(({m,t})=>'<tr><td>'+esc(m.code)+'</td><td>'+esc(m.label)+'</td><td>'+esc(num(m.target))+'</td><td>'+esc(num(t.target))+'</td></tr>').join('')+'</tbody></table></div>'+btn('Xác nhận nhập năm '+yr,'target-apply','check','','primary');
}
async function checkWeeklyBackup(){
 if(actor?.role!=='owner'||s.drive.native||!s.drive.connected)return;
 const id=actor.id;
 try{const result=await api('backup/weekly',{});if(actor?.id===id&&result.verified)toast('Đã tạo và kiểm tra bản sao dữ liệu tuần này.');}
 catch{if(actor?.id===id)toast('Sao lưu tuần chưa thành công. Kiểm tra Drive trong Quản trị.');}
}
function backupPanel(){return '<section class="card"><div class="card-head"><div><h2>Sao lưu và khôi phục</h2><p>Riêng Owner · bản sao dữ liệu mã hóa trên Drive</p></div></div><div class="card-body"><p class="inline-note">Khi Owner mở trang và bản sao gần nhất đã quá 7 ngày, hệ thống tự tạo bản sao. Sao lưu danh mục, kết quả, lịch sử, nhận xét, tài khoản và liên kết minh chứng. File minh chứng gốc không bị sao chép hoặc xóa. Bản sao chỉ khôi phục vào cơ sở dữ liệu trống với cùng khóa bảo mật.</p><div class="hero-actions">'+btn('Tạo bản sao lưu','backup-create','plus','','primary')+btn('Danh sách bản sao','backup-list','history')+btn('Thử 12 phiên online','qa-run')+'</div><div id="qa-result" role="status">'+'</div><div id="backup-result" role="status"></div><div id="backup-list"></div><hr><h3>Sao lưu dữ liệu và minh chứng độc lập</h3><p class="inline-note">Chọn ổ lưu trữ riêng đã mã hóa của Viện. Các file lưu ở dạng gốc. Có thể tải từng trang hoặc lưu cả bộ trên trình duyệt hỗ trợ chọn thư mục. Lưu toàn bộ sẽ kèm dữ liệu .ifsbak mã hóa. Nếu tải từng trang, tải thêm bản dữ liệu riêng.</p>'+btn('Danh sách file để sao lưu','evidence-manifest','list')+(window.showDirectoryPicker?btn('Lưu toàn bộ vào thư mục riêng','bulk-copy','download'):'')+'<p id="copy-status" role="status" class="inline-note"></p>'+'<div id="evidence-manifest" role="status"></div></div></section>';}
function backupSummary(d){const v=d.summary;return '<div class="alert" style="margin-top:14px"><b>Đã xác minh bản sao mã hóa</b><br>'+esc(d.name)+'<br>Phiên dữ liệu '+esc(v.revision)+' · '+esc(time(v.createdAt))+'<br>'+v.official2027+' KPI nguồn 2027 · '+v.active2027+' KPI hoạt động 2027 · '+v.reports+' lần cập nhật · '+v.evidence+' tệp liên kết · '+v.audit+' mục nhật ký.<br>'+ (v.restoreReady?'Đủ giới hạn số câu lệnh khôi phục hiện tại.':'CẢNH BÁO: vượt giới hạn khôi phục tự động; cần phương án quản trị hạ tầng.')+'</div>';}
async function refreshBackups(){const d=await api('backup/list');const el=$('#backup-list');if(!el)return;const due=!d.files.length||!Number.isFinite(Date.parse(d.files[0]?.createdAt))||Date.now()-Date.parse(d.files[0].createdAt)>7*86400000;el.innerHTML='<p class="inline-note">'+(due?'Cần kiểm tra/tạo bản sao tuần này.':'Có bản sao trong 7 ngày gần đây; hãy kiểm tra và tải bản độc lập.')+'</p>'+(d.files.length?d.files.map(f=>'<div class="admin-row"><div class="unit-text" style="overflow-wrap:anywhere"><b>'+esc(f.name)+'</b><br><small>'+num(f.size/1024)+' KB</small></div><div>'+btn('Kiểm tra bản sao','backup-verify','check','data-id="'+esc(f.id)+'"')+btn('Diễn tập khôi phục','backup-drill','','data-id="'+esc(f.id)+'"')+btn('Tải bản mã hóa','backup-download','download','data-id="'+esc(f.id)+'"')+'</div></div>').join(''):'<p class="inline-note">Chưa có bản sao.</p>')+(d.nextPage?'<p class="inline-note">Chỉ hiển thị 50 bản mới nhất.</p>':'');}
function drivePanel(){
 const d=s.drive;return '<section class="card"><div class="card-head"><div><h2>Kho minh chứng Google Drive</h2><p>'+esc(d.expectedEmail)+'</p></div><span class="pill '+(d.connected?'done':'work')+'">'+(d.connected?'Đã kết nối':'Chưa kết nối')+'</span></div><div class="card-body">'+
 (d.connected?'<p class="inline-note">Thư mục IFS - KPI đã được tạo trên Drive. Minh chứng chỉ mở thông qua phân quyền của hệ thống.</p>'+btn('Kiểm tra Drive và dung lượng','drive-health','check')+(d.rootId?'<p><a target="_blank" rel="noopener noreferrer" href="https://drive.google.com/drive/folders/'+esc(d.rootId)+'">Mở thư mục minh chứng</a></p>':'')+btn('Cấp lại quyền','drive-start','lock'):
 '<p class="inline-note">Chỉ Owner cấp quyền Google. Tạo OAuth client dạng Web application trong Google Cloud Console; bật Google Drive API và cấu hình URI chuyển hướng chính xác:</p><p class="small" style="overflow-wrap:anywhere"><b>'+esc(d.callbackUrl||location.origin+'/api/drive/callback')+'</b></p>'+
 (d.configured?'<p class="inline-note">OAuth client đã lưu an toàn, bấm cấp quyền bằng tài khoản Google.</p>': '<form id="drive-form"><div class="form-field"><label class="label">OAuth Client ID</label><input name="clientId" autocomplete="off" required placeholder="…apps.googleusercontent.com"></div><div class="form-field"><label class="label">OAuth Client Secret</label><input name="clientSecret" type="password" autocomplete="new-password" required></div><button class="btn primary" type="submit">Lưu cấu hình bảo mật</button></form>')+
 (d.configured?btn('Cấp quyền Drive','drive-start','lock','','primary'):'')+
 '<p class="inline-note"><a href="https://console.cloud.google.com/apis/credentials" target="_blank" rel="noopener noreferrer">Google Cloud Console</a> · Không gửi Client Secret qua chat.</p>')+'<div id="drive-health"></div></div></section>';
}
let logFilter={};
function auditFilters(){
 const f=logFilter;
 return '<div class="filters" id="log-filters"><label>Tài khoản<select name="actorId">'+options([['','Tất cả'],['anonymous','Chưa xác thực'],...s.accounts.map(x=>[x.id,x.username||x.email||x.name])],f.actorId||'')+'</select></label>'+
 ['from','to','action'].map((key,i)=>'<label>'+['Từ ngày','Đến ngày','Thao tác chứa'][i]+'<input type="'+(i===2?'search':'date')+'" name="'+key+'" value="'+esc(f[key]||'')+'"></label>').join('')+btn('Hôm nay','today-log')+btn('Lọc','filter-log')+btn('Xóa lọc','reset-log')+'</div>';
}
function logDetail(row){
 try{
  const d=JSON.parse(row.detail);
  if(d?.kpi&&d.revision)return d.kpi+' · '+d.year+' · '+d.files+' tệp · '+d.revision;
  if(d?.kpi&&d.reviewId)return [d.kpi,d.year,d.reviewId].filter(Boolean).join(' · ');
  if(d?.username)return [d.username,d.role,d.unitId].filter(Boolean).join(' · ');
  if(d?.method==='local')return 'Tài khoản nội bộ';
 }catch{}
 return row.detail;
}
function auditPage(){
 if(actor.role==='owner'){
  const data=s.history;
  if(!data)return heading('Nhật ký hoạt động','Giờ Việt Nam',btn('Toàn bộ lịch sử','history-page'))+auditFilters()+recentHistory();
  return heading('Nhật ký hoạt động','Giờ Việt Nam · Mới nhất trước',btn('Mới nhất','history-page'))+auditFilters()+
   '<section class="card"><div class="table-wrap"><table><thead><tr><th>Thời gian</th><th>Tài khoản</th><th>Thao tác</th><th>Chi tiết</th></tr></thead><tbody>'+
   (data.rows.length?'':'<tr><td colspan="4">Không có hoạt động phù hợp.</td></tr>')+data.rows.map(r=>'<tr><td>'+time(r.createdAt)+'</td><td>'+esc(r.actor)+'<br><small>'+esc(r.username||r.actorId)+'</small></td><td>'+esc(r.action)+'</td><td>'+esc(logDetail(r))+'</td></tr>').join('')+'</tbody></table></div></section>'+
   (data.prev.length?btn('Trang trước','history-back'):'')+(data.next?btn('Trang sau','history-page','','data-before="'+data.next+'"'):'');
 }
 return recentHistory();
}
function recentHistory(){return (actor.role==='owner'?'':heading('Nhật ký hoạt động','Nhật ký thay đổi trên máy chủ; tối đa 1.000 mục mới nhất'))+'<section class="card">'+(s.audit.length?'<div class="table-wrap"><table><thead><tr><th>Thời gian</th><th>Tài khoản</th><th>Thao tác</th><th>Chi tiết</th></tr></thead><tbody>'+[...s.audit].reverse().map(a=>'<tr><td>'+time(a.createdAt)+'</td><td>'+esc(a.actor)+'</td><td>'+esc(a.action)+'</td><td>'+esc(logDetail(a))+'</td></tr>').join('')+'</tbody></table></div>':empty('Chưa có thao tác','Các lần cập nhật và thay đổi sẽ được ghi lại.'))+'</section>';}
const qaFiles=[{name:'ifs-edge-roundtrip.txt',type:'text/plain',content:'IFS edge QA fixture, not official evidence.\n'},{name:'ifs-edge-roundtrip.csv',type:'text/csv',content:'test,value\nsynthetic,1\n'}];
const QA_LARGE_NAME='ifs-edge-19MiB.bin',QA_LARGE_SIZE=19*1024*1024;
function qaLargeBytes(size=QA_LARGE_SIZE){const data=new Uint8Array(size);for(let i=0;i<Math.min(size,256);i++)data[i]=i;for(let n=256;n<size;n*=2)data.copyWithin(n,0,Math.min(n,size-n));return data;}
const isQA=k=>!online&&(actor?.role==='owner'||(actor?.role==='unit'&&actor.unitId===k?.unitId&&actor.username?.startsWith('qa.')))&&k?.active&&k.sourceRow===null&&k.title.startsWith('[TEST QA]');
function clearDrafts(){
 try{for(const key of Object.keys(sessionStorage))if(key.startsWith('ifs.draft.'))sessionStorage.removeItem(key);}catch{}
}
function draftKey(k){return 'ifs.draft.'+actor.id+'.'+k.year+'.'+k.id;}
function bindDraft(form,k){
 const key=draftKey(k);
 form.dataset.key=key;
 const base=JSON.stringify([M.latest(s,k)?.id,k.metrics]);
 const fields=[...form.querySelectorAll('input:not([type=file]),select,textarea')].filter(x=>x.name);
 form.insertAdjacentHTML('afterbegin','<div class="inline-note"><span role="status">Tự lưu nháp trong thẻ này · Tệp cần chọn lại khi mở lại.</span> '+btn('Bỏ nháp','discard-draft')+'</div>');
 const note=form.querySelector('[role=status]');
 try{
  const draft=JSON.parse(sessionStorage.getItem(key));
  if(draft){
   if(draft.base!==base){note.textContent='KPI đã thay đổi. Nháp cũ chưa được áp dụng. Hãy đối chiếu trước khi bỏ nháp.';const old=document.createElement('p');old.textContent=Object.values(draft.values).join(' · ');note.after(old);form.querySelector('[type=submit]').disabled=true;form.dataset.stale='1';return;}
   for(const field of fields)field.value=draft.values[field.name]??'';
   note.textContent='Đã khôi phục nháp · Chọn lại tệp minh chứng nếu có.';
  }
 }catch{note.textContent='Không đọc được nháp trong thẻ này.';}
 form.addEventListener('input',()=>{
  try{
   sessionStorage.setItem(key,JSON.stringify({base,values:Object.fromEntries(fields.map(x=>[x.name,x.value]))}));
   note.textContent='Đã lưu nháp trong thẻ này · Tệp cần chọn lại khi mở lại.';delete form.dataset.unsaved;
  }catch{form.dataset.unsaved='1';note.textContent='Không thể lưu nháp. Giữ thẻ này mở.';}
 });
}
function draftRisk(){const f=$('#report-form');return f&&(f.dataset.unsaved||f.querySelector('[type=file]')?.files.length);}
function leaveDraft(){return !draftRisk()||confirm('Tệp đã chọn hoặc nội dung chưa lưu sẽ mất. Vẫn rời đi?');}
window.addEventListener('beforeunload',e=>{if(draftRisk()){e.preventDefault();e.returnValue=true;}});

function renderDrawer(){
 const k=s.kpis.find(k=>k.id===selected);if(!k||!M.canSee(actor,k)){selected=null;overlay.innerHTML='';return;}
 const p=M.assess(s,k),reps=s.reports.filter(r=>r.kpiId===k.id).reverse(),rev=M.reviews(s,k).slice().reverse(),admin=M.canManageCatalog(actor),canReport=M.canReport(actor,k,s),canReview=M.canReview(actor,k,s),canEvidence=M.canSeeEvidence(actor,k);
 let body='';
 if(tab==='overview'){
  body='<div class="section"><h3>Kết quả hiện tại</h3>'+progress(k)+'<div style="margin-top:16px">'+k.metrics.map((m,i)=>'<div class="metric-block"><div class="metric-info"><b>'+esc(m.label)+'</b><small>Mục tiêu: '+esc(fmtTarget(m))+'</small></div><b>'+esc(metricValue(m,p.report?.values[i]))+(m.kind==='milestone'?'':' '+esc(m.unit||''))+'</b></div>').join('')+'</div>'+(p.report?'<p class="inline-note">Cập nhật '+esc(p.report.date)+' · '+esc(p.report.actor)+'</p>':'<p class="inline-note">Chưa có kết quả báo cáo.</p>')+'</div>';
  if(actor.previewOnly)body+='<div class="alert">Tài khoản thử chỉ được xem kết quả, lịch sử và nhận xét.</div>';else if(!canEvidence)body+='<div class="alert">KPI thuộc đơn vị khác · chỉ xem kết quả, lịch sử và nhận xét; không cập nhật hoặc tải minh chứng.</div>';
  if(k.metrics.some(m=>!M.isKnown(m.target)))body+='<div class="alert">KPI chưa có mục tiêu định lượng rõ trong Excel. Dev cần xác nhận cách tính trước khi kết luận đạt.</div>';
  if(canReport)body+='<div class="section"><h3>Cập nhật kết quả lũy kế</h3><p class="inline-note">Nhập tổng kết quả tại thời điểm này, không cộng dồn các lần nộp. Tất cả lần cập nhật được giữ lại.</p><form id="report-form">'+k.metrics.map((m,i)=>'<div class="metric-block"><div class="metric-info"><label class="label" for="metric-'+i+'">'+esc(m.label)+'</label><small>Mục tiêu: '+esc(fmtTarget(m))+'</small></div>'+(m.kind==='milestone'?'<select id="metric-'+i+'" name="m'+i+'">'+options([['','Chưa báo cáo'],['0','Không đạt'],['1','Đạt']],p.report?.values[i]??'')+'</select>':'<input type="number" min="0" '+(m.kind==='percent'?'max="100"':'')+' step="any" id="metric-'+i+'" name="m'+i+'" value="'+esc(p.report?.values[i]??'')+'" placeholder="Kết quả">')+'</div>').join('')+'<div class="form-field"><label class="label" for="report-date">Ngày báo cáo</label><input id="report-date" name="date" type="date" required value="'+(new Date().getFullYear()===k.year?new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Ho_Chi_Minh'}):k.year+'-01-01')+'"></div><div class="form-field"><label class="label" for="notes">Nội dung cập nhật</label><textarea id="notes" name="notes" placeholder="Mô tả kết quả, khó khăn hoặc tiến độ…"></textarea></div><div class="form-field"><label class="label">Minh chứng (nhiều tệp)</label><div class="upload">'+icon('upload')+'<strong>Chọn tệp hoặc kéo thả</strong>PDF, tài liệu, ảnh, video · tối đa 20 MB/tệp, 10 tệp/lần<input id="files" name="files" type="file" multiple '+(s.drive.connected?'':'disabled')+' aria-label="Chọn minh chứng"></div><div id="file-chips" class="file-chips"></div>'+(isQA(k)&&s.drive.connected?btn('Nạp 2 tệp QA mẫu','qa-files','file')+btn('Nạp tệp QA 19 MB','qa-large','file')+btn('Nạp tệp QA quá giới hạn','qa-oversize','file'):'')+'<div id="upload-progress" role="status" class="inline-note"></div></div><button class="btn primary" type="submit">'+icon('check')+' Lưu cập nhật</button></form></div>';
  if(M.canComment(actor,k,s))body+='<div class="section"><h3>'+(canReview?'Nhận xét và yêu cầu bổ sung':'Trao đổi về KPI')+'</h3><form id="review-form"><div class="form-field"><label class="label" for="review-type">Loại trao đổi</label><select id="review-type" name="type"><option value="comment">Nhận xét</option>'+(canReview?'<option value="request">Yêu cầu bổ sung</option>':'')+'</select></div><div class="form-field"><label class="label" for="review-message">Nội dung</label><textarea id="review-message" name="message" required placeholder="Nhập nhận xét hoặc yêu cầu đơn vị bổ sung…"></textarea></div><button class="btn primary" type="submit">'+icon('message')+' Gửi</button></form></div>';
  if(admin&&!standaloneMode&&k.year===2027&&k.sourceRow!==null)body+='<div class="section"><p class="inline-note">KPI nguồn 2027 đã được bảo vệ; chỉ cập nhật kết quả, không sửa hoặc lưu trữ danh mục.</p></div>';
  else if(admin&&!s.years[k.year].locked)body+='<div class="section"><h3>Quản trị chỉ tiêu</h3><div class="hero-actions">'+btn('Chỉnh sửa KPI','edit-kpi','settings')+btn(k.active?'Lưu trữ KPI':'Khôi phục KPI','archive-kpi',k.active?'lock':'history','','danger')+'</div><p class="inline-note">Lưu trữ không xóa báo cáo hoặc minh chứng đã nộp.</p></div>';
  if(s.years[k.year].locked)body+='<div class="alert">Năm KPI đã khóa · chỉ xem.</div>';
 }else if(tab==='history')body=reps.length?reps.map(r=>'<div class="history-item"><div class="history-top"><b>'+esc(r.actor)+'</b><span class="history-time">'+time(r.createdAt)+'</span></div><div class="unit-txt">Ngày báo cáo: '+esc(r.date)+'</div><p>'+(r.metrics||k.metrics).map((m,i)=>esc(m.label)+': '+esc(metricValue(m,r.values[i]))+(m.kind==='milestone'?'':' '+esc(m.unit||''))).join(' · ')+'</p><p>'+esc(r.notes||'Không có ghi chú')+'</p>'+fileList(r.files)+'</div>').join(''):empty('Chưa có lịch sử','Các lần cập nhật sẽ được giữ nguyên tại đây.');
 else if(tab==='files')body=!canEvidence?empty('Minh chứng giới hạn theo đơn vị','Chỉ đơn vị phụ trách và quản lý được xem tệp minh chứng. Kết quả và nhận xét vẫn hiển thị.'):reps.some(r=>r.files.length)?reps.filter(r=>r.files.length).map(r=>'<div class="history-item"><div class="history-top"><b>'+esc(r.actor)+'</b><span class="history-time">'+time(r.createdAt)+'</span></div>'+fileList(r.files)+'</div>').join(''):empty('Chưa có minh chứng','Đơn vị có thể đính kèm nhiều tệp khi cập nhật.');
 if(tab==='files'&&isQA(k)&&reps.some(r=>r.files.some(f=>f.name===QA_LARGE_NAME)))body+=btn('Đối chiếu tệp QA 19 MB','qa-verify-large','check');
 if(tab==='files'&&isQA(k)&&reps.some(r=>qaFiles.every(q=>r.files.some(f=>f.name===q.name))))body+=btn('Đối chiếu 2 tệp QA','qa-verify','check');
 if(tab==='reviews')body=rev.length?rev.map(r=>'<div class="review '+(r.type==='request'?'request':'')+'"><div class="history-top"><b>'+esc(r.actor)+'</b>'+requestStatus(r)+'</div><p>'+esc(r.message)+'</p><small>'+time(r.createdAt)+'</small>'+(canReview&&r.type==='request'&&r.status!=='resolved'?'<div style="margin-top:10px">'+btn('Đóng yêu cầu','resolve','check','data-id="'+esc(r.id)+'"')+'</div>':'')+'</div>').join(''):empty('Chưa có nhận xét','Nhận xét của người quản lý và yêu cầu bổ sung hiển thị tại đây.');
 overlay.innerHTML='<div class="details-backdrop" data-action="backdrop"><aside class="drawer" role="dialog" aria-modal="true" aria-label="Chi tiết KPI"><div class="drawer-header"><div class="drawer-head-top"><span class="kpi-code">'+esc(k.code)+' · '+k.year+'</span>'+btn('Đóng','close','close','','text')+'</div><h2>'+esc(k.title)+'</h2><div class="drawer-meta">'+esc(unit(k.unitId).short)+' · '+pill(p.status)+'</div></div><div class="tabs">'+[['overview','Tổng quan'],['history','Lịch sử ('+reps.length+')'],['files',canEvidence?'Minh chứng ('+reps.reduce((n,r)=>n+r.files.length,0)+')':'Minh chứng'],['reviews','Nhận xét ('+rev.length+')']].map(([v,l])=>'<button class="'+(tab===v?'active':'')+'" data-action="tab" data-tab="'+v+'">'+l+'</button>').join('')+'</div><div class="drawer-body">'+body+'</div></aside></div>';
 if($('#report-form'))bindDraft($('#report-form'),k);
 if(modal)renderModal();
}
function fileList(files){return files?.length?'<div class="file-list">'+files.map(f=>'<div class="file-row">'+icon('file')+'<span>'+esc(f.name)+' <small class="muted">('+num(f.size/1024)+' KB)</small></span>'+btn('Tải xuống','download-file','download','data-id="'+esc(f.id)+'"','text')+'</div>').join('')+'</div>':'';}
function passwordFields(){return '<div class="form-field"><label class="label" for="new-password">Mật khẩu mới</label><input id="new-password" name="password" type="password" autocomplete="new-password" minlength="12" maxlength="128"></div><div class="form-field"><label class="label" for="confirm-password">Xác nhận mật khẩu</label><input id="confirm-password" name="confirmPassword" type="password" autocomplete="new-password" minlength="12" maxlength="128"></div><p class="inline-note">Chọn 12–128 ký tự, tránh dùng dãy mật khẩu mặc định.</p>';}
function passwordFrom(d){const p=d.get('password')||'',c=d.get('confirmPassword')||'';if(p!==c)throw Error('Hai mật khẩu không khớp.');if(p&&(p.length<12||p.length>128||!p.trim()))throw Error('Mật khẩu phải có 12–128 ký tự.');return p;}
function renderModal(){
 const k=modal.k,kind=modal.type;let h,body;
 if(kind==='enroll'){
  h='Đặt mật khẩu đăng nhập chung';
  body='<form id="enroll-form"><label class="form-field">Tên đăng nhập<input name="username" autocomplete="username" readonly value="'+esc(actor.email)+'"></label>'+passwordFields()+'<p class="inline-note">Mật khẩu riêng cho IFS KPI. Khi lưu, các phiên đăng nhập bằng mật khẩu trước đó sẽ kết thúc.</p><button type="submit" class="btn primary">Lưu mật khẩu</button></form>';
 }else if(kind==='change-password'){h='Đổi mật khẩu';body='<form id="change-form"><label class="form-field">Mật khẩu hiện tại<input type="password" name="current" autocomplete="current-password" required></label>'+passwordFields()+'<button type="submit" class="btn primary">Đổi và đăng xuất mọi thiết bị</button></form>';}
 else if(kind==='kpi'){
  h=k?'Chỉnh sửa KPI '+k.code:'Thêm KPI mới';
  body='<form id="kpi-form"><div class="form-field"><label class="label">Đơn vị</label><select name="unit" '+(k?'disabled':'')+'>'+options(s.units.map(u=>[u.id,u.short]),k?.unitId||unitFilter||s.units[0].id)+'</select></div><div class="form-field"><label class="label">Tên chỉ tiêu</label><textarea name="title" required>'+esc(k?.title||modal.title||'')+'</textarea></div><label class="label">Điều kiện / mục tiêu</label><div id="metrics-editor">'+metricEditor()+'</div>'+btn('Thêm điều kiện','add-metric','plus')+'<p class="inline-note">Chỉ tiêu chưa định lượng: bỏ trống giá trị mục tiêu. Khi đã có báo cáo, không thay đổi số lượng điều kiện hoặc loại phép đo; nên tạo KPI mới nếu cần thay đổi cấu trúc.</p><div class="form-field"><button type="submit" class="btn primary">Lưu KPI</button></div></form>';
 }else if(kind==='clone'){h='Sao chép bộ KPI sang năm mới';body='<form id="clone-form"><div class="form-field"><label class="label">Năm nguồn</label><select name="from">'+options(Object.keys(s.years).map(y=>[y,y]),year)+'</select></div><div class="form-field"><label class="label">Năm mới</label><input name="to" type="number" min="2020" max="2100" required value="'+(+year+1)+'"></div><p class="inline-note">Chỉ sao chép danh mục và mục tiêu; tất cả kết quả năm mới bắt đầu trống.</p><button class="btn primary" type="submit">Tạo năm mới</button></form>';
 }else if(kind==='credential'){h='Thông tin đăng nhập mới';body='<p class="inline-note">Lưu ngay thông tin này và gửi riêng cho người dùng qua kênh an toàn. Giữ kín toàn bộ thông tin truy cập. Đổi mật khẩu là tùy chọn.</p><div class="form-field"><label class="label">Tên đăng nhập</label><input readonly value="'+esc(modal.credential.username)+'"></div><div class="form-field"><label class="label">Mật khẩu</label><input readonly value="'+esc(modal.credential.password)+'"></div>'+(modal.credential.code?'<div class="form-field"><label class="label">Mã truy cập riêng</label><input readonly value="'+esc(modal.credential.code)+'"></div>':'')+btn('Sao chép thông tin','copy-credential','check')+' '+btn('Đã lưu, đóng','close-modal','close');
 }else if(kind==='archive'){h=k.active?'Xác nhận lưu trữ KPI':'Xác nhận khôi phục KPI';body='<p>'+esc(k.code+' · '+k.title)+'</p><p class="inline-note">Lịch sử, nhận xét và minh chứng của KPI vẫn được giữ nguyên.</p>'+btn(k.active?'Xác nhận lưu trữ':'Xác nhận khôi phục','confirm-archive','','','primary')+' '+btn('Hủy','close-modal');
 }else if(kind==='reset-password'){h='Đặt lại mật khẩu';body='<form id="reset-password-form"><p>Đặt mật khẩu mới cho <b>'+esc(modal.account.username)+'</b>. Mọi phiên đăng nhập cũ sẽ bị thu hồi.'+(online?' Mã truy cập riêng cũng sẽ được cấp lại.':'')+' '+(localOnly?'Cấp hoặc đặt lại về mật khẩu mặc định. Người dùng có thể tự đổi sau khi đăng nhập.':'Hệ thống cấp mật khẩu ngẫu nhiên mới.')+'</p><button class="btn primary" type="submit">Xác nhận đặt lại</button></form>';
 }else{h='Cấp tài khoản';body='<form id="account-form"><div class="form-field"><label class="label">Tên đăng nhập</label><input aria-label="Tên đăng nhập" name="username" required minlength="3" maxlength="100" autocomplete="off" placeholder="phong.th@ifs.vn"></div><div class="form-field"><label class="label">Tên hiển thị</label><input aria-label="Tên hiển thị" name="name" required></div><div class="form-field"><label class="label">Vai trò</label><select aria-label="Vai trò" name="role">'+options([['unit','Đơn vị'],...(s.accounts.some(x=>x.role==='institute'&&!x.archived)?[]:[['institute','Viện']]),...(actor.role==='owner'?[['dev','Dev']]:[])],'unit')+'</select></div><div class="form-field"><label class="label">Đơn vị (nếu là tài khoản đơn vị)</label><select aria-label="Đơn vị" name="unit" required><option value="">Chọn đơn vị</option>'+options(s.units.filter(u=>!s.accounts.some(x=>x.role==='unit'&&x.unitId===u.id&&x.active&&!x.previewOnly)).map(u=>[u.id,u.short]),'')+'</select></div><p class="inline-note">Chỉ có một tài khoản Viện. Mỗi đơn vị có một tài khoản hoạt động. '+(localOnly?'Cấp hoặc đặt lại về mật khẩu mặc định. Người dùng có thể tự đổi sau khi đăng nhập.':'Hệ thống cấp mật khẩu riêng ngẫu nhiên.')+'</p><button class="btn primary" type="submit">Cấp tài khoản</button></form>';}
 overlay.insertAdjacentHTML('beforeend','<div class="modal-backdrop"><section class="modal" role="dialog" aria-modal="true"><div class="card-head"><h2>'+esc(h)+'</h2>'+btn('Đóng','close-modal','close','','text')+'</div><div class="card-body">'+body+'</div></section></div>');
}
function metricEditor(){return metricEdits.map((m,i)=>'<div class="metric-edit"><input class="metric-name" name="label'+i+'" placeholder="Tên điều kiện" value="'+esc(m.label)+'" required><select name="kind'+i+'">'+options([['count','Số lượng'],['percent','Tỷ lệ'],['money','Kinh phí'],['milestone','Mốc'],['unknown','Khác']],m.kind)+'</select><select name="op'+i+'">'+options([['gte','≥'],['gt','>'],['lte','≤'],['lt','<'],['eq','=']],m.op)+'</select><input name="target'+i+'" type="number" min="0" step="any" placeholder="Mục tiêu" value="'+esc(m.target??'')+'"><input name="unit'+i+'" placeholder="Đơn vị tính" value="'+esc(m.unit||'')+'"></div>').join('');}
function readMetrics(form){const d=new FormData(form);return metricEdits.map((m,i)=>({label:String(d.get('label'+i)||'').trim(),kind:d.get('kind'+i),op:d.get('op'+i),target:d.get('target'+i)===''?null:Number(d.get('target'+i)),unit:String(d.get('unit'+i)||'')}));}
let toastTimer;function toast(msg){$('#toast').innerHTML='<div class="toast">'+esc(msg)+'</div>';clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').innerHTML='',3500);}
const pendingReports=new WeakMap();
let evidencePage=null;
async function showEvidenceManifest(after=''){
 evidencePage=await api('backup/evidence'+(after?'?after='+encodeURIComponent(after):''));
 const d=evidencePage,el=$('#evidence-manifest');if(!el)return;
 el.innerHTML='<p class="inline-note">'+d.total+' file · '+num(d.bytes/1048576)+' MiB · '+d.pending+' file chưa gắn báo cáo. Trang hiện tại: '+d.files.length+' file.</p>'+btn('Tải manifest JSON của trang','manifest-download','download')+
 d.files.map(f=>'<div class="admin-row"><div class="unit-text" style="overflow-wrap:anywhere"><b>'+esc(f.name)+'</b><br><small>'+esc(f.year+' · '+f.code)+' · '+num(f.size/1024)+' KiB</small></div>'+btn('Tải bản đối chiếu','evidence-archive-download','download','data-id="'+esc(f.id)+'"')+'</div>').join('')+
 (d.next?btn('Trang tiếp','evidence-manifest-next','chevron'):'<p class="inline-note">Trang cuối. Lưu các file cùng manifest, chạy công cụ xác minh ngoại tuyến trước khi coi là sao lưu hoàn tất.</p>');
}
async function copyEvidence(){
 if(actor?.role!=='owner')throw Error('Chỉ Owner được sao lưu.');
 const owner=actor.id;
 const root=await window.showDirectoryPicker({mode:'readwrite'});
 const folder=await root.getDirectoryHandle('IFS-'+crypto.randomUUID(),{create:true});
 const status=$('#copy-status');
 const write=async(name,data)=>{
  const h=await folder.getFileHandle(name,{create:true}),out=await h.createWritable();
  await out.write(data);await out.close();return h.getFile();
 };
 const pages=[],seen=new Map();let next=null,total=null,bytes=0;
 do{
  if(actor?.id!==owner)throw Error('Phiên đã thay đổi.');
  const d=await api('backup/evidence'+(next?'?after='+encodeURIComponent(next):''));
  total??=d.total;
  if(total!==d.total)throw Error('Danh sách đã đổi, hãy tạo bản sao mới.');
  for(const f of d.files){
   if(actor?.id!==owner||seen.has(f.id))throw Error('Phiên hoặc danh sách đã thay đổi.');
   status.textContent='Đang sao lưu '+(seen.size+1)+' / '+total;
   const r=await fetch('/api/evidence/'+encodeURIComponent(f.id),{cache:'no-store',headers:{'X-IFS-Actor':owner}});
   if(!r.ok)throw Error('Không thể lấy file '+f.name);
   const stored=await write(f.filename,await r.blob());
   const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',await stored.arrayBuffer()));
   if(stored.size!==f.size||btoa(String.fromCharCode(...hash)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'')!==f.sha256)throw Error('Sai nội dung file đã lưu.');
   seen.set(f.id,f.sha256);bytes+=stored.size;
  }
  const name='IFS-evidence-'+(next||'first')+'.json';
  await write(name,JSON.stringify(d,null,2));pages.push(name);next=d.next;
 }while(next);
 const final=await api('backup/evidence');
 if(final.total!==total||seen.size!==total||final.bytes!==bytes)throw Error('Danh sách đã thay đổi, hãy sao lưu lại.');
 status.textContent='Đang kiểm tra dữ liệu và liên kết minh chứng…';
 const snapshot=await api('backup/offline',{});
 if(actor?.id!==owner||snapshot.files.length!==seen.size||snapshot.files.some(([id,hash])=>seen.get(id)!==hash))throw Error('Minh chứng đã thay đổi trong khi sao lưu.');
 const stored=await write('data.ifsbak',snapshot.payload);
 if(await stored.text()!==snapshot.payload)throw Error('Không đọc lại được dữ liệu đã ghi.');
 const database={filename:'data.ifsbak',revision:snapshot.revision,sha256:snapshot.sha256};
 await write('complete.json',JSON.stringify({format:2,database,total,bytes,pages},null,2));
 status.textContent='Đã lưu dữ liệu mã hóa và đọc lại '+total+' minh chứng, đối chiếu SHA-256 thành công.';
}
async function downloadFile(id,archive=false){
 const r=await fetch('/api/evidence/'+encodeURIComponent(id),{credentials:'same-origin',cache:'no-store',headers:{'X-IFS-Actor':actor.id}});
 if(!r.ok){let msg='Không tải được tệp';try{msg=(await r.json()).error||msg;}catch{}throw Error(msg);}
 const item=s.reports.flatMap(r=>r.files).find(f=>f.id===id);
 download(await r.blob(),archive?id+'.bin':item?.name||'minh-chung');
}
function download(blob,name){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),5000);}

function exportReport(excel=false){const items=page==='list'?filtered(allItems()):allItems();const rows=[['Năm','Mã KPI','Đơn vị','Chỉ tiêu','Mục tiêu','Hiện tại','Tiến độ (%)','Trạng thái','Theo kết quả báo cáo','Yêu cầu bổ sung chưa đóng','Lần cập nhật','Minh chứng'],...items.map(k=>{const p=M.assess(s,k);return [k.year,k.code,unit(k.unitId).name,k.title,k.metrics.map(m=>m.label+': '+fmtTarget(m)).join('; '),k.metrics.map((m,i)=>m.label+': '+metricValue(m,p.report?.values[i])).join('; '),p.percent===null?'':Math.round(p.percent*100)/100,M.statuses[p.status],p.complete?'Đạt':p.report?'Chưa đủ':'Chưa cập nhật',M.reviews(s,k).filter(r=>r.type==='request'&&r.status!=='resolved').length,s.reports.filter(r=>r.kpiId===k.id).length,M.canSeeEvidence(actor,k)?s.reports.filter(r=>r.kpiId===k.id).reduce((n,r)=>n+r.files.length,0):'Giới hạn quyền xem'];})];if(excel)return managementExport(items,rows);download(new Blob([M.encodeCsv(rows)],{type:'text/csv;charset=utf-8'}),'IFS-KPI-'+year+'.csv');}
document.addEventListener('click',async e=>{
 if(sendingReport){e.preventDefault();toast('Đang gửi báo cáo. Vui lòng chờ.');return;}
 const menu=$('.sidebar.open');
 if(menu&&!e.target.closest('.sidebar,.mobile-toggle')){menu.classList.remove('open');$('.mobile-toggle')?.setAttribute('aria-expanded','false');if(!e.target.closest('[data-action]'))return;}
 const b=e.target.closest('[data-action]');if(!b)return;const a=b.dataset.action;if(a==='backdrop'&&e.target!==b)return;interactionBusy++;
 if(b.tagName==='BUTTON'&&b.type==='submit'&&b.closest('form'))e.preventDefault();
 try{
 if(['close','backdrop','tab','edit-kpi','archive-kpi','details'].includes(a)&&!leaveDraft())return;
 switch(a){
 case 'discard-draft':if(confirm('Xóa bản nháp và bỏ tệp đang chọn?')){sessionStorage.removeItem($('#report-form').dataset.key);renderDrawer();}break;
 case 'use-session':await api('switch',{id:b.dataset.id});clearSessionView();await start();break;
 case 'forget-sessions':await api('forget',{});await api('logout',{});clearSessionView();await start();break;
 case 'forget-name':{
  $('#login-names').innerHTML='';
  if(!savedName(''))toast('Không thể truy cập bộ nhớ trình duyệt.');
  $('#login-user').value='';$('#login-pass').value='';$('#remember-name').checked=false;$('#keep-session').checked=false;b.hidden=true;$('#login-user').focus();break;}
 case 'show-pass':{
  const field=$('#login-pass'),show=field.type==='password';
  field.type=show?'text':'password';b.textContent=show?'Ẩn':'Hiện';b.setAttribute('aria-pressed',String(show));b.setAttribute('aria-label',b.textContent+' mật khẩu');break;}
 case 'install':{const event=installEvent;installEvent=null;enableInstall();if(event)await event.prompt();break;}
 case 'initialize': b.disabled=true;await api('init',{});await start();break;
 case 'activate': b.disabled=true;await api('activate',{});await start();break;
 case 'reload': await start();break;
 case 'sync':await syncState(true);break;
 case 'bulk-copy':{b.disabled=true;try{await copyEvidence();}catch(e){const out=$('#copy-status');if(out)out.textContent='Chưa hoàn tất bản sao. '+e.message;}finally{b.disabled=false;}break;}
 case 'evidence-manifest':await showEvidenceManifest();break;
 case 'evidence-manifest-next':if(evidencePage?.next)await showEvidenceManifest(evidencePage.next);break;
 case 'manifest-download':if(actor?.role==='owner'&&evidencePage){const d=evidencePage;download(new Blob([JSON.stringify(d,null,2)],{type:'application/json'}),'IFS-evidence-'+(d.after||'first')+'.json');}break;
 case 'evidence-archive-download':b.disabled=true;try{await downloadFile(b.dataset.id,true);toast('Nội dung đã đối chiếu SHA-256; hãy lưu vào kho độc lập.');}finally{b.disabled=false;}break;
 case 'target-template':{if(!M.canManageCatalog(actor))throw Error('Không có quyền');const yr=Number($('#target-year').value);if(yr<=2027)throw Error('Chỉ xuất mẫu năm mới.');download(new Blob([M.targetTemplate(s.kpis.filter(k=>k.year===yr&&k.active))],{type:'text/csv;charset=utf-8'}),'IFS-muc-tieu-'+yr+'.csv');break;}
 case 'target-apply':{const p=targetPreview;if(!p||p.actorId!==actor.id||!M.canManageCatalog(actor))throw Error('Hãy xem trước lại.');b.disabled=true;await mutate('import-targets',p);targetPreview=null;await persist('Đã nhập mục tiêu năm mới');break;}
 case 'qa-run':{
  b.disabled=true;
  const out=$('#qa-result');
  try{
   out.textContent='Đang thử 12 phiên độc lập…';
   const {run}=await api('qa',{step:'start'});
   const calls=await Promise.allSettled(Array.from({length:12},(_,index)=>api('qa',{step:'send',run,index})));
   const r=await api('qa',{step:'finish',run});
   const n=calls.filter(x=>x.value?.conflict).length;
   const error=calls.find(x=>x.status==='rejected');
   const pass=!error&&r.saved===3&&r.distinct===3&&r.sessions===12&&n===9;
   out.textContent=(pass?'Đạt':'Chưa đạt')+' · '+r.sessions+' phiên · '+r.saved+' báo cáo · '+r.distinct+' tài khoản ghi · '+n+' xung đột được chặn. Đã dọn dữ liệu thử.'+(error?' '+error.reason.message:'');
  }finally{b.disabled=false;}break;
 }
 case 'backup-drill':{
  b.disabled=true;
  try{
   const out=$('#backup-result'),id=b.dataset.id;
   let offset=0,digest,tables;
   try{
    out.textContent='Đang khôi phục vào bảng thử…';
    for(;;){
     const d=await api('backup/drill',{id,offset,digest});
     if(!offset){digest=d.digest;tables=d.verifiedTables;}
     if(!digest||digest!==d.digest||!tables)throw Error('Không xác nhận được bản sao.');
     offset+=d.checked;
     out.textContent='Đã đối chiếu '+offset+'/'+d.summary.evidence+' tệp Drive…';
     if(d.next===null){
      if(offset!==d.summary.evidence)throw Error('Thiếu tệp kiểm tra.');
      out.innerHTML=backupSummary(d)+'<p>Diễn tập thành công · '+tables+' bảng khớp từng trường. Đã dọn bản thử. SHA-256 khớp '+offset+'/'+d.summary.evidence+' tệp Drive.</p>';break;
     }
     if(!d.checked||d.next!==offset)throw Error('Thứ tự kiểm tra không hợp lệ.');
    }
   }catch(err){out.textContent='Chưa hoàn tất. Đã kiểm tra '+offset+' tệp. '+err.message;throw err;}
  }finally{b.disabled=false;}break;
 }
 case 'backup-create':{b.disabled=true;try{const d=await api('backup/create',{});await loadState();const out=$('#backup-result');if(out)out.innerHTML=backupSummary(d);await refreshBackups();toast('Đã lưu và đối chiếu bản sao mã hóa trên Drive');}finally{b.disabled=false;}break;}
 case 'backup-list':{b.disabled=true;try{await refreshBackups();}finally{b.disabled=false;}break;}
 case 'backup-verify':{b.disabled=true;try{const d=await api('backup/verify',{id:b.dataset.id});$('#backup-result').innerHTML=backupSummary(d);toast('Bản sao hợp lệ, giải mã và đối chiếu thành công');}finally{b.disabled=false;}break;}
 case 'backup-download':{b.disabled=true;try{if(actor.authKind==='local'){const file=await api('backup/file',{id:b.dataset.id});download(new Blob([file.text],{type:'application/octet-stream'}),file.name);break;}const r=await fetch('/api/backup/download/'+encodeURIComponent(b.dataset.id),{credentials:'same-origin',cache:'no-store',headers:{'X-IFS-Actor':actor.id}});if(!r.ok)throw Error('Không tải được bản sao');const name=r.headers.get('Content-Disposition')?.split("''")[1];download(await r.blob(),name?decodeURIComponent(name):'IFS-KPI.ifsbak');}finally{b.disabled=false;}break;}

 case 'logout':await api('logout',{});
 case 'switch-local':clearSessionView();unitFilter='';gate(a==='logout'?'Đã đăng xuất':'Đổi tài khoản','Sử dụng tên đăng nhập và mật khẩu để vào hệ thống.',loginForm);break;
 case 'copy-credential':{if(modal?.type!=='credential')break;await navigator.clipboard.writeText('Tên đăng nhập: '+modal.credential.username+'\nMật khẩu: '+modal.credential.password+(modal.credential.code?'\nMã truy cập: '+modal.credential.code:''));toast('Đã sao chép thông tin');break;}
 case 'today-log':case 'filter-log':case 'reset-log':case 'history-page':case 'history-back':{
  const today=new Date(Date.now()+7*3600000).toISOString().slice(0,10);
  const filters=a==='today-log'?{from:today,to:today}:a==='filter-log'?Object.fromEntries([...document.querySelectorAll('#log-filters [name]')].map(x=>[x.name,x.value])):a==='reset-log'?{}:logFilter;
  const current=s;
  const prev=[...(s.history?.prev||[])];
  const before=a==='history-back'?prev.pop():b.dataset.before;
  if(a==='history-page'&&before)prev.push(s.history?.before||'');
  const history=await api('audit?'+new URLSearchParams({...filters,before:before||''}));
  if(s!==current||actor?.role!=='owner')break;
  logFilter=filters;
  s.history={...history,before,prev:before?prev:[]};render();break;}
 case 'enroll':case 'change-password':$('.sidebar.open')?.classList.remove('open');$('.mobile-toggle')?.setAttribute('aria-expanded','false');modal={type:a};renderModal();break;
 case 'archive-account':{
  const user=s.accounts.find(x=>x.id===b.dataset.id);
  if(user&&confirm('Xóa tài khoản '+(user.username||user.email)+'? Mọi phiên bị thu hồi. Giữ lịch sử và dành riêng tên đăng nhập này.')){
   await mutate(a,{id:user.id});await persist('Đã xóa tài khoản và giữ lịch sử');
  }break;}
 case 'reset-password':{const account=s.accounts.find(x=>x.id===b.dataset.id);if(!account||!M.isAdmin(actor)||account.role==='owner'||account.id===actor.id||(account.role==='dev'&&actor.role!=='owner'))throw Error('Không có quyền');modal={type:'reset-password',account};renderModal();break;}
 case 'drive-start':{b.disabled=true;const d=await api('drive/start',{});if(!d.url.startsWith('https://accounts.google.com/'))throw Error('URL cấp quyền không hợp lệ');location.assign(d.url);break;}
 case 'drive-health':{b.disabled=true;try{const d=await api('drive/health',{});const q=d.storageQuota,fmt=v=>v===undefined?'Không công bố':num(Number(v)/1024**3)+' GiB';$('#drive-health').innerHTML='<div class="alert" style="margin-top:14px">Kết nối thành công: '+esc(d.email)+'<br>Đã dùng: '+esc(fmt(q.usage))+' · Giới hạn: '+esc(fmt(q.limit))+'</div>';}finally{b.disabled=false;}break;}
 case 'mobile':b.setAttribute('aria-expanded',String($('.sidebar').classList.toggle('open')));break;
 case 'meeting21':
  if(actor.role==='unit')break;
  view21.meeting=true;render();window.scrollTo(0,0);
  if(app.requestFullscreen)try{await app.requestFullscreen();}catch{}
  break;
 case 'exit21':exitMeeting();break;
 case 'board-open':
  view21.drill=true;page='list';unitFilter=b.dataset.unit||'';statusFilter=b.dataset.filter||'';query='';render();window.scrollTo(0,0);break;
 case 'board-resume':
  if(!view21.saved)break;
  ({unitFilter,statusFilter,query}=view21.saved);view21.drill=true;page='list';render();window.scrollTo(0,0);break;
 case 'board-back':
  view21.saved={unitFilter,statusFilter,query};
  view21.drill=false;page='dashboard';unitFilter=statusFilter=query='';render();window.scrollTo(0,0);break;
 case 'nav':if(view21.drill)view21.saved={unitFilter,statusFilter,query};view21.drill=false;page=b.dataset.page;unitFilter='';query='';statusFilter='';selected=null;modal=null;render();break;
 case 'unit':view21.drill=false;page='list';unitFilter=b.dataset.unit;query='';statusFilter='';render();break;
 case 'details':selected=b.dataset.id;tab=b.dataset.tab||'overview';modal=null;renderDrawer();
  if(b.dataset.edit)$('#report-form')?.scrollIntoView({block:'start'});break;
 case 'tab':tab=b.dataset.tab;renderDrawer();break;
 case 'backdrop':case 'close':selected=null;modal=null;overlay.innerHTML='';refreshDraftBadges();break;
 case 'close-modal':modal=null;overlay.innerHTML='';if(selected)renderDrawer();break;
 case 'excel':exportReport(true);break;
 case 'export':exportReport();toast('Đã xuất báo cáo CSV mở được bằng Excel');break;
 case 'qa-large':case 'qa-oversize':{const k=s.kpis.find(k=>k.id===selected);if(!isQA(k)||!s.drive.connected)throw Error('Chỉ dùng cho KPI kiểm thử.');const big=a==='qa-large',dt=new DataTransfer();dt.items.add(new File([qaLargeBytes(big?QA_LARGE_SIZE:21*1024*1024)],big?QA_LARGE_NAME:'ifs-qa-over-limit.bin',{type:'application/octet-stream'}));const f=$('#files');f.files=dt.files;f.dispatchEvent(new Event('change',{bubbles:true}));break;}
 case 'qa-verify-large':{const k=s.kpis.find(k=>k.id===selected);if(!isQA(k))throw Error('Chỉ dùng cho KPI kiểm thử.');const file=s.reports.filter(r=>r.kpiId===k.id).flatMap(r=>r.files).reverse().find(f=>f.name===QA_LARGE_NAME);if(!file)throw Error('Thiếu tệp QA lớn.');b.disabled=true;try{const r=await fetch('/api/evidence/'+encodeURIComponent(file.id),{credentials:'same-origin',cache:'no-store'});if(!r.ok)throw Error('Không tải lại được tệp QA lớn.');const bytes=new Uint8Array(await r.arrayBuffer());if(bytes.length!==QA_LARGE_SIZE||bytes.some((v,i)=>v!==i%256))throw Error('Nội dung tệp QA không khớp.');toast('Đã đối chiếu tệp QA 19 MB: kích thước và toàn bộ nội dung khớp.');}finally{b.disabled=false;}break;}
 case 'qa-files':{const k=s.kpis.find(k=>k.id===selected);if(!isQA(k)||!s.drive.connected)throw Error('Chỉ dùng cho KPI kiểm thử.');const dt=new DataTransfer();for(const q of qaFiles)dt.items.add(new File([q.content],q.name,{type:q.type}));const f=$('#files');f.files=dt.files;f.dispatchEvent(new Event('change',{bubbles:true}));break;}
 case 'qa-verify':{const k=s.kpis.find(k=>k.id===selected);if(!isQA(k))throw Error('Chỉ dùng cho KPI kiểm thử.');const report=s.reports.filter(r=>r.kpiId===k.id).reverse().find(r=>qaFiles.every(q=>r.files.some(f=>f.name===q.name)));if(!report)throw Error('Thiếu tệp QA.');for(const q of qaFiles){const file=report.files.find(f=>f.name===q.name);const r=await fetch('/api/evidence/'+encodeURIComponent(file.id),{credentials:'same-origin',cache:'no-store'});if(!r.ok||await r.text()!==q.content)throw Error('Nội dung tệp không khớp: '+q.name);}toast('Đã đối chiếu 2/2 tệp QA: nội dung khớp hoàn toàn.');break;}
 case 'download-file':{let k=s.kpis.find(k=>k.id===selected);if(!k||!M.canSeeEvidence(actor,k)||!s.reports.filter(r=>r.kpiId===k.id).some(r=>r.files.some(f=>f.id===b.dataset.id)))throw Error('Không có quyền xem tệp');await downloadFile(b.dataset.id);break;}
 case 'resolve':{await mutate('resolve',{kpiId:selected,id:b.dataset.id});await persist('Đã đóng yêu cầu bổ sung');break;}
 case 'new-kpi':case 'edit-kpi':{if(!M.canManageCatalog(actor)||s.years[year].locked)throw Error('Năm đã khóa hoặc không có quyền');const k=a==='edit-kpi'?s.kpis.find(k=>k.id===selected):null;modal={type:'kpi',k};metricEdits=k?structuredClone(k.metrics):[{label:'Kết quả thực hiện',kind:'count',op:'gte',target:null,unit:''}];overlay.innerHTML='';if(selected)renderDrawer();else renderModal();break;}
 case 'add-metric':{const f=$('#kpi-form');metricEdits=readMetrics(f);modal.title=f.querySelector('[name="title"]').value;if(modal.k&&s.reports.some(r=>r.kpiId===modal.k.id))throw Error('KPI đã có báo cáo, không thể thêm điều kiện');metricEdits.push({label:'',kind:'count',op:'gte',target:null,unit:''});$('#metrics-editor').innerHTML=metricEditor();break;}
 case 'archive-kpi':{const k=s.kpis.find(k=>k.id===selected);if(!k||!M.canManageCatalog(actor)||s.years[k.year].locked)throw Error('Không có quyền');modal={type:'archive',k};renderDrawer();break;}
 case 'confirm-archive':{const k=modal?.k;if(modal?.type!=='archive'||!k||!M.canManageCatalog(actor)||selected!==k.id)throw Error('Không có quyền');b.disabled=true;await mutate('archive-kpi',{id:k.id});modal=null;await persist('Đã cập nhật trạng thái KPI');break;}
 case 'clone':case 'account':if(!M.isAdmin(actor))throw Error('Không có quyền');modal={type:a};renderModal();break;
 case 'lock-year':{const y=Number(b.dataset.year);if(confirm((s.years[y].locked?'Mở khóa ':'Khóa ')+'năm '+y+'?')){await mutate('lock-year',{year:y});await persist('Đã cập nhật năm');}break;}
 case 'toggle-account':{await mutate('toggle-account',{id:b.dataset.id});await persist('Đã cập nhật tài khoản');break;}
 case 'reset':break;
 }
 }catch(err){b.disabled=false;toast(err.message||'Có lỗi xảy ra');}finally{interactionBusy--;}
});
document.addEventListener('change',e=>{
 const v=e.target.value;
 if(e.target.closest('#target-import-form')){targetPreview=null;const el=$('#target-preview');if(el)el.innerHTML='';}
 if(e.target.id==='sort21'){view21.asc=v==='asc';render();}
 if(e.target.id==='period21'){view21.step=Number(v);render();}
 if(e.target.id==='year'){resetOverview();if(page==='list')page='dashboard';year=Number(v);selected=null;modal=null;render();}
 if(e.target.id==='unit-filter'){unitFilter=v;render();}
 if(e.target.id==='status-filter'){statusFilter=v;render();}
 if(e.target.id==='files')$('#file-chips').innerHTML=[...e.target.files].map(f=>'<span class="file-chip">'+esc(f.name)+' · '+num(f.size/1024)+' KB</span>').join('');
});
document.addEventListener('change',e=>{
 if(e.target.name==='role'&&e.target.form?.id==='account-form'){
  const field=e.target.form.elements.unit;
  field.disabled=e.target.value!=='unit';field.closest('.form-field').hidden=field.disabled;
 }
});
document.addEventListener('input',e=>{if(e.target.closest('#log-filters'))e.target.dataset.dirty='1';if(e.target.id==='query'){query=e.target.value;const all=M.canManageCatalog(actor)&&!view21.drill?s.kpis.filter(k=>k.year===year):allItems(),shown=filtered(all);if($('#scope21'))$('#scope21').textContent=shown.length+' KPI trong phạm vi lọc';$('#list-results').innerHTML=table(shown)+'<div class="foot">Hiển thị '+shown.length+' / '+all.length+' hạng mục</div>';}});
document.addEventListener('submit',async e=>{
 e.preventDefault();if(sendingReport||e.target.dataset.stale)return;const f=e.target,d=new FormData(f);interactionBusy++;try{
  const submit=f.querySelector('[type="submit"]');if(submit)submit.disabled=true;
  if(f.id==='restore-form'){await api('backup/restore',d);await start();toast('Đã khôi phục từ bản sao mã hóa');return;}
  if(f.id==='login-form'){try{
   const remember=$('#remember-name').checked;
   $('#login-pass').type='password';
   const toggle=$('[data-action="show-pass"]');toggle.textContent='Hiện';toggle.setAttribute('aria-label','Hiện mật khẩu');toggle.setAttribute('aria-pressed','false');
   await api('login',{username:d.get('username'),password:d.get('password'),code:d.get('code'),keepSession:longSessions&&$('#keep-session').checked});
   if(remember&&!savedName(d.get('username')))toast('Bộ nhớ trình duyệt không khả dụng.');
   clearDrafts();modal=null;selected=null;page='dashboard';unitFilter='';await start();}catch(err){$('#login-error').textContent=err.message;if(submit)submit.disabled=false;}return;}
  if(f.id==='target-import-form'){
   targetPreview=null;const out=$('#target-preview');if(out)out.innerHTML='';const file=d.get('file'),yr=Number(d.get('year')),reason=String(d.get('reason')).trim();if(!reason||!(file instanceof File)||file.size>200000)throw Error('Cần lý do và file CSV tối đa 200 KB.');
   previewTargets(yr,M.parseTargetCsv(await file.text(),yr),reason);if(submit)submit.disabled=false;return;
  }
  if(f.id==='report-form'){
   const k=s.kpis.find(k=>k.id===selected);if(!M.canReport(actor,k,s))throw Error('Không có quyền cập nhật');
   const values=k.metrics.map((m,i)=>d.get('m'+i)===''?null:Number(d.get('m'+i)));
   M.validateValues(k,values);const files=[...f.querySelector('[name=files]').files];
   if(files.length>10||files.some(f=>f.size>20*1024*1024||f.size===0))throw Error('Tối đa 10 tệp, mỗi tệp từ 1 byte đến 20 MB.');
   if(files.length&&!s.drive.connected)throw Error('Cần kết nối Drive trước khi nộp tệp.');
   if(!values.some(M.isKnown)&&!String(d.get('notes')).trim()&&!files.length)throw Error('Nhập kết quả hoặc minh chứng');
   if(navigator.onLine===false)throw Error(offlineWarning);
   sendingReport=true;f.setAttribute('aria-busy','true');$('#upload-progress').classList.remove('error');
   for(const el of f.querySelectorAll('input,select,textarea'))el.disabled=true;
   const sig=JSON.stringify(files.map(f=>[f.name,f.size,f.lastModified]));let pending=pendingReports.get(f);
   if(!pending||pending.sig!==sig||files.some((file,i)=>file!==pending.files[i])){pending={id:M.uid(),sig,files,confirmed:0,ids:files.map(()=>M.uid())};pendingReports.set(f,pending);}
   for(let i=pending.confirmed;i<files.length;i++){
    $('#upload-progress').textContent='Đang gửi minh chứng '+(i+1)+'/'+files.length+' đến Drive…';
    const form=new FormData();form.append('id',pending.ids[i]);form.append('reportId',pending.id);form.append('kpiId',k.id);form.append('file',files[i]);await api('upload',form);pending.confirmed=i+1;
   }
   $('#upload-progress').textContent='Đang lưu báo cáo trên máy chủ…';
   await mutate('report',{id:pending.id,kpiId:k.id,values,notes:String(d.get('notes')),date:String(d.get('date')),fileIds:pending.ids,lastReportId:M.latest(s,k)?.id??null});
   try{sessionStorage.removeItem(f.dataset.key)}catch{}
   tab='history';await persist('Đã lưu lần cập nhật và minh chứng');
  }else if(f.id==='review-form'){await mutate('review',{id:M.uid(),kpiId:selected,type:d.get('type'),message:String(d.get('message'))});tab='reviews';await persist('Đã gửi trao đổi');}
  else if(f.id==='kpi-form'){
   const k=modal.k;await mutate('save-kpi',{id:k?.id,year,unitId:k?.unitId||d.get('unit'),title:String(d.get('title')).trim(),metrics:readMetrics(f)});modal=null;await persist('Đã lưu KPI');
  }else if(f.id==='clone-form'){await mutate('clone-year',{from:Number(d.get('from')),to:Number(d.get('to'))});year=Number(d.get('to'));modal=null;await persist('Đã tạo bộ KPI năm '+year);}
  else if(f.id==='enroll-form'){
   const password=passwordFrom(d);if(!password)throw Error('Hãy nhập mật khẩu riêng.');
   await mutate('enroll-password',{password});f.reset();modal=null;
   if(location.hash==='#password')history.replaceState(null,'',location.pathname);
   await persist('Đã lưu mật khẩu. Dùng email và mật khẩu vừa đặt tại trang đăng nhập chung.');
  }
  else if(f.id==='change-form'){
   await mutate('change-password',{current:d.get('current'),password:passwordFrom(d)});
   await api('logout',{}).catch(()=>{});clearDrafts();clearSessionView();gate('Đã đổi mật khẩu','Đăng nhập lại bằng mật khẩu mới.',loginForm);
  }
  else if(f.id==='account-form'){const result=await mutate('create-account',{username:d.get('username'),role:d.get('role'),name:d.get('name'),unitId:d.get('unit')});modal={type:'credential',credential:result.credential};overlay.innerHTML='';await persist('Đã cấp tài khoản');}
  else if(f.id==='reset-password-form'){const result=await mutate('reset-password',{id:modal.account.id});modal={type:'credential',credential:result.credential};overlay.innerHTML='';await persist('Đã đặt lại mật khẩu');}
  else if(f.id==='drive-form'){await api('drive/config',{clientId:d.get('clientId'),clientSecret:d.get('clientSecret')});f.reset();await persist('Đã lưu thông tin OAuth bảo mật');}
 }catch(err){
  if(f.id==='report-form'){
   const status=f.querySelector('#upload-progress');
   status.classList.add('error');
   status.textContent=err instanceof TypeError||navigator.onLine===false?'Chưa xác nhận lưu. Giữ trang mở, kiểm tra kết nối và lịch sử trước khi thử lại.':err.message;
  }
  toast(err.message||'Lỗi khi lưu');const submit=f.querySelector('[type="submit"]');if(submit)submit.disabled=false;}finally{
  if(f.id==='report-form'&&sendingReport){
   sendingReport=false;f.removeAttribute('aria-busy');
   for(const el of f.querySelectorAll('input,select,textarea'))el.disabled=el.id==='files'&&!s?.drive?.connected;
  }
  interactionBusy--;}
});
document.addEventListener('keydown',e=>{if(e.key==='Escape'){if(view21.meeting){exitMeeting();return;}if(sendingReport)return;if($('.sidebar.open')){$('.sidebar').classList.remove('open');$('.mobile-toggle')?.setAttribute('aria-expanded','false');return;}if(modal){modal=null;overlay.innerHTML='';if(selected)renderDrawer();}else if(selected&&leaveDraft()){selected=null;overlay.innerHTML='';refreshDraftBadges();}}});
networkStatus();start();
