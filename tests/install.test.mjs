import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {inflateSync} from 'node:zlib';
import vm from 'node:vm';
import {protectPreview} from '../server/preview-gate.mjs';
import {installAssetResponse} from '../server/install-assets.mjs';
const origin='https://preview.example.com';
test('installation metadata is available without exposing preview data',async()=>{
 let reached=false;const gate=protectPreview(()=>{reached=true;return new Response('private');},{origin,password:'test-only-preview-password-12345'});
 const manifest=await(await gate(new Request(origin+'/manifest.webmanifest'))).json();
 assert.equal(manifest.display,'standalone');assert.equal(manifest.start_url,'/');assert.equal(manifest.id,'/');
 for(const icon of manifest.icons){const response=await gate(new Request(origin+icon.src));assert.equal(response.status,200);assert.equal(response.headers.get('content-type'),'image/png');}
 for(const path of ['/','/api/me','/api/calendar','/install.js','/icons/private.sqlite','/manifest.webmanifest/private'])assert.equal((await gate(new Request(origin+path))).status,401);
 assert.equal(reached,false);
 assert.equal(installAssetResponse(new Request(origin+'/manifest.webmanifest',{method:'POST'})),null);
});
test('home screen PNGs decode at required dimensions',async()=>{
 for(const size of [180,192,512]){
  const png=Buffer.from(await installAssetResponse(new Request(origin+`/icons/rosterone-${size}.png`)).arrayBuffer());
  assert.equal(png.readUInt32BE(16),size);assert.equal(png.readUInt32BE(20),size);
  assert.equal(png.subarray(1,4).toString(),'PNG');let offset=8,compressed=[];
  while(offset<png.length){const length=png.readUInt32BE(offset),type=png.subarray(offset+4,offset+8).toString();if(type==='IDAT')compressed.push(png.subarray(offset+8,offset+8+length));offset+=12+length;}
  assert.equal(inflateSync(Buffer.concat(compressed)).length,(size*3+1)*size);
 }
});
test('install prompt is consumed once and offline state follows connectivity',async()=>{
 const handlers={},elements=Object.fromEntries(['#install-app','#install-help','#connection-state'].map(id=>[id,{hidden:true,addEventListener(type,fn){this[type]=fn;}}]));
 const navigator={onLine:true};const window={matchMedia:()=>({matches:false}),addEventListener:(type,fn)=>handlers[type]=fn};
 vm.runInNewContext(readFileSync(new URL('../public/install.js',import.meta.url),'utf8'),{window,navigator,document:{querySelector:id=>elements[id]}});
 assert.equal(elements['#install-help'].hidden,false);assert.equal(elements['#connection-state'].hidden,true);
 navigator.onLine=false;handlers.offline();assert.equal(elements['#connection-state'].hidden,false);
 navigator.onLine=true;handlers.online();assert.equal(elements['#connection-state'].hidden,true);
 let prompts=0,prevented=false;handlers.beforeinstallprompt({preventDefault(){prevented=true;},async prompt(){prompts++;},userChoice:Promise.resolve({outcome:'dismissed'})});
 assert(prevented);assert.equal(elements['#install-app'].hidden,false);await elements['#install-app'].click();await elements['#install-app'].click();assert.equal(prompts,1);
 handlers.appinstalled();assert.equal(elements['#install-help'].hidden,true);
});
