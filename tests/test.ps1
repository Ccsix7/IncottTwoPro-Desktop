$ErrorActionPreference = 'Stop'
$base = Split-Path $PSScriptRoot
$out = Join-Path $base '.cache\tests'
New-Item -ItemType Directory -Force -Path $out | Out-Null
& "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo "/out:$out\mock.exe" /r:System.Web.Extensions.dll "$base\src\Board.cs" "$base\src\Engine.cs" "$PSScriptRoot\Mock.cs"
if ($LASTEXITCODE) { throw 'Build failed' }
& "$out\mock.exe"
if ($LASTEXITCODE) { throw 'Test failed' }
