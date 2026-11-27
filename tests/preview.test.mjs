import test from 'node:test';
import assert from 'node:assert/strict';
import {protectPreview} from '../server/preview-gate.mjs';
const origin='https://preview.example.com',password='test-only-preview-password-12345';
const unlock=(value=password,from=origin)=>new Request(origin+'/preview/unlock',{method:'POST',headers:{origin:from,'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams({password:value})});
test('preview fails closed on missing password and non-HTTPS origin',()=>{
 assert.throws(()=>protectPreview(()=>{}, {origin,password:''}));
 assert.throws(()=>protectPreview(()=>{}, {origin:'http://localhost',password}));
});
test('all application routes are protected; health returns no data',async()=>{
 const gate=protectPreview(()=>new Response('private'),{origin,password});
 for(const path of ['/','/app.js','/api/public','/api/session/demo'])assert.equal((await gate(new Request(origin+path))).status,401);
 assert.equal(await(await gate(new Request(origin+'/health/live'))).text(),'ok');
 assert.equal((await gate(unlock('wrong'))).status,401);
 assert.equal((await gate(unlock(password,'https://attacker.example'))).status,403);
});
test('unlock issues secure cookie, preserves bearer auth, expires and blocks Wix launch',async()=>{
 let now=100;const gate=protectPreview(r=>new Response(r.headers.get('authorization')),{origin,password,clock:()=>now});
 const response=await gate(unlock());assert.equal(response.status,303);
 const cookie=response.headers.get('set-cookie');assert.match(cookie,/Secure; HttpOnly; SameSite=Strict; Path=\//);
 const req=path=>new Request(origin+path,{headers:{cookie:cookie.split(';')[0],authorization:'Bearer app-session'}});
 assert.equal(await(await gate(req('/api/me'))).text(),'Bearer app-session');
 assert.equal((await gate(req('/api/wix/launch'))).status,404);
 now+=8*60*60*1000;assert.equal((await gate(req('/api/me'))).status,401);
});
test('password attempts are rate limited',async()=>{
 const gate=protectPreview(()=>new Response('ok'),{origin,password});
 for(let i=0;i<10;i++)assert.equal((await gate(unlock('wrong'),{ip:'test'})).status,401);
 assert.equal((await gate(unlock(),{ip:'test'})).status,429);
});
