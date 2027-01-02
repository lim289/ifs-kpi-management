// This entry point is bundled only by the standalone build. All binding values
// are supplied by the operator, never by the browser or a proxy header.
export function standalone(app, mode, {sha,random,json,sql,first,tokenRequest}) {
 const session='__Host-ifs_owner', flow='__Host-ifs_flow'
 const cookie=(key,value,age)=>key+'='+value+'; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age='+age
 const read=(req,key)=>(req.headers.get('Cookie')||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(key+'='))?.slice(key.length+1)
 const redirect=(url,c)=>new Response(null,{status:303,headers:{Location:url,'Cache-Control':'no-store','Referrer-Policy':'no-referrer','Set-Cookie':c}})
 const deny=()=>json({error:'Không xác minh được quyền quản trị.'},403)
 return {async fetch(req,env){
  const u=new URL(req.url),path=u.pathname
  if(u.origin!==env.SITE_ORIGIN||u.protocol!=='https:'||env.IFS_MODE!==mode||!env.DB)
   return json({error:'Kiểm tra môi trường và địa chỉ triển khai.'},503)
  const h=new Headers(req.headers)
  h.delete('oai-authenticated-user-id')
  h.delete('oai-authenticated-user-email')
  if((mode==='recovery'&&path==='/api/init')||(mode!=='recovery'&&path==='/api/backup/restore'))return deny()
  if(env.IFS_AUTH==='local'){
   if(mode!=='rebuild'||path.startsWith('/api/owner/')||['/api/activate','/api/init'].includes(path))return deny()
   return app.fetch(new Request(req,{headers:h}),env)
  }
  if(!path.startsWith('/api/'))return app.fetch(new Request(req,{headers:h}),env)
  try {
   const owner=env.OWNER_EMAIL?.trim().toLowerCase(),subject=env.OWNER_GOOGLE_SUB
   const principal=env.OWNER_PRINCIPAL
   if(!owner||!subject||!principal||!env.OWNER_CLIENT_ID||!env.OWNER_CLIENT_SECRET)return deny()
   const binding=await sha(JSON.stringify([owner,subject,principal,u.origin,mode]))
   const callback=u.origin+'/api/owner/callback'
   const now=Date.now()
   if(path==='/api/owner/start'&&req.method==='GET'){
    const state=random(),browser=random(),verifier=random()
    await env.DB.batch([
     sql(env,'DELETE FROM independent_auth WHERE expiry<=?',now),
     sql(env,'INSERT INTO independent_auth VALUES(?,?,?,?,?)',await sha(state),'flow',binding,await sha(browser)+'.'+verifier,now+600000)
    ])
    const params=new URLSearchParams({client_id:env.OWNER_CLIENT_ID,redirect_uri:callback,response_type:'code',
     scope:'openid email',prompt:'select_account',state,code_challenge:await sha(verifier),code_challenge_method:'S256'})
    return redirect('https://accounts.google.com/o/oauth2/v2/auth?'+params,cookie(flow,browser,600))
   }
   if(path==='/api/owner/callback'&&req.method==='GET'){
    const state=u.searchParams.get('state'),code=u.searchParams.get('code'),nonce=read(req,flow)
    if(!state||!code||!nonce||code.length>3000)return deny()
    const id=await sha(state)
    const row=await first(env,"SELECT data FROM independent_auth WHERE id=? AND kind='flow' AND binding=? AND expiry>?",id,binding,now)
    if(!row)return deny()
    const [digest,verifier]=row.data.split('.')
    if(digest!==await sha(nonce))return deny()
    if((await sql(env,'DELETE FROM independent_auth WHERE id=?',id).run()).meta.changes!==1)return deny()
    const token=await tokenRequest({client_id:env.OWNER_CLIENT_ID,client_secret:env.OWNER_CLIENT_SECRET,
     redirect_uri:callback,grant_type:'authorization_code',code_verifier:verifier,code})
    const res=await fetch('https://openidconnect.googleapis.com/v1/userinfo',{redirect:'error',headers:{Authorization:'Bearer '+token.access_token}})
    if(!res.ok)return deny()
    const user=await res.json()
    if(user.email_verified!==true||user.sub!==subject||user.email?.toLowerCase()!==owner)return deny()
    const sid=random()
    await sql(env,'INSERT INTO independent_auth VALUES(?,?,?,?,?)',await sha(sid),'session',binding,'',now+3600000).run()
    const result=redirect('/',cookie(session,sid,3600))
    result.headers.append('Set-Cookie',cookie(flow,'',0))
    result.headers.append('Set-Cookie','ifs_session=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0')
    return result
   }
   const sid=read(req,session)

   if(sid&&/^[-_a-zA-Z0-9]{43}$/.test(sid)){
    const id=await sha(sid)
    const active=!!await first(env,"SELECT id FROM independent_auth WHERE id=? AND kind='session' AND binding=? AND expiry>?",id,binding,now)
    if(active){
     h.set('oai-authenticated-user-id',principal)
     h.set('oai-authenticated-user-email',owner)
    }
   }
   const response=await app.fetch(new Request(req,{headers:h}),env)
   if(response.ok&&req.method==='POST'&&['/api/logout','/api/login'].includes(path)&&sid){
    await sql(env,"DELETE FROM independent_auth WHERE id=? AND kind='session'",await sha(sid)).run()
    response.headers.append('Set-Cookie',cookie(session,'',0))
   }
   return response
  }catch{return json({error:'Không thể kiểm tra phiên đăng nhập.'},503)}
 }}
}
