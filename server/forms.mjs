import {randomUUID} from 'node:crypto';
import {AppError} from './service.mjs';
import {transaction} from './database.mjs';
const text=(v,label,max)=>{if(typeof v!=='string'||!v.trim()||v.trim().length>max)throw new AppError(400,`${label} is required (maximum ${max} characters).`);return v.trim();};

export function formsSchema(db){db.exec(`
 CREATE TABLE IF NOT EXISTS league_forms(id TEXT PRIMARY KEY,league_id TEXT NOT NULL REFERENCES leagues(id),program_id TEXT REFERENCES programs(id),version INTEGER NOT NULL,active INTEGER NOT NULL DEFAULT 1);
 CREATE TABLE IF NOT EXISTS form_versions(form_id TEXT NOT NULL REFERENCES league_forms(id),version INTEGER NOT NULL,title TEXT NOT NULL,body TEXT NOT NULL,fields TEXT NOT NULL,actor_id TEXT NOT NULL REFERENCES users(id),created_at TEXT NOT NULL,PRIMARY KEY(form_id,version));
 CREATE TABLE IF NOT EXISTS form_responses(id TEXT PRIMARY KEY,form_id TEXT NOT NULL,version INTEGER NOT NULL,athlete_id TEXT NOT NULL REFERENCES athletes(id),actor_id TEXT NOT NULL REFERENCES users(id),signature TEXT NOT NULL,answers TEXT NOT NULL,created_at TEXT NOT NULL,UNIQUE(form_id,version,athlete_id),FOREIGN KEY(form_id,version) REFERENCES form_versions(form_id,version));
 `);if(!db.prepare('PRAGMA table_info(league_forms)').all().some(c=>c.name==='required'))db.exec('ALTER TABLE league_forms ADD COLUMN required INTEGER NOT NULL DEFAULT 0');}
