import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
const mac=process.env.PLATFORM==='mac';
const [edition,root,version,unpacked]=process.argv.slice(2);
const [product,id,profile,unread,port]={
 xh:['XH 专用 Hello16翻译器 Signal','com.hello16.xhoffice.signal','Hello16XHOfficeNative','Hello16XHOffice',28746],
 ys:['Hello Translator Native','com.hellotranslator.native','HelloTranslatorNative','HelloTranslator',8766],
 hello118:['HELLO-118 Signal','com.hello118.signal','Hello118Signal','Hello118',8878]
}[edition];
const source=f=>fs.readFileSync(path.join(root,f),'utf8');
const pkg=JSON.parse(source('package.json'));
assert.equal(pkg.version,version);
assert.equal(pkg.productName,product);
assert.equal(pkg.build.appId,id);
assert.equal(pkg.build.nsis.deleteAppDataOnUninstall,false);
assert.equal(JSON.parse(source('config/production.json')).updatesEnabled,false);
assert(source('app/startup_config.main.ts').includes(id));
assert(source('app/user_config.main.ts').includes("'"+profile+"'"));
const main=source('app/main.main.ts');
for(const marker of ["'"+unread+"'",'--hello-profile=','hello:export-chats','hello:cached-chinese','127.0.0.1:'+port+'/translation-cache'])assert(main.includes(marker),marker);
const header=source('ts/components/conversation/ConversationHeader.dom.tsx');
assert(header.includes('hello-refresh-translation'));
if(mac||edition==='xh')assert(!header.includes('helloCheckSignalUpdate'));
const mod=f=>import(pathToFileURL(path.resolve(root,f)).href);
const {hasHanAttachmentCaption:blocked}=await mod('ts/util/helloAttachmentCaption.dom.ts');
assert(blocked('中文',[{}])&&blocked('',[{caption:'中文'}])&&!blocked('English',[{}]));
for(const file of ['ts/models/conversations.preload.ts','ts/state/ducks/composer.preload.ts'])assert(source(file).includes('hasHanAttachmentCaption'));
let requests=0,unsafe=false;
globalThis.fetch=async(url,options)=>{
 assert.equal(url,'http://127.0.0.1:'+port+'/translate');
 const body=JSON.parse(options.body);
 requests++;
 return {ok:true,json:async()=>({valid:true,auto_send:unsafe,translatedText:body.target==='zh-Hans'?'你好':'Hello'})};
};
const {smartTranslate}=await mod('app/hello_translate_scheduler.main.ts');
assert.equal(await smartTranslate('Hello','zh'),'你好');
assert.equal(await smartTranslate('Hello','zh'),'你好');
assert.equal(await smartTranslate('你好','en'),'Hello');
assert.equal(requests,2);
unsafe=true;
await assert.rejects(smartTranslate('Fail safely','zh'));
if(unpacked){
 const asar=createRequire(path.resolve(root,'package.json'))('@electron/asar');
 if(mac){
  const exe=path.join(unpacked,'Contents','MacOS',product);
  assert(fs.statSync(exe).size>10000);
  assert(source('app/user_config.main.ts').includes("process.platform === 'darwin'"));
 }else assert(fs.statSync(path.join(unpacked,product+'.exe')).size>1e8);
 const f=path.join(unpacked,mac?'Contents/Resources':'resources','app.asar');
 const read=name=>asar.extractFile(f,path.normalize(name)).toString();
 const meta=JSON.parse(read('package.json'));
 assert.equal(meta.version,version);assert.equal(meta.productName,product);
 assert.equal(JSON.parse(read('config/production.json')).updatesEnabled,false);
 const mainBundle=read('bundles/main.js'),preload=read('bundles/preload/main.js');
 for(const k of [profile,'127.0.0.1:'+port+'/translate','127.0.0.1:'+port+'/translation-cache','--hello-profile=','hello:export-chats'])assert(mainBundle.includes(k),k);
 for(const k of ['hello-refresh-translation','hello:cached-chinese'])assert(preload.includes(k),k);
 if(mac||edition==='xh')assert(!(mainBundle+preload).includes('hello:check-signal-update'));
 const files=asar.listPackage(f).filter(x=>x.endsWith('.node'));
 for(const k of ['libsignal-client','libringrtc','sqlcipher',...(mac?['clonefile','mute-state-change','mac-screen-share','fs-xattr']:['windows-ucv','simple-windows-notifications'])]){
  const file=files.find(x=>x.includes(k));assert(file,k);
  assert(fs.statSync(path.join(f+'.unpacked',file)).size>1024);
 }
}
console.log('Verified',edition,version,unpacked?'packaged':'source');
