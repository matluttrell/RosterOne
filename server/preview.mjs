import {openDatabase,seedDemo} from './database.mjs';
import {LeagueService} from './service.mjs';
import {createHandler,createHttpServer} from './http.mjs';
import {protectPreview} from './preview-gate.mjs';
import {publishForm} from './forms.mjs';
import {mkdirSync,realpathSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {backupDatabase,pruneBackups} from './recovery.mjs';

// Separate preview entry point: never opens the pilot or local demonstration DB.
const origin=process.env.PREVIEW_ORIGIN??process.env.RENDER_EXTERNAL_URL;
if(!origin)throw Error('Set PREVIEW_ORIGIN to the HTTPS preview origin.');
const storage=process.env.PREVIEW_STORAGE_ROOT;
if(storage&&storage!=='/var/data/rosterone-preview')throw Error('Persistent preview requires its dedicated /var/data/rosterone-preview directory.');
if(storage)mkdirSync(storage,{recursive:true});
if(storage&&realpathSync(storage)!==storage)throw Error('Preview storage must not be a symbolic link.');
const existingDatabase=!!storage&&existsSync(join(storage,'preview.sqlite'));
const db=openDatabase(storage?join(storage,'preview.sqlite'):':memory:');
if(existingDatabase)console.log('Reopened persistent preview database; saved athletes:',db.prepare('SELECT count(*) AS n FROM athletes').get().n);
seedDemo(db);
const service=new LeagueService(db,{demo:true});
service.previewPersistent=!!storage;
if(!service.one('SELECT 1 FROM league_forms LIMIT 1'))publishForm(service,service.one("SELECT * FROM users WHERE id='admin-demo'"),{title:'Season readiness · sample form',body:'This is a fictional practice-preference form for exploring RosterOne. It is not an official waiver. Please use made-up answers and a sample guardian name.',fields:[{label:'Which practice day would you prefer?',required:true},{label:'What is your athlete excited to learn?',required:true}]});
// On-disk copies protect against application mistakes, not loss of the disk itself.
if(storage){const folder=join(storage,'backups');mkdirSync(folder,{recursive:true});let busy=false;const save=async()=>{if(busy)return;busy=true;try{await backupDatabase(db,join(folder,'backup-'+Date.now()+'.sqlite'));pruneBackups(folder,14);console.log('Database backup verified.');}catch(error){console.error('Database backup failed:',error.code??error.name);}finally{busy=false;}};await save();setInterval(save,24*60*60*1000).unref();}
const handle=protectPreview(createHandler(service,{origin}),{origin,password:process.env.PREVIEW_PASSWORD});
const server=createHttpServer(handle,origin);
server.requestTimeout=15000;server.headersTimeout=10000;
server.listen(Number(process.env.PORT??4312),'0.0.0.0',()=>console.log('Protected fictional-data preview started.'));
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>server.close(()=>{db.close();process.exit(0);}));

