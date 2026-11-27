import {listForms,publishForm,archiveForm,submitForm,formReport,familyFormHistory} from './forms.mjs';
import {exportCalendar} from './calendar.mjs';
import {installAssetResponse} from './install-assets.mjs';
import http from 'node:http';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {AppError} from './service.mjs';
import {createProgram,registrationWindow,createTeam,staffDirectory,assignCoach,uniformSummary} from './management.mjs';

export function createHandler(service,{origin='http://127.0.0.1:4311',parentOrigin='https://www.rcyouthleague.com'}={}){
 const appOrigin=new URL(origin).origin,parent=new URL(parentOrigin).origin;
 const staticFiles=new Map([['/',['index.html','text/html; charset=utf-8']],['/app.js',['app.js','text/javascript; charset=utf-8']],['/management-ui.js',['management-ui.js','text/javascript; charset=utf-8']],['/app.css',['app.css','text/css; charset=utf-8']]].map(([url,[name,type]])=>[url,{body:readFileSync(fileURLToPath(new URL('../public/'+name,import.meta.url))),type}]));
 const buckets=new Map();
 function limit(key,max){const now=service.clock();if(buckets.size>5000)for(const [k,v]of buckets)if(v.until<=now)buckets.delete(k);if(buckets.size>10000)throw new AppError(503,'Please try again shortly.');let b=buckets.get(key);if(!b||b.until<=now){b={n:0,until:now+60000};buckets.set(key,b);}if(++b.n>max)throw new AppError(429,'Too many requests. Wait a minute and try again.');}
 const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Permissions-Policy':'camera=(), microphone=(), geolocation=()','Content-Security-Policy':`default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; font-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'self' ${parent}`};
 const json=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{...headers,'Content-Type':'application/json; charset=utf-8'}});
 return async function handle(request,{ip='local'}={}){
  try{
   const url=new URL(request.url),path=url.pathname,method=request.method;
   limit(ip,240);
   const installAsset=installAssetResponse(request);if(installAsset)return installAsset;
   if(method==='GET'&&path==='/install.js')return new Response(readFileSync(fileURLToPath(new URL('../public/install.js',import.meta.url))),{headers:{...headers,'Content-Type':'text/javascript; charset=utf-8'}});
   if(method==='GET'&&staticFiles.has(path)){const f=staticFiles.get(path);return new Response(f.body,{headers:{...headers,'Content-Type':f.type}});}
   if(method==='GET'&&path==='/api/config')return json({demo:service.demo,previewPersistent:service.previewPersistent===true,parentOrigin:parent,sessionHours:2});
   if(method==='GET'&&path==='/health/live')return json({ok:true,version:'0.2.0',mode:service.demo?'demo':'pilot'});
   if(method==='GET'&&path==='/api/public')return json(service.publicSummary());
   if(!path.startsWith('/api/'))throw new AppError(404,'Not found.');
   const incomingOrigin=request.headers.get('origin');
   if(incomingOrigin&&incomingOrigin!==appOrigin)throw new AppError(403,'This origin is not allowed.');
   let body={};
   if(method==='POST'){
    if(!request.headers.get('content-type')?.toLowerCase().startsWith('application/json'))throw new AppError(415,'Send JSON.');
    const raw=await request.text();if(Buffer.byteLength(raw)>32768)throw new AppError(413,'Request too large.');
    try{body=JSON.parse(raw);}catch{throw new AppError(400,'Invalid JSON.');}
    if(!body||Array.isArray(body)||typeof body!=='object')throw new AppError(400,'Send a JSON object.');
   }
   if(method==='POST'&&path==='/api/wix/launch'){
    if(incomingOrigin)throw new AppError(403,'Server-to-server requests only.');limit(ip+':launch',30);
    return json(service.launch(request.headers.get('authorization')?.replace(/^Bearer /,''),body));
   }
   if(method==='POST'&&path==='/api/session/exchange'){limit(ip+':signin',30);return json(service.exchange(body.ticket));}
   if(method==='POST'&&path==='/api/session/demo'){limit(ip+':signin',30);return json(service.demoLogin(body.role));}
   const authorization=request.headers.get('authorization')??'';
   if(!authorization.startsWith('Bearer '))throw new AppError(401,'Sign in to continue.');
   const token=authorization.slice(7),u=service.authenticate(token);
   if(method==='GET'){
    if(path==='/api/calendar')return new Response(exportCalendar(service,u,{teamId:url.searchParams.get('teamId')??'',eventId:url.searchParams.get('eventId')??''}),{headers:{...headers,'Content-Type':'text/calendar; charset=utf-8','Content-Disposition':'attachment; filename="rosterone-schedule.ics"'}});
    if(path==='/api/forms')return json(listForms(service,u));
    if(path==='/api/forms/history')return json(familyFormHistory(service,u));
    if(path==='/api/forms/report')return json(formReport(service,u,url.searchParams.get('id')??''));
    if(path==='/api/me')return json(service.snapshot(u));
    if(path==='/api/director')return json(service.director(u));
    if(path==='/api/staff')return json(staffDirectory(service,u));
    if(path==='/api/uniforms')return json(uniformSummary(service,u,url.searchParams.get('programId')??''));
    if(path==='/api/draft')return json(service.draftView(u,url.searchParams.get('programId')??''));
    if(path==='/api/roster')return json(service.roster(u,url.searchParams.get('teamId')??''));
    if(path==='/api/attendance')return json(service.attendance(u,url.searchParams.get('eventId')??''));
   }
   if(method==='POST'){
    const actions={
     '/api/forms/publish':()=>publishForm(service,u,body),
     '/api/forms/archive':()=>archiveForm(service,u,body),
     '/api/forms/submit':()=>submitForm(service,u,body),
     '/api/session/logout':()=>service.logout(token),
     '/api/programs':()=>createProgram(service,u,body),
     '/api/programs/window':()=>registrationWindow(service,u,body),
     '/api/teams':()=>createTeam(service,u,body),
     '/api/staff':()=>assignCoach(service,u,body),
     '/api/athletes':()=>service.addAthlete(u,body),
     '/api/registrations':()=>service.register(u,body),
     '/api/registrations/approve':()=>service.reviewRegistration(u,body),
     '/api/registrations/withdraw':()=>service.withdraw(u,body),
     '/api/draft':()=>service.draftAction(u,body),
     '/api/events':()=>service.eventSave(u,body),
     '/api/rsvp':()=>service.rsvp(u,body),
     '/api/posts':()=>service.post(u,body),
     '/api/inbox/read':()=>service.markRead(u,body.id??'')
    };
    if(actions[path])return json(actions[path]());
   }
   throw new AppError(404,'Not found.');
  }catch(e){if(e instanceof AppError)return json({error:e.message},e.status);console.error('Request failed:',e.name);return json({error:'Unable to complete this request. Please retry.'},500);}
 };
}

export function createHttpServer(handle,origin){
 return http.createServer(async(req,res)=>{
  try{
   const chunks=[];let bytes=0;
   for await(const chunk of req){bytes+=chunk.length;if(bytes>32768){res.writeHead(413,{'Content-Type':'application/json'});res.end('{"error":"Request too large."}');return;}chunks.push(chunk);}
   const request=new Request(new URL(req.url,origin),{method:req.method,headers:req.headers,...(['GET','HEAD'].includes(req.method)?{}:{body:Buffer.concat(chunks)})});
   const result=await handle(request,{ip:req.socket.remoteAddress??'unknown'});
   res.writeHead(result.status,Object.fromEntries(result.headers));res.end(Buffer.from(await result.arrayBuffer()));
  }catch{res.writeHead(400,{'Content-Type':'application/json'});res.end('{"error":"Invalid request."}');}
 });
}
