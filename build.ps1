$ErrorActionPreference = 'Stop'
$fx = "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319"
$out = Join-Path $PSScriptRoot 'dist'
$cache = Join-Path $PSScriptRoot '.cache'
$zip = Join-Path $cache 'sdk.zip'
$version = '1.0.2903.40'
New-Item -ItemType Directory -Force -Path $cache,$out | Out-Null
if (!(Test-Path "$fx\csc.exe")) { throw '需要 Windows x64 和 .NET Framework 4.8' }
if (!(Test-Path $zip)) {
    $url = "https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/$version/microsoft.web.webview2.$version.nupkg"
    Invoke-WebRequest -UseBasicParsing -Uri $url -OutFile "$zip.part"
    Move-Item "$zip.part" $zip -Force
}
if ((Get-FileHash $zip).Hash -ne 'EF128016DD1E51C59178C827ED5B8AA3322C57AFA8675D930F8109505542AD74') {
    throw 'WebView2 SDK 校验失败。请检查并移除 .cache/sdk.zip 后重新下载。'
}
Add-Type -AssemblyName System.IO.Compression.FileSystem
$archive = [IO.Compression.ZipFile]::OpenRead($zip)
try {
    foreach ($name in 'lib/net462/Microsoft.Web.WebView2.Core.dll','lib/net462/Microsoft.Web.WebView2.Wpf.dll','runtimes/win-x64/native/WebView2Loader.dll') {
        $entry = $archive.GetEntry($name)
        [IO.Compression.ZipFileExtensions]::ExtractToFile($entry,(Join-Path $out $entry.Name),$true)
    }
} finally { $archive.Dispose() }
Push-Location "$PSScriptRoot\src"
try {
    $assets = 'index.html','style.css','theme.css','bridge.js','protocol.js','settings.js','editor.js','app.js','macro.js','motion.js','mouse.png','top.png','control-round.woff2'
    $res = $assets | ForEach-Object { "/resource:$_,$_" }
    $refs = 'WindowsBase','PresentationCore','PresentationFramework' | ForEach-Object { "/r:$fx\WPF\$_.dll" }
    & "$fx\csc.exe" /nologo /target:winexe /win32icon:Incott.ico /platform:x64 /optimize+ "/out:$out\IncottTwoPro.exe" /r:System.Web.Extensions.dll "/r:$out\Microsoft.Web.WebView2.Core.dll" "/r:$out\Microsoft.Web.WebView2.Wpf.dll" /r:System.Xaml.dll @refs @res Client.cs Engine.cs Receiver.cs Board.cs Version.cs ProfileStore.cs
    if ($LASTEXITCODE) { throw '编译失败' }
} finally { Pop-Location }
foreach ($file in 'LICENSE','README.md','DISCLAIMER.md','WebView2-LICENSE.txt','WebView2-NOTICE.txt','MIT-reference.txt','Font-LICENSE.txt') {
    Copy-Item (Join-Path $PSScriptRoot $file) $out -Force
}
Write-Host "已生成 $out\IncottTwoPro.exe"
