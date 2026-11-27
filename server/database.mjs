import {formsSchema} from './forms.mjs';
import {DatabaseSync} from 'node:sqlite';
import {mkdirSync} from 'node:fs';
import {dirname} from 'node:path';

export function openDatabase(filename=':memory:') {
  if(filename!==':memory:')mkdirSync(dirname(filename),{recursive:true});
  const db=new DatabaseSync(filename);
  db.exec(`PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL;
  CREATE TABLE IF NOT EXISTS schema_version(version INTEGER PRIMARY KEY);
  INSERT OR IGNORE INTO schema_version VALUES(1);
  CREATE TABLE IF NOT EXISTS leagues(id TEXT PRIMARY KEY,name TEXT NOT NULL,site_id TEXT UNIQUE NOT NULL,timezone TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,league_id TEXT NOT NULL REFERENCES leagues(id),member_id TEXT NOT NULL,name TEXT NOT NULL,role TEXT NOT NULL DEFAULT 'parent' CHECK(role IN ('parent','coach','admin')),active INTEGER NOT NULL DEFAULT 1,UNIQUE(league_id,member_id));
  CREATE TABLE IF NOT EXISTS households(id TEXT PRIMARY KEY,league_id TEXT NOT NULL REFERENCES leagues(id),name TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS guardians(household_id TEXT NOT NULL REFERENCES households(id),user_id TEXT NOT NULL REFERENCES users(id),PRIMARY KEY(household_id,user_id));
  CREATE TABLE IF NOT EXISTS athletes(id TEXT PRIMARY KEY,league_id TEXT NOT NULL REFERENCES leagues(id),household_id TEXT NOT NULL REFERENCES households(id),first_name TEXT NOT NULL,last_name TEXT NOT NULL,birth_date TEXT NOT NULL,jersey_size TEXT NOT NULL,created_at TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS programs(id TEXT PRIMARY KEY,league_id TEXT NOT NULL REFERENCES leagues(id),name TEXT NOT NULL,sport TEXT NOT NULL,season TEXT NOT NULL,cutoff TEXT NOT NULL,min_age INTEGER NOT NULL,max_age INTEGER NOT NULL,capacity INTEGER NOT NULL CHECK(capacity>=0),fee_cents INTEGER NOT NULL DEFAULT 0,open INTEGER NOT NULL DEFAULT 0,review_version INTEGER NOT NULL DEFAULT 1);
  CREATE TABLE IF NOT EXISTS registrations(id TEXT PRIMARY KEY,league_id TEXT NOT NULL REFERENCES leagues(id),program_id TEXT NOT NULL REFERENCES programs(id),athlete_id TEXT NOT NULL REFERENCES athletes(id),status TEXT NOT NULL CHECK(status IN ('pending_review','waitlisted','approved','drafted','rostered','withdrawn')),review_version INTEGER NOT NULL,reviewed_by TEXT NOT NULL REFERENCES users(id),created_at TEXT NOT NULL,UNIQUE(program_id,athlete_id));
  CREATE TABLE IF NOT EXISTS teams(id TEXT PRIMARY KEY,league_id TEXT NOT NULL REFERENCES leagues(id),program_id TEXT NOT NULL REFERENCES programs(id),name TEXT NOT NULL,capacity INTEGER NOT NULL CHECK(capacity>0));
  CREATE TABLE IF NOT EXISTS staff(team_id TEXT NOT NULL REFERENCES teams(id),user_id TEXT NOT NULL REFERENCES users(id),PRIMARY KEY(team_id,user_id));
  CREATE TABLE IF NOT EXISTS drafts(program_id TEXT PRIMARY KEY REFERENCES programs(id),league_id TEXT NOT NULL REFERENCES leagues(id),status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','paused','finalized')),revision INTEGER NOT NULL DEFAULT 0);
  CREATE TABLE IF NOT EXISTS picks(id TEXT PRIMARY KEY,league_id TEXT NOT NULL REFERENCES leagues(id),program_id TEXT NOT NULL REFERENCES programs(id),registration_id TEXT UNIQUE NOT NULL REFERENCES registrations(id),team_id TEXT NOT NULL REFERENCES teams(id),sequence INTEGER NOT NULL,actor_id TEXT NOT NULL REFERENCES users(id),created_at TEXT NOT NULL,UNIQUE(program_id,sequence));
  CREATE TABLE IF NOT EXISTS events(id TEXT PRIMARY KEY,league_id TEXT NOT NULL REFERENCES leagues(id),team_id TEXT NOT NULL REFERENCES teams(id),opponent TEXT NOT NULL,field TEXT NOT NULL,starts_at TEXT NOT NULL,ends_at TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'scheduled' CHECK(status IN ('scheduled','cancelled')),revision INTEGER NOT NULL DEFAULT 1);
  CREATE TABLE IF NOT EXISTS rsvps(event_id TEXT NOT NULL REFERENCES events(id),athlete_id TEXT NOT NULL REFERENCES athletes(id),response TEXT NOT NULL CHECK(response IN ('yes','maybe','no')),event_revision INTEGER NOT NULL,actor_id TEXT NOT NULL REFERENCES users(id),updated_at TEXT NOT NULL,PRIMARY KEY(event_id,athlete_id));
  CREATE TABLE IF NOT EXISTS posts(id TEXT PRIMARY KEY,league_id TEXT NOT NULL REFERENCES leagues(id),team_id TEXT REFERENCES teams(id),title TEXT NOT NULL,body TEXT NOT NULL,actor_id TEXT NOT NULL REFERENCES users(id),created_at TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS inbox(id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),topic TEXT NOT NULL,title TEXT NOT NULL,body TEXT NOT NULL,created_at TEXT NOT NULL,read_at TEXT,UNIQUE(user_id,topic));
  CREATE TABLE IF NOT EXISTS audit(id INTEGER PRIMARY KEY AUTOINCREMENT,league_id TEXT NOT NULL,actor_id TEXT NOT NULL,action TEXT NOT NULL,entity_id TEXT NOT NULL,detail TEXT NOT NULL,created_at TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS tickets(hash TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),expires_at INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS sessions(hash TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),expires_at INTEGER NOT NULL);
  CREATE INDEX IF NOT EXISTS registrations_program ON registrations(league_id,program_id,status);
  CREATE INDEX IF NOT EXISTS athletes_household ON athletes(household_id);
  CREATE INDEX IF NOT EXISTS events_league_time ON events(league_id,starts_at);
  CREATE INDEX IF NOT EXISTS inbox_user ON inbox(user_id,created_at);
  `);
  formsSchema(db);
  return db;
}

