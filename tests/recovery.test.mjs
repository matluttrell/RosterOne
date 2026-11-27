import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {openDatabase,seedDemo} from '../server/database.mjs';
import {LeagueService} from '../server/service.mjs';
import {backupDatabase,restoreDatabase,verifyDatabase} from '../server/recovery.mjs';
test('online backup restores a consistent earlier state and invalidates credentials',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'rosterone-recovery-'));const live=openDatabase(join(dir,'live.sqlite'));
 try{seedDemo(live);const s=new LeagueService(live,{demo:true});s.demoLogin('parent');
  const saved=await backupDatabase(live,join(dir,'backup.sqlite'));assert.equal(saved.counts.athletes,3);
  live.prepare("UPDATE athletes SET first_name='Changed' WHERE id='alex'").run();
  restoreDatabase(join(dir,'backup.sqlite'),join(dir,'restored.sqlite'));
  const restored=new DatabaseSync(join(dir,'restored.sqlite'));try{assert.equal(restored.prepare("SELECT first_name FROM athletes WHERE id='alex'").get().first_name,'Alex');assert.equal(restored.prepare('SELECT count(*) n FROM sessions').get().n,0);}finally{restored.close();}
  assert.equal(verifyDatabase(join(dir,'restored.sqlite')).registrations,2);
  assert.throws(()=>restoreDatabase(join(dir,'backup.sqlite'),join(dir,'live.sqlite')),/new database path/);
  await assert.rejects(backupDatabase(live,join(dir,'backup.sqlite')),/EEXIST/);
 }finally{live.close();rmSync(dir,{recursive:true,force:true});}
});
test('invalid backups are rejected before creating a restored database',()=>{
 const dir=mkdtempSync(join(tmpdir(),'rosterone-invalid-'));try{writeFileSync(join(dir,'bad.sqlite'),'not a database');assert.throws(()=>restoreDatabase(join(dir,'bad.sqlite'),join(dir,'new.sqlite')));}finally{rmSync(dir,{recursive:true,force:true});}
});
