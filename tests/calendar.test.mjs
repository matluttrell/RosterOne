import test from 'node:test';
import assert from 'node:assert/strict';
import {openDatabase,seedDemo} from '../server/database.mjs';
import {LeagueService} from '../server/service.mjs';
import {createHandler} from '../server/http.mjs';
import {exportCalendar,foldLine} from '../server/calendar.mjs';
function fixture(t){const db=openDatabase();seedDemo(db);t.after(()=>db.close());const s=new LeagueService(db,{demo:true});return {s,parent:s.one("SELECT * FROM users WHERE id='parent-demo'"),admin:s.one("SELECT * FROM users WHERE id='admin-demo'")};}
test('calendar exports only visible team events and no private athlete details',t=>{
 const {s,parent,admin}=fixture(t);s.eventSave(admin,{teamId:'comets',opponent:'Other team',field:'Field 4',startsAt:'2027-05-01T18:00:00Z',endsAt:'2027-05-01T20:00:00Z'});
 const calendar=exportCalendar(s,parent);assert.match(calendar,/Bears vs Falcons/);assert(!calendar.includes('Other team'));assert(!calendar.includes('Morgan'));assert(!calendar.includes('2017-04-12'));assert(!calendar.includes('parent-demo'));
 assert.throws(()=>exportCalendar(s,parent,{teamId:'comets'}),e=>e.status===404);
 assert.throws(()=>exportCalendar(s,parent,{eventId:'not-mine'}),e=>e.status===404);
});
test('calendar preserves event identity and increments sequence for cancellations',t=>{
 const {s,parent,admin}=fixture(t),before=exportCalendar(s,parent),event=s.one("SELECT * FROM events WHERE id='opening-game'");
 s.eventSave(admin,{id:event.id,revision:event.revision,teamId:event.team_id,opponent:event.opponent,field:event.field,startsAt:event.starts_at,endsAt:event.ends_at,status:'cancelled'});
 const after=exportCalendar(s,parent);assert.equal(before.match(/UID:(.+)/)[1],after.match(/UID:(.+)/)[1]);assert.match(after,/SEQUENCE:2/);assert.match(after,/STATUS:CANCELLED/);assert.match(after,/SUMMARY:CANCELLED: Bears/);
});
test('calendar escaping prevents extra properties and folds Unicode by bytes',t=>{
 const {s,parent}=fixture(t);s.run("UPDATE events SET opponent=? WHERE id='opening-game'",'A;B,C\\D\r\nATTENDEE:evil');
 const calendar=exportCalendar(s,parent);assert(!calendar.includes('\r\nATTENDEE:'));assert.match(calendar,/A\\;B\\,C\\\\D\\nATTENDEE:evil/);
 const value='SUMMARY:'+ '⚾'.repeat(100),folded=foldLine(value);for(const line of folded.split('\r\n'))assert(Buffer.byteLength(line)<=75);assert.equal(folded.replace(/\r\n /g,''),value);
});
test('calendar download requires a session and sends private attachment headers',async t=>{
 const {s}=fixture(t),handle=createHandler(s),url='http://127.0.0.1:4311/api/calendar';
 assert.equal((await handle(new Request(url))).status,401);
 const {token}=s.demoLogin('parent'),response=await handle(new Request(url,{headers:{authorization:'Bearer '+token}}));
 assert.equal(response.status,200);assert.match(response.headers.get('content-type'),/text\/calendar/);assert.equal(response.headers.get('cache-control'),'no-store');assert.match(response.headers.get('content-disposition'),/attachment/);assert.match(await response.text(),/BEGIN:VCALENDAR/);
});
