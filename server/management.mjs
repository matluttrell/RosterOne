import {randomUUID} from 'node:crypto';
import {AppError,dateOnly} from './service.mjs';
import {transaction} from './database.mjs';
const required=(v,label,max=100)=>{if(typeof v!=='string'||!v.trim()||v.trim().length>max)throw new AppError(400,`${label} is required (maximum ${max} characters).`);return v.trim();};
const count=(v,label,min,max)=>{if(!Number.isInteger(v)||v<min||v>max)throw new AppError(400,`${label} must be between ${min} and ${max}.`);return v;};

export function createProgram(s,u,b){
 s.admin(u);
 const name=required(b.name,'Program name'),season=required(b.season,'Season'),sport=required(b.sport,'Sport');
 if(!['Baseball','Softball','T-ball'].includes(sport))throw new AppError(400,'Choose baseball, softball or T-ball.');
 const cutoff=dateOnly(b.cutoff),minAge=count(b.minAge,'Minimum age',3,22),maxAge=count(b.maxAge,'Maximum age',3,22),capacity=count(b.capacity,'Capacity',1,500);
 if(minAge>maxAge)throw new AppError(400,'Minimum age cannot exceed maximum age.');
 return transaction(s.db,()=>{
  if(s.one('SELECT 1 FROM programs WHERE league_id=? AND lower(name)=lower(?) AND lower(season)=lower(?)',u.league_id,name,season))throw new AppError(409,'A program with this name already exists in that season.');
  const programId=randomUUID();
  s.run('INSERT INTO programs VALUES(?,?,?,?,?,?,?,?,?,?,?,?)',programId,u.league_id,name,sport,season,cutoff,minAge,maxAge,capacity,0,0,1);
  s.audit(u,'program.created',programId,{name,season});
  return {id:programId};
 });
}

export function registrationWindow(s,u,b){
 s.admin(u);
 if(typeof b.open!=='boolean')throw new AppError(400,'Choose open or closed.');
 return transaction(s.db,()=>{
  const program=s.one('SELECT * FROM programs WHERE id=? AND league_id=?',required(b.programId,'Program'),u.league_id);
  if(!program)throw new AppError(404,'Program not found.');
  if(b.open&&s.one("SELECT 1 FROM drafts WHERE program_id=? AND status='finalized'",program.id))throw new AppError(409,'Finalized programs cannot reopen registration in this pilot.');
  if(b.open&&program.fee_cents>0)throw new AppError(409,'Paid registration is disabled.');
  s.run('UPDATE programs SET open=? WHERE id=?',Number(b.open),program.id);
  s.audit(u,'registration.window',program.id,{open:b.open});
  return {ok:true};
 });
}

export function createTeam(s,u,b){
 s.admin(u);
 const name=required(b.name,'Team name'),capacity=count(b.capacity,'Roster capacity',1,50);
 return transaction(s.db,()=>{
  const program=s.one('SELECT * FROM programs WHERE id=? AND league_id=?',required(b.programId,'Program'),u.league_id);
  if(!program)throw new AppError(404,'Program not found.');
  if(s.one("SELECT 1 FROM drafts WHERE program_id=? AND status='finalized'",program.id))throw new AppError(409,'This program already has finalized rosters.');
  if(s.one('SELECT 1 FROM teams WHERE program_id=? AND lower(name)=lower(?)',program.id,name))throw new AppError(409,'This team name already exists in the program.');
  const teamId=randomUUID();s.run('INSERT INTO teams VALUES(?,?,?,?,?)',teamId,u.league_id,program.id,name,capacity);
  s.audit(u,'team.created',teamId,{programId:program.id});return {id:teamId};
 });
}

export function staffDirectory(s,u){
 s.admin(u);
 return {members:s.all('SELECT id,member_id,name,role,active FROM users WHERE league_id=? ORDER BY name',u.league_id),assignments:s.all('SELECT s.team_id,s.user_id FROM staff s JOIN teams t ON t.id=s.team_id WHERE t.league_id=?',u.league_id)};
}

export function assignCoach(s,u,b){
 s.admin(u);
 return transaction(s.db,()=>{
  const team=s.team(u,required(b.teamId,'Team'));
  const member=s.one('SELECT * FROM users WHERE id=? AND league_id=? AND active=1',required(b.userId,'Member'),u.league_id);
  if(!member)throw new AppError(404,'Active league member not found.');
  s.run('INSERT OR IGNORE INTO staff VALUES(?,?)',team.id,member.id);
  if(member.role==='parent')s.run("UPDATE users SET role='coach' WHERE id=?",member.id);
  s.audit(u,'coach.assigned',team.id,{userId:member.id});return {ok:true};
 });
}

export function uniformSummary(s,u,programId){
 s.admin(u);
 if(!s.one('SELECT 1 FROM programs WHERE id=? AND league_id=?',programId,u.league_id))throw new AppError(404,'Program not found.');
 return s.all(`SELECT a.jersey_size AS size,count(*) AS quantity FROM registrations r JOIN athletes a ON a.id=r.athlete_id WHERE r.program_id=? AND r.league_id=? AND r.status IN ('pending_review','approved','drafted','rostered') GROUP BY a.jersey_size ORDER BY a.jersey_size`,programId,u.league_id);
}
