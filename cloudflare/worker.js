// Public, institution-login-only edge. No Owner identity or administrative secrets here.
const assets = new Set(['/', '/index.html', '/styles.css', '/app.js', '/model.js',
  '/app.webmanifest', '/icon-192.png', '/icon-512.png', '/sw.js', '/offline.html'])
const reads = new Set(['/api/session','/api/state','/api/revision'])
const writes = new Set(['/api/login','/api/logout','/api/mutate','/api/upload'])
const failure = (status,error) => Response.json({error},{status,headers:{
  'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex'
}})
const responseHeaders = ['Content-Type','Content-Disposition','Content-Security-Policy',
  'X-IFS-Session-Days','Permissions-Policy','Referrer-Policy','X-Content-Type-Options']

export async function gateway(request,origin,send=fetch){
  const url = new URL(request.url)
  if(!/^https:\/\/[a-z0-9.-]+$/.test(origin)||url.origin===origin)
    return failure(503,'Cổng truy cập chưa được cấu hình.')
  const path = url.pathname
  const post = request.method==='POST'
  const asset = assets.has(path)
  const evidence = /^\/api\/evidence\/[0-9a-f-]{36}$/i.test(path)
  if(path==='/signin-with-chatgpt'&&request.method==='GET')
    return Response.redirect(origin+'/signin-with-chatgpt?return_to=/',302)
  if(post ? !writes.has(path) : !(request.method==='GET'&&(asset||reads.has(path)||evidence)||request.method==='HEAD'&&asset))
    return failure(404,'Đường dẫn không được hỗ trợ.')
  const headers = new Headers()
  if(post){
    if(request.headers.get('Origin')!==url.origin)return failure(403,'Nguồn yêu cầu không hợp lệ.')
    const type=request.headers.get('Content-Type')||''
    const upload=path==='/api/upload'
    if(upload?!/^multipart\/form-data;\s*boundary=/i.test(type):!/^application\/json(?:;|$)/i.test(type))
      return failure(415,'Sai định dạng yêu cầu.')
    if(Number(request.headers.get('Content-Length'))>(upload?20*1024*1024+250000:200000))
      return failure(413,'Kích thước vượt giới hạn.')
    headers.set('Origin',origin)
    headers.set('Content-Type',type)
  }
  if(!asset){
    const token=/(?:^|;\s*)ifs_session=([-_a-zA-Z0-9]{43})(?=;|$)/.exec(request.headers.get('Cookie')||'')
    if(token)headers.set('Cookie','ifs_session='+token[1])
    const actor=request.headers.get('X-IFS-Actor')
    if(actor)headers.set('X-IFS-Actor',actor)
  }
  try{
    const upstream=await send(origin+path,{method:request.method,headers,redirect:'manual',
      ...(post?{body:request.body}:{}),cache:'no-store'})
    if(upstream.status>=300&&upstream.status<400)return failure(502,'Cần kiểm tra địa chỉ máy chủ.')
    const type=upstream.headers.get('Content-Type')||''
    if(!asset&&!/^application\/json\b/i.test(type)&&!(evidence&&/^application\/octet-stream/i.test(type)))
      return failure(502,'Máy chủ chưa trả về dữ liệu hợp lệ.')
    const out=new Headers({'Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow',
      'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'})
    for(const key of responseHeaders)if(upstream.headers.has(key))out.set(key,upstream.headers.get(key))
    if(upstream.ok&&(path==='/api/login'||path==='/api/logout')){
      const cookies=upstream.headers.getSetCookie?.()??[upstream.headers.get('Set-Cookie')||'']
      const token=cookies.map(c=>/^ifs_session=([-_a-zA-Z0-9]{43});/.exec(c)).find(Boolean)
      const login=path==='/api/login'
      const age=token&&/;\s*Max-Age=2592000(?:;|$)/i.test(token.input)?2592000:43200
      if(login&&!token)return failure(502,'Không nhận được phiên đăng nhập.')
      out.set('Set-Cookie','ifs_session='+(login?token[1]:'')+'; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age='+(login?age:0))
    }
    return new Response(upstream.body,{status:upstream.status,headers:out})
  }catch{return failure(502,'Không kết nối được hệ thống. Kiểm tra lịch sử trước khi gửi lại.')}
}
export default {fetch(request,env){return gateway(request,env.IFS_ORIGIN)}}
