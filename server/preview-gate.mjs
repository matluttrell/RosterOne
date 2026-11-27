import {createHash,randomBytes,timingSafeEqual} from 'node:crypto';
import {installAssetResponse} from './install-assets.mjs';

export function protectPreview(handle,{password,origin,clock=Date.now}){
 if(typeof password!=='string'||password.length<24)throw Error('PREVIEW_PASSWORD must contain at least 24 characters.');
 const parsed=new URL(origin);
 if(parsed.protocol!=='https:'||parsed.origin!==origin)throw Error('Preview requires an exact HTTPS origin.');
 const digest=value=>createHash('sha256').update(value).digest();
 const expected=digest(password),sessions=new Map(),attempts=new Map();
 const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'same-origin','X-Robots-Tag':'noindex, nofollow','Content-Security-Policy':"default-src 'none'; manifest-src 'self'; img-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'"};
 const page=(status=200)=>new Response('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#10283f"><link rel="manifest" href="/manifest.webmanifest"><link rel="apple-touch-icon" href="/icons/rosterone-180.png"><title>RosterOne private preview</title><h1>RosterOne private preview</h1><p>Fictional data only. Do not enter real family information.</p><form method="post" action="/preview/unlock"><label>Preview password <input name="password" type="password" autocomplete="current-password" required></label> <button>Open preview</button></form></html>',{status,headers:{...headers,'Content-Type':'text/html; charset=utf-8'}});
 return async(request,context={})=>{
  const url=new URL(request.url),now=clock();
  const installAsset=installAssetResponse(request);if(installAsset)return installAsset;
  for(const [key,expiry]of sessions)if(expiry<=now)sessions.delete(key);
  for(const [key,bucket]of attempts)if(bucket.until<=now)attempts.delete(key);
  if(request.method==='GET'&&url.pathname==='/health/live')return new Response('ok',{headers});
  if(request.method==='POST'&&url.pathname==='/preview/unlock'){
   if(request.headers.get('origin')!==origin)return new Response('Invalid origin',{status:403,headers});
   const key=context.ip??'unknown';let bucket=attempts.get(key);
   if(!bucket){if(attempts.size>=10000)return new Response('Try later',{status:503,headers});bucket={count:0,until:now+60000};attempts.set(key,bucket);}
   if(++bucket.count>10)return new Response('Please wait a minute before trying again.',{status:429,headers});
   if(!request.headers.get('content-type')?.startsWith('application/x-www-form-urlencoded'))return new Response('Invalid form',{status:415,headers});
   const raw=await request.text();if(Buffer.byteLength(raw)>4096)return new Response('Form too large',{status:413,headers});
   if(!timingSafeEqual(expected,digest(new URLSearchParams(raw).get('password')??'')))return page(401);
   if(sessions.size>=1000)return new Response('Try later',{status:503,headers});
   const token=randomBytes(32).toString('hex');sessions.set(token,now+8*60*60*1000);
   return new Response(null,{status:303,headers:{...headers,Location:'/', 'Set-Cookie':`__Host-rosterone_preview=${token}; Secure; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800`}});
  }
  const token=request.headers.get('cookie')?.split(';').map(v=>v.trim()).find(v=>v.startsWith('__Host-rosterone_preview='))?.split('=')[1];
  if(!token||!sessions.has(token))return page(401);
  if(url.pathname.startsWith('/api/wix/'))return new Response('Unavailable in preview',{status:404,headers});
  const response=await handle(request,context);
  response.headers.set('X-Robots-Tag','noindex, nofollow');
  return response;
 };
}
