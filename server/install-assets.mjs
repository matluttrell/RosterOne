import {deflateSync} from 'node:zlib';

// Generated from simple geometric artwork: no external font, image or dependency.
function crc32(bytes){let n=0xffffffff;for(const b of bytes){n^=b;for(let k=0;k<8;k++)n=(n>>>1)^((n&1)?0xedb88320:0);}return (n^0xffffffff)>>>0;}
function chunk(name,data){const type=Buffer.from(name),size=Buffer.alloc(4),crc=Buffer.alloc(4);size.writeUInt32BE(data.length);crc.writeUInt32BE(crc32(Buffer.concat([type,data])));return Buffer.concat([size,type,data,crc]);}
export function appIcon(size){
 const rows=Buffer.alloc((size*3+1)*size),navy=[16,40,63],gold=[243,199,88];
 const glyph=['11110000100','10001001100','10001000100','11110000100','10100000100','10010000100','10001001110'];
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const u=x/size,v=y/size,gx=Math.floor((u-.25)/.045),gy=Math.floor((v-.34)/.045);
  const ring=Math.abs(Math.hypot(u-.5,v-.5)-.39)<.009;
  const ink=ring||(gx>=0&&gx<11&&gy>=0&&gy<7&&glyph[gy][gx]==='1');
  const offset=y*(size*3+1)+1+x*3;rows.set(ink?gold:navy,offset);
 }
 const header=Buffer.alloc(13);header.writeUInt32BE(size);header.writeUInt32BE(size,4);header[8]=8;header[9]=2;
 return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',header),chunk('IDAT',deflateSync(rows)),chunk('IEND',Buffer.alloc(0))]);
}
const manifest={id:'/',name:'RosterOne · RCYL Clubhouse',short_name:'RosterOne',description:'Your Russell County Youth League clubhouse.',start_url:'/',scope:'/',display:'standalone',background_color:'#10283f',theme_color:'#10283f',lang:'en',icons:[192,512].map(size=>({src:`/icons/rosterone-${size}.png`,sizes:`${size}x${size}`,type:'image/png',purpose:'any maskable'}))};
export const installAssets=new Map([['/manifest.webmanifest',{body:JSON.stringify(manifest),type:'application/manifest+json'}],...[180,192,512].map(size=>[`/icons/rosterone-${size}.png`,{body:appIcon(size),type:'image/png'}])]);
export function installAssetResponse(request){
 if(request.method!=='GET')return null;
 const asset=installAssets.get(new URL(request.url).pathname);
 return asset?new Response(asset.body,{headers:{'Content-Type':asset.type,'Cache-Control':'public, max-age=3600','X-Content-Type-Options':'nosniff'}}):null;
}
