// Bundled with backend, validated seed, schema and static assets.
const site=standalone(app,'rebuild',{sha,random,json,sql,first,tokenRequest});
async function ensureDatabase(env){
 if(!await first(env,"SELECT name FROM sqlite_master WHERE type='table' AND name='ifs_settings'")){
  try{
   await env.DB.batch([...schema.map(q=>env.DB.prepare(q)),sql(env,'INSERT INTO ifs_settings VALUES(1,?)',random())]);
  }catch(e){if(!await first(env,"SELECT name FROM sqlite_master WHERE name='ifs_settings'"))throw e;}
 }
 const keys=await first(env,'SELECT auth FROM ifs_settings WHERE id=1');
 env.LOCAL_AUTH_KEY=keys.auth;
 if(!(await getMeta(env)).initialized){
  try{await setup(env);}catch(e){if(!(await getMeta(env)).initialized)throw e;}
 }
}
async function setup(env){
 await init(env,{email:ownerEmail(env),principal:'internal:'+ownerEmail(env)},seed,env.DEFAULT_ACCOUNT_PASSWORD);
}
export default {
 async fetch(request,bindings){
  const url=new URL(request.url);
  if(url.origin!==settings.SITE_ORIGIN)return json({error:'Sai địa chỉ hệ thống.'},403);
  const env={...settings,DB:bindings.DB};
  try{
   if(!env.DB)return json({error:'Thiếu DB.'},503);
   if(url.pathname.startsWith('/api/')){
    if(!/^\/api\/(session|login|logout|saved|switch|forget|state|revision|mutate|audit|upload|evidence\/[0-9a-f-]+)$/.test(url.pathname))return json({error:'Không hỗ trợ.'},404);
    await ensureDatabase(env);
   }
   return await site.fetch(request,env);
  }catch(e){console.error('IFS database unavailable',e.name);return json({error:'Chưa thể kết nối dữ liệu IFS.'},503);}
 }
};
