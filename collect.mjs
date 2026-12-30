import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
const [dir,version,commit]=process.argv.slice(2);
const editions=['xh','ys','hello118'],out=path.join(dir,'verified');
const roots=editions.map(e=>path.join(dir,e,'win-unpacked'));
const map=new Map();
for(const [i,root] of roots.entries()){
 for(const name of fs.readdirSync(root,{recursive:true})){
  const file=path.join(root,name),stat=fs.lstatSync(file);
  if(stat.isDirectory())continue;
  assert(stat.isFile()&&!stat.isSymbolicLink());
  const key=name.replaceAll('\\','/');
  assert(/^(locales\/[^/]+\.pak|resources\/(?:app\.asar|default_app\.asar|app\.asar\.unpacked\/.+)|[^/]+\.(?:dll|bin|pak|dat|txt|html|exe|json)|version)$/.test(key),key);
  assert(!/password|passcode|google-team|office-google|credentials|\.sqlite|\.pem|\.key$|\.dpapi|\.env$|\.pfx|user-data/i.test(key),key);
  if(key.startsWith('resources/app.asar.unpacked/'))assert(/\.(node|ico)$/.test(key),key);
  if(key.endsWith('.json'))assert.equal(key,'vk_swiftshader_icd.json');
  const digest=crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
  if(!map.has(key))map.set(key,[]);
  map.get(key).push({edition:editions[i],file,digest});
 }
}
const files={};
for(const [key,items] of map){
 const common=items.length===editions.length&&items.every(i=>i.digest===items[0].digest);
 for(const {edition,file,digest} of common?items.slice(0,1):items){
  const name=(common?'shared':edition)+'/'+key;
  const dest=path.join(out,name);
  fs.mkdirSync(path.dirname(dest),{recursive:true});
  fs.copyFileSync(file,dest);
  files[name]=digest;
 }
}
fs.writeFileSync(path.join(out,'manifest.json'),JSON.stringify({version,commit,files},null,2));
fs.copyFileSync(new URL('./expand.ps1',import.meta.url),path.join(out,'expand.ps1'));
