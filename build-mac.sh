#!/bin/bash
set -euo pipefail
[[ "$(uname -sm)" == "Darwin arm64" && "${GITHUB_ACTIONS:-}" == true ]]
repo="$PWD"
cd "$RUNNER_TEMP/sg"
export PLATFORM=mac SKIP_SIGNING_SCRIPT=1
export SOURCE_DATE_EPOCH="$(git show -s --format=%ct HEAD)"
version="${SIGNAL_TAG#v}"
pn="$(node -p 'require("./package.json").devEngines.packageManager.version')"
[[ "$pn" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]
for e in xh ys hello118; do git apply --check "$repo/patches/$e.patch"; done
npm install -g "pnpm@$pn" --ignore-scripts --no-audit --no-fund
[[ "$(pnpm --version)" == "$pn" ]]
pnpm install --frozen-lockfile --ignore-scripts --reporter=append-only
pnpm --filter @signalapp/types run build
pnpm --dir packages/mock-server run build:protobuf
pnpm --filter @signalapp/windows-ucv run build
gyp=(node_modules/.pnpm/node-gyp@*/node_modules/node-gyp/bin/node-gyp.js)
for module in packages/clonefile packages/mute-state-change node_modules/fs-xattr; do
 node "${gyp[0]}" rebuild --directory "$module" --arch=arm64
done
node node_modules/electron/install.js
(
 cd node_modules/@signalapp/ringrtc
 export npm_package_json="$(pwd)/package.json"
 export npm_package_version="$(node -p 'require("./package.json").version')"
 node scripts/fetch-prebuild.js
)
pnpm run build:acknowledgments
node -e 'const fs=require("fs"),f="config/production.json",c=require("./"+f);if(typeof c.updatesEnabled!=="boolean")throw Error("config");c.updatesEnabled=false;fs.writeFileSync(f,JSON.stringify(c,null,2))'
mkdir -p "$RUNNER_TEMP/apps" "$repo/deliver"
git rev-parse HEAD > "$RUNNER_TEMP/apps/upstream.txt"
for e in xh ys hello118; do
 echo "::group::Build $e $version for Apple silicon"
 git apply --index "$repo/patches/$e.patch"
 node "$repo/mac-adapt.mjs" "$e"
 node "$repo/test.mjs" "$e" "$PWD" "$version"
 pnpm run generate
 pnpm run check:types
 out="$RUNNER_TEMP/out-$e"
 NODE_OPTIONS='--import=tsx' ./node_modules/.bin/electron-builder --mac --arm64 --dir --publish never --config.extraMetadata.environment=production "--config.directories.output=$out" --config.npmRebuild=false "--config.electronDist=$PWD/node_modules/electron/dist"
 app=("$out"/mac*/*.app)
 [[ "${#app[@]}" == 1 && -d "${app[0]}" ]]
 node "$repo/test.mjs" "$e" "$PWD" "$version" "${app[0]}"
 plist="${app[0]}/Contents/Info.plist"
 [[ "$(plutil -extract CFBundleIdentifier raw "$plist")" == "$(node -p 'require("./package.json").build.appId')" ]]
 [[ "$(plutil -extract CFBundleShortVersionString raw "$plist")" == "$version" ]]
 lipo "${app[0]}/Contents/MacOS/$(plutil -extract CFBundleExecutable raw "$plist")" -verify_arch arm64
 find "${app[0]}/Contents/Resources/app.asar.unpacked" -name '*.node' -print0 | while IFS= read -r -d '' native; do lipo "$native" -verify_arch arm64; done
 mkdir -p "$RUNNER_TEMP/apps/$e"
 mv "${app[0]}" "$RUNNER_TEMP/apps/$e/"
 git restore --worktree -- package.json app/main.main.ts ts/window.d.ts ts/windows/main/phase0-sandbox.sandbox.ts app/user_config.main.ts ts/components/conversation/ConversationHeader.dom.tsx
 git apply --reverse --index "$repo/patches/$e.patch"
 echo "::endgroup::"
done
cd "$RUNNER_TEMP/apps"
archive="$repo/deliver/Signal-$version-arm64.tar.xz"
COPYFILE_DISABLE=1 tar -cf - xh ys hello118 upstream.txt | xz -T2 -3 > "$archive"
xz -t "$archive"
echo "Signal $version Apple silicon SHA256 $(shasum -a 256 "$archive" | cut -d' ' -f1)" >> "$GITHUB_STEP_SUMMARY"
