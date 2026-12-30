param([Parameter(Mandatory)][ValidateSet('xh','ys','hello118')][string]$Edition)
$ErrorActionPreference='Stop'
$m=Get-Content -LiteralPath "$PSScriptRoot/manifest.json" -Raw -Encoding UTF8 | ConvertFrom-Json
if($m.version -notmatch '^\d+\.\d+\.\d+$'){throw 'Invalid version'}
$out=Join-Path $PSScriptRoot "$Edition-$($m.version)"
New-Item -ItemType Directory -Path $out | Out-Null
foreach($entry in $m.files.PSObject.Properties){
 $parts=$entry.Name.Split('/',2)
 if($parts[0] -notin 'shared',$Edition){continue}
 if($parts[1] -match '(^|/)\.\.(/|$)|[:\\]|^/'){throw 'Invalid path'}
 $file=Join-Path $PSScriptRoot $entry.Name
 if((Get-FileHash -LiteralPath $file).Hash -ne $entry.Value){throw "Invalid file $file"}
 $dest=Join-Path $out $parts[1]
 New-Item -Type Directory -Path (Split-Path $dest) -Force | Out-Null
 Copy-Item -LiteralPath $file -Destination $dest
}
@{version=$m.version}|ConvertTo-Json -Compress | Set-Content "$out/hello-signal-version.json" -Encoding ascii
Write-Output "Unsigned test candidate only: $out"
