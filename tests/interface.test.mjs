import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {openDatabase,seedDemo} from '../server/database.mjs';
import {LeagueService} from '../server/service.mjs';
import {createHandler} from '../server/http.mjs';
import {publishForm,submitForm} from '../server/forms.mjs';

// Controller tests run the actual browser script against the actual API handler.
test('schedule filters switch between upcoming, past and cancelled games',async t=>{
 const {service,context,element,click,settle}=uiFixture(t);await settle();await click({login:'parent'});await click({view:'schedule'});
 assert.match(element('#main').innerHTML,/Bears/);assert.match(element('#main').innerHTML,/Download calendar/);
 await vm.runInContext("schedulePeriod='past'; render()",context);assert.match(element('#main').innerHTML,/No games match/);
 service.run("UPDATE events SET status='cancelled' WHERE id='opening-game'");
 await vm.runInContext("schedulePeriod='all'; scheduleStatus='cancelled'; refresh()",context);assert.match(element('#main').innerHTML,/Cancelled/);
 await vm.runInContext("scheduleStatus='scheduled'; render()",context);assert.match(element('#main').innerHTML,/No games match/);
});
test('forms appear in family actions, render safely and show completed receipts',async t=>{
 const {service,element,click,settle}=uiFixture(t);
 const f=publishForm(service,service.one("SELECT * FROM users WHERE id='admin-demo'"),{title:'Season form',body:'Review <script>bad()</script>',fields:[{label:'Preferred day',required:true}]});
 await settle();await click({login:'parent'});
 assert.match(element('#main').innerHTML,/2 athlete forms need your review/);
 await click({view:'forms'});assert.match(element('#main').innerHTML,/Season form/);assert(!element('#main').innerHTML.includes('<script>bad'));
 await click({action:'form-complete',id:f.id,athlete:'alex'});assert.match(element('#modal-content').innerHTML,/guardian/);
 submitForm(service,service.one("SELECT * FROM users WHERE id='parent-demo'"),{formId:f.id,version:1,athleteId:'alex',signature:'Sample Guardian',certified:true,answers:{q0:'Tuesday'}});
 await click({action:'form-complete',id:f.id,athlete:'alex'});assert.equal(element('#modal-title').textContent,'Your completion receipt');assert.match(element('#modal-content').innerHTML,/Tuesday/);
});
// A small DOM double exercises interactions; this is NOT a layout/browser test.
function uiFixture(t){
 const db=openDatabase();seedDemo(db);t.after(()=>db.close());
 const service=new LeagueService(db,{demo:true});const handler=createHandler(service);
 class Element{constructor(){this.innerHTML='';this.textContent='';this.hidden=false;this.dataset={};this.disabled=false;this.isConnected=true;this.value='';this.events={};}addEventListener(name,fn){this.events[name]=fn;}showModal(){this.open=true;}close(){this.open=false;}closest(){return this;}querySelector(){return null;}}
 const elements=new Map();const element=s=>{if(!elements.has(s))elements.set(s,new Element());return elements.get(s);};
 const listeners={};
 const document={querySelector:s=>s==='#modal-content form'?null:element(s),addEventListener:(name,fn)=>listeners[name]=fn};
 const windowListeners={};const window={addEventListener:(name,fn)=>windowListeners[name]=fn};window.parent=window;
 const context=vm.createContext({document,window,console,Intl,Date,URL,FormData,fetch:async(path,options={})=>handler(new Request('http://127.0.0.1:4311'+path,options))});
 const management=readFileSync(new URL('../public/management-ui.js',import.meta.url),'utf8').replace('export function','function');
 const script=readFileSync(new URL('../public/app.js',import.meta.url),'utf8').replace(/^import .*;\n/,'');
 vm.runInContext(management+'\n'+script,context);
 const settle=()=>new Promise(resolve=>setImmediate(resolve));
 const click=async dataset=>{const target=new Element();target.dataset=dataset;await listeners.click({target});await settle();};
 return {service,context,element,click,settle,window,windowListeners};
}

test('family UI logs in, renders saved profile and saves an RSVP through API',async t=>{
 const {service,element,click,settle}=uiFixture(t);await settle();
 assert.equal(element('#demo-roles').hidden,false);
 await click({login:'parent'});assert.match(element('#main').innerHTML,/A good day for baseball/);assert.match(element('#main').innerHTML,/Alex Morgan/);
 await click({action:'rsvp',event:'opening-game',athlete:'alex',response:'yes'});
 assert.equal(service.one("SELECT response FROM rsvps WHERE athlete_id='alex'").response,'yes');
 assert.equal(element('#status').textContent,'Attendance saved.');
 await click({view:'family'});assert.match(element('#main').innerHTML,/Every athlete belongs/);
 await click({action:'registration',id:'softball-8u'});assert.equal(element('#modal').open,true);assert.match(element('#modal-content').innerHTML,/Riley Morgan/);
});

test('director UI loads management, drafts an athlete, and updates roster panels',async t=>{
 const {service,element,click,settle}=uiFixture(t);await settle();await click({login:'admin'});await click({view:'director'});
 assert.match(element('#main').innerHTML,/Create program/);assert.match(element('#main').innerHTML,/Uniform totals/);
 await click({action:'open-draft',id:'baseball-10u'});assert.match(element('#main').innerHTML,/Casey Brooks/);
 await click({action:'select-player',id:'reg-casey'});element('#draft-team').value='falcons';
 await click({action:'pick'});assert.equal(service.one("SELECT team_id FROM picks WHERE registration_id='reg-casey'").team_id,'falcons');
 assert.match(element('#main').innerHTML,/revision 2/);
 await click({action:'draft-undo'});assert.equal(service.one("SELECT status FROM registrations WHERE id='reg-casey'").status,'approved');
 await click({view:'director'});await click({action:'program'});assert.match(element('#modal-content').innerHTML,/Age cutoff date/);
});

test('coach UI receives its assigned team but no director navigation',async t=>{
 const {element,click,settle}=uiFixture(t);await settle();await click({login:'coach'});
 assert(!element('#navigation').innerHTML.includes('Manage league'));
 await click({view:'teams'});assert.match(element('#main').innerHTML,/Bears/);assert(!element('#main').innerHTML.includes('Comets'));
 await click({view:'schedule'});await click({action:'attendance',id:'opening-game'});assert.match(element('#modal-content').innerHTML,/Alex Morgan/);
});

test('user-controlled text is escaped before rendering into the interface',async t=>{
 const {service,element,click,settle}=uiFixture(t);service.run("UPDATE athletes SET first_name=? WHERE id='alex'",'<img src=x onerror=alert(1)>');
 await settle();await click({login:'parent'});assert(!element('#main').innerHTML.includes('<img src=x'));
 assert(element('#main').innerHTML.includes('&lt;img src=x'));
});

test('untrusted logout messages are ignored; trusted Wix logout clears and revokes',async t=>{
 const {service,context,element,click,settle,window,windowListeners}=uiFixture(t);await settle();await click({login:'parent'});
 const sessionToken=vm.runInContext('token',context);
 await windowListeners.message({origin:'https://attacker.example',source:window,data:{type:'ROSTERONE_LOGOUT'}});
 assert.equal(service.authenticate(sessionToken).id,'parent-demo');
 await windowListeners.message({origin:'https://www.rcyouthleague.com',source:window,data:{type:'ROSTERONE_LOGOUT'}});await settle();
 assert.equal(element('#main').innerHTML,'');assert.equal(element('#signin').hidden,false);
 assert.throws(()=>service.authenticate(sessionToken));
});
