import fs from 'node:fs';
import assert from 'node:assert/strict';
const edit=(file,transform)=>{
 const s=fs.readFileSync(file,'utf8'),out=transform(s);
 assert.notEqual(s,out,'Incompatible Mac adaptation: '+file);
 fs.writeFileSync(file,out);
};
edit('app/user_config.main.ts',s=>s.replace("} else if (process.platform === 'win32') {","} else if (process.platform === 'darwin') {"));
if(process.argv[2]!=='xh'){
 edit('ts/components/conversation/ConversationHeader.dom.tsx',s=>s.split('\n').filter(line=>!line.includes('helloCheckSignalUpdate')).join('\n'));
}
edit('package.json',s=>{
 const pkg=JSON.parse(s);
 pkg.packageManager='pnpm@'+pkg.devEngines.packageManager.version;
 delete pkg.build.mac.sign;
 delete pkg.build.mac.signInstaller;
 delete pkg.build.mac.publish;
 delete pkg.build.afterSign;
 pkg.build.mac.identity=null;
 pkg.build.mac.notarize=false;
 return JSON.stringify(pkg,null,2)+'\n';
});

if (process.argv[2]==='xh') {
 // Electron Builder skips the empty app-level locale directories in a custom
 // Electron distribution. Chromium language packs live inside the framework.
 edit('scripts/copy-language-packs.mts',s=>s.replace(
   '  const electronLocales = new Set(await fse.readdir(localesPath));',
   "  if (electronPlatformName === 'darwin') await fse.ensureDir(path.join(localesPath, defaultLocale));\n  const electronLocales = new Set(await fse.readdir(localesPath));"
 ));
}
if(process.argv[2]!=='xh'){
 edit('app/main.main.ts',s=>s
  .replace("import { checkHelloSignalUpdate } from './hello_signal_update.main.js';",'')
  .replace(/  ipc\.handle\('hello:check-signal-update',[\s\S]*?(?=  ipc\.handle\('hello:cached-chinese')/,''));
 for(const f of ['ts/window.d.ts','ts/windows/main/phase0-sandbox.sandbox.ts']){
  edit(f,s=>s.split('\n').filter(line=>!line.includes('helloCheckSignalUpdate')).join('\n'));
 }
}