export function publishForm(s,u,b){
 s.admin(u);const title=text(b.title,'Title',120),body=text(b.body,'Form wording',8000);
 if(!Array.isArray(b.fields)||b.fields.length>8)throw new AppError(400,'Use up to eight questions.');
 const fields=b.fields.map((v,i)=>({id:'q'+i,label:text(v.label,'Question',160),required:v.required===true}));
 return transaction(s.db,()=>{
  let form=b.id?s.one('SELECT * FROM league_forms WHERE id=? AND league_id=?',b.id,u.league_id):null;
  if(b.id&&!form)throw new AppError(404,'Form not found.');
  if(form&&(!form.active||b.version!==form.version))throw new AppError(409,'This form changed or was archived. Reload before publishing.');
  const programId=form?form.program_id:(b.programId||null);
  if(programId&&!s.one('SELECT 1 FROM programs WHERE id=? AND league_id=?',programId,u.league_id))throw new AppError(404,'Program not found.');
  const id=form?.id??randomUUID(),version=(form?.version??0)+1;
  if(form)s.run('UPDATE league_forms SET version=?,required=? WHERE id=?',version,Number(b.required===true),id);
  else s.run('INSERT INTO league_forms(id,league_id,program_id,version,active,required) VALUES(?,?,?,?,1,?)',id,u.league_id,programId,version,Number(b.required===true));
  s.run('INSERT INTO form_versions VALUES(?,?,?,?,?,?,?)',id,version,title,body,JSON.stringify(fields),u.id,s.now());
  s.audit(u,'form.published',id,{version});return {id,version};
 });
}
export function archiveForm(s,u,b){s.admin(u);return transaction(s.db,()=>{
 const form=s.one('SELECT * FROM league_forms WHERE id=? AND league_id=?',b.id,u.league_id);
 if(!form)throw new AppError(404,'Form not found.');
 if(b.version!==form.version)throw new AppError(409,'Form changed. Reload first.');
 s.run('UPDATE league_forms SET active=0 WHERE id=?',form.id);s.audit(u,'form.archived',form.id);return {ok:true};
});}
function applicable(s,form,athleteId){return !form.program_id||!!s.one("SELECT 1 FROM registrations WHERE athlete_id=? AND program_id=? AND status!='withdrawn'",athleteId,form.program_id);}
export function listForms(s,u){
 const athletes=s.all('SELECT a.id,a.first_name,a.last_name FROM athletes a JOIN guardians g ON g.household_id=a.household_id WHERE g.user_id=? AND a.league_id=?',u.id,u.league_id);
 const forms=s.all('SELECT f.*,v.title,v.body,v.fields,v.created_at FROM league_forms f JOIN form_versions v ON v.form_id=f.id AND v.version=f.version WHERE f.league_id=? ORDER BY v.created_at DESC',u.league_id);
 return forms.filter(f=>u.role==='admin'||(f.active&&athletes.some(a=>applicable(s,f,a.id)))).map(f=>({...f,fields:JSON.parse(f.fields),athletes:athletes.filter(a=>applicable(s,f,a.id)).map(a=>({...a,response:s.one('SELECT id,signature,created_at,answers,version FROM form_responses WHERE form_id=? AND version=? AND athlete_id=?',f.id,f.version,a.id)??null}))}));
}
export function submitForm(s,u,b){return transaction(s.db,()=>{
 const athlete=s.ownAthlete(u,text(b.athleteId,'Athlete',100));
 const form=s.one('SELECT f.*,v.fields FROM league_forms f JOIN form_versions v ON v.form_id=f.id AND v.version=f.version WHERE f.id=? AND f.league_id=?',text(b.formId,'Form',100),u.league_id);
 if(!form||!form.active||!applicable(s,form,athlete.id))throw new AppError(404,'Form is not available for this athlete.');
 if(b.version!==form.version)throw new AppError(409,'The form wording changed. Reload and review the new version.');
 if(b.certified!==true)throw new AppError(400,'Confirm your review and guardian authority.');
 const signature=text(b.signature,'Typed name',120),fields=JSON.parse(form.fields);
 if(!b.answers||typeof b.answers!=='object'||Array.isArray(b.answers))throw new AppError(400,'Provide form answers.');
 if(Object.keys(b.answers).some(key=>!fields.some(f=>f.id===key)))throw new AppError(400,'Unknown question.');
 const answers={};for(const field of fields){const value=b.answers[field.id]??'';if(typeof value!=='string'||value.length>1000||(field.required&&!value.trim()))throw new AppError(400,`Check your answer: ${field.label}`);answers[field.id]=value.trim();}
 if(s.one('SELECT 1 FROM form_responses WHERE form_id=? AND version=? AND athlete_id=?',form.id,form.version,athlete.id))throw new AppError(409,'Your household already completed this version for this athlete.');
 const id=randomUUID();s.run('INSERT INTO form_responses VALUES(?,?,?,?,?,?,?,?)',id,form.id,form.version,athlete.id,u.id,signature,JSON.stringify(answers),s.now());
 s.audit(u,'form.submitted',form.id,{version:form.version,athleteId:athlete.id});return {id};
});}
export function familyFormHistory(s,u){
 return s.all(`SELECT r.id,r.version,r.signature,r.answers,r.created_at,a.first_name,a.last_name,v.title,v.body,v.fields,f.active,f.version AS current_version
 FROM form_responses r JOIN athletes a ON a.id=r.athlete_id
 JOIN league_forms f ON f.id=r.form_id
 JOIN form_versions v ON v.form_id=r.form_id AND v.version=r.version
 WHERE a.league_id=? AND f.league_id=? AND EXISTS(SELECT 1 FROM guardians g WHERE g.household_id=a.household_id AND g.user_id=?)
 ORDER BY r.created_at DESC,r.id`,u.league_id,u.league_id,u.id).map(r=>({...r,answers:JSON.parse(r.answers),fields:JSON.parse(r.fields)}));
}
export function formReport(s,u,formId){s.admin(u);
 const form=s.one('SELECT * FROM league_forms WHERE id=? AND league_id=?',formId,u.league_id);if(!form)throw new AppError(404,'Form not found.');
 const athletes=s.all('SELECT id,first_name,last_name FROM athletes WHERE league_id=? ORDER BY first_name',u.league_id).filter(a=>applicable(s,form,a.id));
 const responses=s.all('SELECT r.*,a.first_name,a.last_name,v.title,v.body,v.fields FROM form_responses r JOIN athletes a ON a.id=r.athlete_id JOIN form_versions v ON v.form_id=r.form_id AND v.version=r.version WHERE r.form_id=? ORDER BY r.created_at DESC',form.id).map(r=>({...r,answers:JSON.parse(r.answers),fields:JSON.parse(r.fields)}));
 return {form,athletes:athletes.map(a=>({...a,complete:responses.some(r=>r.athlete_id===a.id&&r.version===form.version)})),responses};
}

export function assertRequiredForms(s,leagueId,athleteId,programId){
 const missing=s.all(`SELECT v.title FROM league_forms f JOIN form_versions v ON v.form_id=f.id AND v.version=f.version WHERE f.league_id=? AND f.active=1 AND f.required=1 AND (f.program_id IS NULL OR f.program_id=?) AND NOT EXISTS(SELECT 1 FROM form_responses r WHERE r.form_id=f.id AND r.version=f.version AND r.athlete_id=?)`,leagueId,programId,athleteId);
 if(missing.length)throw new AppError(409,'Complete required forms first: '+missing.map(f=>f.title).join(', '));
}
