import {openDatabase,seedDemo} from './database.mjs';
import {LeagueService} from './service.mjs';
import {createHandler,createHttpServer} from './http.mjs';
import {protectPreview} from './preview-gate.mjs';

// Separate preview entry point: never opens the pilot or local demonstration DB.
const origin=process.env.PREVIEW_ORIGIN??process.env.RENDER_EXTERNAL_URL;
if(!origin)throw Error('Set PREVIEW_ORIGIN to the HTTPS preview origin.');
const db=openDatabase();seedDemo(db);
const service=new LeagueService(db,{demo:true});
const handle=protectPreview(createHandler(service,{origin}),{origin,password:process.env.PREVIEW_PASSWORD});
const server=createHttpServer(handle,origin);
server.requestTimeout=15000;server.headersTimeout=10000;
server.listen(Number(process.env.PORT??4312),'0.0.0.0',()=>console.log('Protected fictional-data preview started.'));
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>server.close(()=>{db.close();process.exit(0);}));
