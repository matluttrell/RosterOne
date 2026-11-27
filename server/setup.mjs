import {randomUUID} from 'node:crypto';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {openDatabase,transaction} from './database.mjs';

// Explicit local operator command. It never contacts Wix or invents a member ID.
// node server/setup.mjs <verified-Wix-member-id>
const memberId=process.argv[2];
if(!memberId||!/^[A-Za-z0-9_-]{8,100}$/.test(memberId))throw Error('Supply the verified Wix member ID of the league director.');
if(memberId.startsWith('demo-'))throw Error('A demonstration identity cannot administer a pilot database.');
const root=fileURLToPath(new URL('../',import.meta.url));
const db=openDatabase(process.env.DATABASE_PATH??resolve(root,'data/pilot.sqlite'));
try{
 transaction(db,()=>{
  db.prepare('INSERT OR IGNORE INTO leagues VALUES(?,?,?,?)').run('rcyl','Russell County Youth League','2f08a4e3-8852-453d-8d94-c8a72b999b35','America/Chicago');
  const existing=db.prepare('SELECT * FROM users WHERE league_id=? AND member_id=?').get('rcyl',memberId);
  const userId=existing?.id??randomUUID();
  if(existing)db.prepare("UPDATE users SET role='admin',active=1 WHERE id=?").run(userId);
  else db.prepare('INSERT INTO users(id,league_id,member_id,name,role) VALUES(?,?,?,?,?)').run(userId,'rcyl',memberId,'League director','admin');
  db.prepare('INSERT INTO audit(league_id,actor_id,action,entity_id,detail,created_at) VALUES(?,?,?,?,?,?)').run('rcyl','local-operator','director.provisioned',userId,'{}',new Date().toISOString());
 });
 console.log('RCYL league and director access configured. No programs or live records were invented.');
}finally{db.close();}
