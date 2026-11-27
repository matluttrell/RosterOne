import {createHash} from 'node:crypto';
import {AppError} from './service.mjs';
const stamp=v=>new Date(v).toISOString().replace(/[-:]/g,'').replace(/\.\d{3}Z$/,'Z');
const escape=v=>String(v).replace(/\\/g,'\\\\').replace(/\r\n|\r|\n/g,'\\n').replace(/;/g,'\\;').replace(/,/g,'\\,').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g,'');
export function foldLine(line){let result='',part='';for(const char of line){if(Buffer.byteLength(part+char)>75){result+=part+'\r\n';part=' ';}part+=char;}return result+part;}
export function exportCalendar(s,u,{teamId='',eventId=''}={}){
 const snapshot=s.snapshot(u);
 if(teamId&&!snapshot.teams.some(t=>t.id===teamId))throw new AppError(404,'Team not found.');
 let events=snapshot.events.filter(e=>!teamId||e.team_id===teamId);
 if(eventId){events=events.filter(e=>e.id===eventId);if(!events.length)throw new AppError(404,'Event not found.');}
 const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//RosterOne//League Calendar//EN','CALSCALE:GREGORIAN'];
 for(const e of events){const uid=createHash('sha256').update(u.league_id+':'+e.id).digest('hex');lines.push('BEGIN:VEVENT',`UID:${uid}@rosterone`, `DTSTAMP:${stamp(s.now())}`,`DTSTART:${stamp(e.starts_at)}`,`DTEND:${stamp(e.ends_at)}`,`SEQUENCE:${e.revision}`,`STATUS:${e.status==='cancelled'?'CANCELLED':'CONFIRMED'}`,'CLASS:PRIVATE',`SUMMARY:${escape((e.status==='cancelled'?'CANCELLED: ':'')+e.team_name+' vs '+e.opponent)}`,`LOCATION:${escape(e.field)}`,`DESCRIPTION:${escape('Downloaded from RosterOne. This is a snapshot, not a live subscription. Check the app for schedule changes.')}`,'END:VEVENT');}
 lines.push('END:VCALENDAR');return lines.map(foldLine).join('\r\n')+'\r\n';
}
