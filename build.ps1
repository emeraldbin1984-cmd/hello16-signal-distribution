param([Parameter(Mandatory)][string]$Source)
$ErrorActionPreference='Stop'
$PSNativeCommandUseErrorActionPreference=$true
$repo=$PSScriptRoot
if(!$env:GITHUB_ACTIONS -or $Source -ne 'D:\sg' -or $env:SIGNAL_TAG -cnotmatch '^v\d+\.\d+\.\d+$'){throw 'Use a fresh hosted runner'}
$version=$env:SIGNAL_TAG.Substring(1)
Set-Location $Source
$sha=git rev-parse HEAD
$env:SOURCE_DATE_EPOCH=git show -s --format=%ct HEAD
$meta=Get-Content package.json -Raw | ConvertFrom-Json
$pn=$meta.devEngines.packageManager.version
if($pn -notmatch '^\d+\.\d+\.\d+$' -or $meta.devEngines.packageManager.name -ne 'pnpm'){throw 'Unexpected package manager'}
$editions='xh','ys','hello118'
foreach($edition in $editions){git apply --check "$repo/patches/$edition.patch"}
npm install -g "pnpm@$pn" --ignore-scripts --no-audit --no-fund
if((pnpm --version) -ne $pn){throw 'Wrong pnpm version'}
pnpm install --frozen-lockfile --ignore-scripts --reporter=append-only
pnpm --filter @signalapp/types run build
pnpm --dir packages/mock-server run build:protobuf
pnpm --filter @signalapp/windows-ucv run build
$gyp=Get-ChildItem node_modules/.pnpm/node-gyp@*/node_modules/node-gyp/bin/node-gyp.js | Select-Object -First 1
if(!$gyp){throw 'node-gyp not found'}
node $gyp.FullName rebuild --directory packages/windows-ucv --arch=x64
node node_modules/electron/install.js
$ring=(Get-Item node_modules/@signalapp/ringrtc).FullName
Push-Location $ring
$env:npm_package_json=Join-Path $ring 'package.json'
$env:npm_package_version=(Get-Content package.json -Raw | ConvertFrom-Json).version
node scripts/fetch-prebuild.js
Remove-Item Env:npm_package_json,Env:npm_package_version
Pop-Location
pnpm run build:acknowledgments
$cfg=Get-Content config/production.json -Raw | ConvertFrom-Json
if ($cfg.updatesEnabled -isnot [bool]) {throw 'Upstream update configuration changed'}
$cfg.updatesEnabled=$false
$cfg | ConvertTo-Json -Depth 64 | Set-Content config/production.json -Encoding utf8
$env:CSC_IDENTITY_AUTO_DISCOVERY='false'
# electron-builder runs pnpm --workspace-root exec pwd. The Git Bash
# pwd on hosted Windows returns /d/sg, which is not a Windows path.
$env:npm_config_user_agent="pnpm/$pn"
$env:Path="$Source\node_modules\.bin;$env:Path"
"@echo %CD%" | Set-Content node_modules/.bin/pwd.cmd -Encoding ascii
$rootPath=pnpm --workspace-root exec pwd
Write-Host "pnpm workspace: $rootPath"
$dir='D:\candidates'
New-Item -ItemType Directory $dir | Out-Null
foreach($edition in $editions){
 Write-Host "::group::Build $edition for $version"
 $patch="$repo/patches/$edition.patch"
 git apply --index $patch
 node "$repo/test.mjs" $edition $Source $version
 pnpm run generate
 pnpm run check:types
 node -e 'const fs=require("fs"),p=require("./package.json");p.packageManager="pnpm@"+p.devEngines.packageManager.version;fs.writeFileSync("package.json",JSON.stringify(p,null,2))'
 $env:NODE_OPTIONS='--import=tsx'
 $output="$dir\$edition"
 ./node_modules/.bin/electron-builder.cmd --win --x64 --dir --publish never --config.extraMetadata.environment=production "--config.directories.output=$output" --config.npmRebuild=false --config.win.signExecutable=false "--config.electronDist=$Source\node_modules\electron\dist"
 Remove-Item Env:NODE_OPTIONS
 node "$repo/test.mjs" $edition $Source $version "$output/win-unpacked"
 git restore --worktree -- package.json
 git apply --reverse --index $patch
 Write-Host "::endgroup::"
}
Set-Location $repo
New-Item -ItemType Directory deliver | Out-Null
node ./collect.mjs $dir $version $sha
$archive=Join-Path $repo "deliver\Signal-$version.7z"
Push-Location "$dir\verified"
7z a -t7z -mx=3 -mmt=2 -bd $archive '.\*'
7z t -bd $archive
Pop-Location
if((Get-Item $archive).Length -gt 410MB){throw 'Artifact larger than expected; upload stopped'}
"Signal $version ($sha) · XH, YS, HELLO-118 · SHA256 $((Get-FileHash $archive).Hash)" >> $env:GITHUB_STEP_SUMMARY
