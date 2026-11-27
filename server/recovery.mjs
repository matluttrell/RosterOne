import {DatabaseSync,backup} from 'node:sqlite';
import {openSync,closeSync,copyFileSync,constants,existsSync} from 'node:fs';
import {resolve} from 'node:path';

export function verifyDatabase(path){
 const db=new DatabaseSync(path,{readOnly:true});
 try{
  const integrity=db.prepare('PRAGMA integrity_check').all();
  if(integrity.length!==1||Object.values(integrity[0])[0]!=='ok')throw Error('Database integrity check failed.');
  if(db.prepare('PRAGMA foreign_key_check').all().length)throw Error('Database relationships are invalid.');
  const required=['leagues','users','athletes','registrations','form_responses','sessions','tickets'];
  const tables=new Set(db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map(t=>t.name));
  if(required.some(t=>!tables.has(t)))throw Error('This is not a complete RosterOne database.');
  return Object.fromEntries(required.filter(t=>!['sessions','tickets'].includes(t)).map(t=>[t,db.prepare(`SELECT count(*) AS n FROM ${t}`).get().n]));
 }finally{db.close();}
}
export async function backupDatabase(db,destination){
 const path=resolve(destination);
 // Exclusive creation prevents accidental replacement of a previous backup.
 const fd=openSync(path,'wx',0o600);closeSync(fd);
 await backup(db,path);
 return {path,counts:verifyDatabase(path)};
}
export function restoreDatabase(source,destination){
 const from=resolve(source),to=resolve(destination);
 if(from===to||existsSync(to)||existsSync(to+'-wal')||existsSync(to+'-shm'))throw Error('Restore requires a new database path with no existing database or sidecar files.');
 const counts=verifyDatabase(from);
 copyFileSync(from,to,constants.COPYFILE_EXCL);
 const db=new DatabaseSync(to);try{db.exec('DELETE FROM sessions; DELETE FROM tickets;');}finally{db.close();}
 verifyDatabase(to);return {path:to,counts};
}
