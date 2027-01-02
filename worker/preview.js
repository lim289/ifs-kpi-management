// Read-only demonstration. No identity, storage, or network bindings used.
export default {async fetch(request){
 const {pathname}=new URL(request.url)
 const headers={'Cache-Control':'no-store','X-Robots-Tag':'noindex, nofollow','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors https://dash.cloudflare.com; form-action 'none'; base-uri 'none'"}
 if(request.method!=='GET')return new Response(null,{status:405,headers})
 if(pathname==='/api/session')return Response.json({authorized:true,initialized:true},{headers})
 if(pathname==='/api/revision')return Response.json({revision:1,actorId:'preview',asOf:'2027-01-16T15:00:00+07:00'},{headers})
 const key=pathname==='/'?'/index.html':pathname
 if(!Object.hasOwn(files,key))return new Response(null,{status:404,headers})
 const [type,data]=files[key]
 const bytes=Uint8Array.from(atob(data),c=>c.charCodeAt(0))
 const stream=new Response(bytes).body.pipeThrough(new DecompressionStream('gzip'))
 return new Response(stream,{headers:{...headers,'Content-Type':type}})
}}
