# Unofficial Signal Desktop modifications for Hello16

These independent AGPLv3 builds are unaffiliated with Signal. The modifications add local translation integration, manual sending safeguards, separate profiles, unread status and local export support for XH, YS and HELLO-118. The Hub, local service, accounts and credentials are not distributed here. The code in this repository was modified on 2026-12-30. See LICENSE and the notices in the upstream source.

## Corresponding source and build instructions

Each release links the exact tagged Signal Desktop source and this repository at the build revision. Use the release version in place of VERSION. Clone https://github.com/signalapp/Signal-Desktop.git at tag vVERSION, then apply patches/xh.patch, patches/ys.patch or patches/hello118.patch separately with git apply --index. The platform scripts also disable upstream updates and apply the platform-specific packaging changes. All patch files, build scripts and test inputs are included in the source archives on each release.

To reproduce the complete process, use the workflow definitions in .github/workflows/signal.yml and mac.yml on clean Windows x64 or macOS ARM64 runners. Set SIGNAL_TAG to vVERSION and RUNNER_TEMP to an empty temporary directory. Install Node as specified in the upstream package.json. With the upstream checkout at D:\sg for Windows or $RUNNER_TEMP/sg for Mac, from this repository run ./build.ps1 -Source D:\sg in PowerShell 7 or bash build-mac.sh on Mac. The scripts require GITHUB_ACTIONS=true and CI=true and apply the patches themselves. See the workflows for environment setup. No publishing key is needed to compile. The release signature covers the artifact digest and platform. It does not provide Windows Authenticode or Apple Developer ID signing.

Windows packages contain shared files plus per-edition files and an expansion script. Mac packages contain unsigned test bundles only. Do not use the Mac builds for production. Automated checks do not include live account tests.
