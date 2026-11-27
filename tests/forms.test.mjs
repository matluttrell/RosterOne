import test from 'node:test';
import assert from 'node:assert/strict';
import {openDatabase,seedDemo} from '../server/database.mjs';
import {LeagueService} from '../server/service.mjs';
import {publishForm,listForms,submitForm,archiveForm,formReport} from '../server/forms.mjs';
function fixture(t){const db=openDatabase();seedDemo(db);t.after(()=>db.close());const s=new LeagueService(db,{demo:true});return {s,admin:s.one("SELECT * FROM users WHERE id='admin-demo'"),parent:s.one("SELECT * FROM users WHERE id='parent-demo'"),coach:s.one("SELECT * FROM users WHERE id='coach-demo'")};}
const draft={title:'Practice preferences',body:'Fictional sample wording for review.',fields:[{label:'Preferred day',required:true}]};
const answer=f=>({formId:f.id,version:f.version,athleteId:'alex',signature:'Morgan Example',certified:true,answers:{q0:'Saturday'}});
test('required forms gate approval and finalization, including revised wording',t=>{
 const {s,admin,parent}=fixture(t),f=publishForm(s,admin,{...draft,programId:'softball-8u',required:true});
 const r=s.register(parent,{athleteId:'riley',programId:'softball-8u',reviewed:true,reviewVersion:1});
 assert.throws(()=>s.reviewRegistration(admin,{registrationId:r.id}),e=>e.status===409);
 assert.equal(s.one('SELECT status FROM registrations WHERE id=?',r.id).status,'pending_review');
 submitForm(s,parent,{...answer(f),athleteId:'riley'});s.reviewRegistration(admin,{registrationId:r.id});
 let view=s.draftView(admin,'softball-8u');view=s.draftAction(admin,{programId:'softball-8u',revision:view.draft.revision,action:'pick',registrationId:r.id,teamId:'comets'});
 const next=publishForm(s,admin,{...draft,id:f.id,version:1,required:true,body:'Revised required wording'});
 assert.throws(()=>s.draftAction(admin,{programId:'softball-8u',revision:view.draft.revision,action:'finalize'}),e=>e.status===409);
 submitForm(s,parent,{...answer(next),athleteId:'riley'});
 assert.equal(s.draftAction(admin,{programId:'softball-8u',revision:view.draft.revision,action:'finalize'}).draft.status,'finalized');
});
test('publication, submission, receipt and version history are connected',t=>{
 const {s,admin,parent}=fixture(t),f=publishForm(s,admin,draft);submitForm(s,parent,answer(f));
 assert.equal(listForms(s,parent)[0].athletes.find(a=>a.id==='alex').response.signature,'Morgan Example');
 const newer=publishForm(s,admin,{...draft,id:f.id,version:1,body:'Changed wording'});
 assert.equal(listForms(s,parent)[0].athletes.find(a=>a.id==='alex').response,null);
 assert.throws(()=>submitForm(s,parent,answer(f)),e=>e.status===409);
 submitForm(s,parent,answer(newer));const report=formReport(s,admin,f.id);
 assert.equal(report.responses.length,2);assert(report.responses.some(r=>r.body===draft.body));
 assert.equal(report.athletes.find(a=>a.id==='alex').complete,true);
});
test('forms enforce guardian ownership, roles, program eligibility and tenant boundaries',t=>{
 const {s,admin,parent,coach}=fixture(t),f=publishForm(s,admin,{...draft,programId:'baseball-10u'});
 assert.throws(()=>publishForm(s,parent,draft),e=>e.status===403);
 assert.throws(()=>formReport(s,coach,f.id),e=>e.status===403);
 assert.throws(()=>submitForm(s,parent,{...answer(f),athleteId:'casey'}),e=>e.status===404);
 assert.throws(()=>submitForm(s,parent,{...answer(f),athleteId:'riley'}),e=>e.status===404);
 assert.throws(()=>formReport(s,{...admin,league_id:'other'},f.id),e=>e.status===404);
 assert.deepEqual(listForms(s,{...parent,league_id:'other'}),[]);
 assert.deepEqual(listForms(s,coach),[]);
});
test('duplicate, missing certification, malformed and missing answers do not save responses',t=>{
 const {s,admin,parent}=fixture(t),f=publishForm(s,admin,draft);
 for(const patch of [{certified:false},{signature:''},{answers:{}},{answers:{q0:7}},{answers:{q0:'x',injected:'y'}}])assert.throws(()=>submitForm(s,parent,{...answer(f),...patch}),e=>e.status===400);
 assert.equal(s.one('SELECT count(*) n FROM form_responses').n,0);
 submitForm(s,parent,answer(f));assert.throws(()=>submitForm(s,parent,answer(f)),e=>e.status===409);
 assert.equal(s.one('SELECT count(*) n FROM form_responses').n,1);
});
test('archive preserves reports and prevents further submission or revision',t=>{
 const {s,admin,parent}=fixture(t),f=publishForm(s,admin,draft);submitForm(s,parent,answer(f));
 assert.throws(()=>publishForm(s,admin,{...draft,id:f.id,version:0}),e=>e.status===409);
 archiveForm(s,admin,f);assert.deepEqual(listForms(s,parent),[]);
 assert.throws(()=>submitForm(s,parent,{...answer(f),athleteId:'riley'}),e=>e.status===404);
 assert.throws(()=>publishForm(s,admin,{...draft,id:f.id,version:1}),e=>e.status===409);
 assert.equal(formReport(s,admin,f.id).responses.length,1);
});