export function transaction(db,fn){db.exec('BEGIN IMMEDIATE');try{const result=fn();db.exec('COMMIT');return result;}catch(e){db.exec('ROLLBACK');throw e;}}

export function seedDemo(db){
  if(db.prepare('SELECT id FROM leagues WHERE id=?').get('rcyl'))return;
  transaction(db,()=>{
    db.prepare('INSERT INTO leagues VALUES(?,?,?,?)').run('rcyl','Russell County Youth League','2f08a4e3-8852-453d-8d94-c8a72b999b35','America/Chicago');
    const user=db.prepare('INSERT INTO users(id,league_id,member_id,name,role) VALUES(?,?,?,?,?)');
    user.run('parent-demo','rcyl','demo-family','Morgan family','parent');
    user.run('parent-other','rcyl','demo-other','Brooks family','parent');
    user.run('coach-demo','rcyl','demo-coach','Coach Taylor','coach');
    user.run('admin-demo','rcyl','demo-admin','League director','admin');
    db.prepare('INSERT INTO households VALUES(?,?,?)').run('household-demo','rcyl','Morgan family');
    db.prepare('INSERT INTO households VALUES(?,?,?)').run('household-other','rcyl','Brooks family');
    db.prepare('INSERT INTO guardians VALUES(?,?)').run('household-demo','parent-demo');
    db.prepare('INSERT INTO guardians VALUES(?,?)').run('household-other','parent-other');
    const now=new Date().toISOString();
    const athlete=db.prepare('INSERT INTO athletes VALUES(?,?,?,?,?,?,?,?)');
    athlete.run('alex','rcyl','household-demo','Alex','Morgan','2017-04-12','YM',now);
    athlete.run('riley','rcyl','household-demo','Riley','Morgan','2019-03-10','YS',now);
    athlete.run('casey','rcyl','household-other','Casey','Brooks','2017-02-08','YM',now);
    const program=db.prepare('INSERT INTO programs VALUES(?,?,?,?,?,?,?,?,?,?,?,?)');
    program.run('baseball-10u','rcyl','10U Baseball','Baseball','Spring 2027','2027-04-30',8,10,12,0,1,1);
    program.run('softball-8u','rcyl','8U Softball','Softball','Spring 2027','2027-04-30',6,8,12,0,1,1);
    const team=db.prepare('INSERT INTO teams VALUES(?,?,?,?,?)');
    team.run('bears','rcyl','baseball-10u','Bears',6);team.run('falcons','rcyl','baseball-10u','Falcons',6);team.run('comets','rcyl','softball-8u','Comets',12);
    db.prepare('INSERT INTO staff VALUES(?,?)').run('bears','coach-demo');
    db.prepare('INSERT INTO drafts(program_id,league_id,status,revision) VALUES(?,?,?,?)').run('baseball-10u','rcyl','open',1);
    const registration=db.prepare('INSERT INTO registrations VALUES(?,?,?,?,?,?,?,?)');
    registration.run('reg-alex','rcyl','baseball-10u','alex','rostered',1,'parent-demo',now);
    registration.run('reg-casey','rcyl','baseball-10u','casey','approved',1,'parent-other',now);
    db.prepare('INSERT INTO picks VALUES(?,?,?,?,?,?,?,?)').run('pick-alex','rcyl','baseball-10u','reg-alex','bears',1,'admin-demo',now);
    const start=new Date();start.setUTCDate(start.getUTCDate()+1);start.setUTCHours(23,0,0,0);
    db.prepare('INSERT INTO events VALUES(?,?,?,?,?,?,?,?,?)').run('opening-game','rcyl','bears','Falcons','Field 2',start.toISOString(),new Date(+start+7200000).toISOString(),'scheduled',1);
    db.prepare('INSERT INTO posts VALUES(?,?,?,?,?,?,?)').run('welcome','rcyl',null,'Welcome to the working pilot','This is fictional test data. Try registering Riley, reviewing registrations as the director, assigning a team, and updating a game. Changes are saved.','admin-demo',now);
  });
}
