import {readFileSync,readdirSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const files=[...readdirSync(resolve(root,'public')).filter(n=>n.endsWith('.js')).map(n=>'public/'+n),...readdirSync(resolve(root,'server')).filter(n=>n.endsWith('.mjs')).map(n=>'server/'+n),'wix/rosterone.web.js','wix/app-page.js'];
for(const f of files){const result=spawnSync(process.execPath,['--check',resolve(root,f)],{encoding:'utf8'});if(result.status!==0)throw Error(f+' failed syntax check: '+result.stderr);}
const html=readFileSync(resolve(root,'public/index.html'),'utf8');
const ids=[...html.matchAll(/id="([^"]+)"/g)].map(m=>m[1]);
if(new Set(ids).size!==ids.length)throw Error('Duplicate static HTML IDs');
for(const f of files){const source=readFileSync(resolve(root,f),'utf8');if(/@floot|FLOOT_DATABASE_URL/.test(source))throw Error('Unexpected provider dependency: '+f);}
console.log('Syntax: passed for '+files.length+' files. Static HTML IDs: unique. No Floot runtime imports.');
