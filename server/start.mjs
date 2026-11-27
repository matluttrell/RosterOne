import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {networkInterfaces} from 'node:os';
import {openDatabase,seedDemo} from './database.mjs';
import {LeagueService} from './service.mjs';
import {createHandler,createHttpServer} from './http.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
const demo=process.argv.includes('--demo');
const production=process.env.NODE_ENV==='production';
if(demo&&production)throw Error('Demo identities cannot be enabled in production.');
const lanAddress=process.argv.find(arg=>arg.startsWith('--lan='))?.slice(6);
if(lanAddress){
 const localAddresses=Object.values(networkInterfaces()).flat().filter(Boolean).filter(a=>a.family==='IPv4'&&!a.internal).map(a=>a.address);
 const privateAddress=/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(lanAddress);
 if(!demo||!privateAddress||!localAddresses.includes(lanAddress))throw Error('LAN preview requires --demo and a private IPv4 address assigned to this computer.');
}
const port=Number(process.env.PORT??4311);
const origin=process.env.APP_ORIGIN??`http://${lanAddress??'127.0.0.1'}:${port}`;
const parentOrigin=process.env.WIX_PARENT_ORIGIN??'https://www.rcyouthleague.com';
const bridgeKey=process.env.WIX_BRIDGE_KEY??'';
if(!demo){
 if(!origin.startsWith('https://'))throw Error('Pilot mode requires APP_ORIGIN with HTTPS. Use --demo for local development.');
 if(bridgeKey.length<32)throw Error('Set WIX_BRIDGE_KEY to a strong random secret of at least 32 characters.');
 if(process.env.PILOT_ENABLED!=='true')throw Error('Pilot deployment is disabled. Finish setup and set PILOT_ENABLED=true.');
}
const db=openDatabase(process.env.DATABASE_PATH??resolve(root,'data',demo?'demo.sqlite':'pilot.sqlite'));
if(demo)seedDemo(db);
const service=new LeagueService(db,{demo,bridgeKey});
const handle=createHandler(service,{origin,parentOrigin});
const server=createHttpServer(handle,origin);
server.requestTimeout=15000;server.headersTimeout=10000;
server.listen(port,demo?(lanAddress??'127.0.0.1'):(process.env.HOST??'0.0.0.0'),()=>console.log(`RosterOne ${demo?'DEMO (fictional data)':'PILOT'} running at ${origin}`));
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>server.close(()=>{db.close();process.exit(0);}));
