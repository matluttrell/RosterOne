import test from 'node:test';
import assert from 'node:assert/strict';
import {openDatabase,seedDemo} from '../server/database.mjs';
import {LeagueService} from '../server/service.mjs';
import {createHandler} from '../server/http.mjs';
import {publishForm,submitForm,archiveForm,familyFormHistory} from '../server/forms.mjs';
function setup(t){const db=openDatabase();seedDemo(db);t.after(()=>db.close());const s=new LeagueService(db,{demo:true}),parent=s.one("SELECT * FROM users WHERE id='parent-demo'"),admin=s.one("SELECT * FROM users WHERE id='admin-demo'");const draft={title:'Original title',body:'Original wording',programId:'baseball-10u',fields:[{label:'Original question',required:true}]};const f=publishForm(s,admin,draft);submitForm(s,parent,{formId:f.id,version:1,athleteId:'alex',signature:'Example Guardian',certified:true,answers:{q0:'Original answer'}});return {s,parent,admin,f,draft};}
test('family history preserves exact wording after revision, withdrawal and archival',t=>{
 const {s,parent,admin,f,draft}=setup(t);publishForm(s,admin,{...draft,id:f.id,version:1,title:'New title',body:'New wording',fields:[]});
 s.run("UPDATE registrations SET status='withdrawn' WHERE athlete_id='alex'");archiveForm(s,admin,{id:f.id,version:2});
 const [r]=familyFormHistory(s,parent);assert.equal(r.title,'Original title');assert.equal(r.body,'Original wording');assert.equal(r.fields[0].label,'Original question');assert.equal(r.answers.q0,'Original answer');assert.equal(r.version,1);assert.equal(r.current_version,2);assert.equal(r.active,0);
});
test('history is household scoped even for coaches and directors; revoked guardians lose access',t=>{
 const {s,parent,admin}=setup(t);assert.equal(familyFormHistory(s,parent).length,1);
 for(const u of s.all('SELECT * FROM users WHERE id!=?',parent.id))assert.deepEqual(familyFormHistory(s,u),[]);
 assert.deepEqual(familyFormHistory(s,{...parent,league_id:'another-league'}),[]);
 s.run('DELETE FROM guardians WHERE user_id=?',parent.id);assert.deepEqual(familyFormHistory(s,parent),[]);
});
test('history HTTP endpoint requires authentication and prevents caching',async t=>{
 const {s}=setup(t),handle=createHandler(s),url='http://127.0.0.1:4311/api/forms/history';
 assert.equal((await handle(new Request(url))).status,401);
 const token=s.demoLogin('parent').token,r=await handle(new Request(url,{headers:{Authorization:'Bearer '+token}}));
 assert.equal(r.status,200);assert.equal(r.headers.get('cache-control'),'no-store');assert.equal((await r.json()).length,1);
});
