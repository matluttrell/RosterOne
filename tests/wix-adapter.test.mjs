import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {openDatabase,seedDemo} from '../server/database.mjs';
import {LeagueService} from '../server/service.mjs';
import {createHandler} from '../server/http.mjs';

function fixture(t,{member={_id:'verified-wix-member',status:'APPROVED'},origin='https://pilot.example.test'}={}){
 const db=openDatabase();seedDemo(db);t.after(()=>db.close());const key='test-secret-not-for-use-'.repeat(3);
 const service=new LeagueService(db,{bridgeKey:key});const handle=createHandler(service,{origin});
 let permitted;const calls=[];
 const context=vm.createContext({URL,Permissions:{SiteMember:'SiteMember'},webMethod:(permission,fn)=>{permitted=permission;return fn;},currentMember:{getMember:async()=>member},secrets:{getSecretValue:async name=>({value:name==='ROSTERONE_ORIGIN'?origin:key})},auth:{elevate:fn=>fn},fetch:async(url,options)=>{calls.push({url,options});return handle(new Request(url,options));}});
 let code=readFileSync(new URL('../wix/rosterone.web.js',import.meta.url),'utf8');code=code.replace(/^import .*;\r?\n/gm,'').replace('export const launchRosterOne','globalThis.launchRosterOne');vm.runInContext(code,context);
 return {service,launch:context.launchRosterOne,permission:()=>permitted,calls,key};
}
test('prepared Wix backend adapter resolves server member identity and returns only a ticket',async t=>{const f=fixture(t);const result=await f.launch({memberId:'attacker',role:'admin'});assert.equal(f.permission(),'SiteMember');assert.deepEqual(Object.keys(result).sort(),['expiresAt','ticket']);assert(!JSON.stringify(result).includes(f.key));const session=f.service.exchange(result.ticket);const user=f.service.authenticate(session.token);assert.equal(user.member_id,'verified-wix-member');assert.equal(user.role,'parent');assert.equal(JSON.parse(f.calls[0].options.body).memberId,'verified-wix-member');});
test('pending Wix member cannot create an app session',async t=>{const f=fixture(t,{member:{_id:'pending-member',status:'PENDING'}});await assert.rejects(()=>f.launch(),/approved RCYL member/);assert.equal(f.calls.length,0);});
test('Wix backend adapter rejects a non-HTTPS or credential-bearing destination',async t=>{const f=fixture(t,{origin:'http://unsafe.example.test'});await assert.rejects(()=>f.launch(),/hosting is not configured/);assert.equal(f.calls.length,0);});
