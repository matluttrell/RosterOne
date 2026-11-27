import {DatabaseSync} from 'node:sqlite';
import {backupDatabase,restoreDatabase,verifyDatabase} from '../server/recovery.mjs';
const [action,source,destination]=process.argv.slice(2);
if(!source||!['backup','verify','restore'].includes(action)||(action!=='verify'&&!destination))throw Error('Usage: node scripts/recovery.mjs backup|restore SOURCE NEW_DESTINATION, or verify SOURCE');
if(action==='verify')console.log(JSON.stringify({ok:true,counts:verifyDatabase(source)}));
else if(action==='restore')console.log(JSON.stringify(restoreDatabase(source,destination)));
else{const db=new DatabaseSync(source,{readOnly:true});try{console.log(JSON.stringify(await backupDatabase(db,destination)));}finally{db.close();}}
