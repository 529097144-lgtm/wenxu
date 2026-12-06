param(
    [Parameter(Mandatory)][string]$SdkPackage,
    [Parameter(Mandatory)][string]$OutputDirectory,
    [string]$IconFile
)
$ErrorActionPreference = 'Stop'
$project = Split-Path -Parent $PSScriptRoot
$output = [IO.Path]::GetFullPath($OutputDirectory)
if (Test-Path -LiteralPath $output) { throw '请为便携版指定一个新的输出目录。' }
$sdk = Join-Path $project '.wenxu/desktop-sdk/unpacked'
New-Item -ItemType Directory -Path $sdk -Force | Out-Null
& tar.exe -xf $SdkPackage -C $sdk
if ($LASTEXITCODE) { throw '无法解包 WebView2 SDK。' }

New-Item -ItemType Directory -Path $output | Out-Null
$app = Join-Path $output 'app'
New-Item -ItemType Directory -Path $app | Out-Null
Get-ChildItem -LiteralPath (Join-Path $project 'dist') | Where-Object { $_.Name -notlike '_qa-*' } |
    Copy-Item -Destination $app -Recurse
foreach ($assembly in @('Microsoft.Web.WebView2.Core.dll', 'Microsoft.Web.WebView2.WinForms.dll')) {
    Copy-Item -LiteralPath (Join-Path $sdk "lib/net462/$assembly") -Destination $output
}
Copy-Item -LiteralPath (Join-Path $sdk 'runtimes/win-x64/native/WebView2Loader.dll') -Destination $output
Copy-Item -LiteralPath (Join-Path $sdk 'LICENSE.txt') -Destination (Join-Path $output 'WebView2-LICENSE.txt')

$csc = Join-Path $env:WINDIR 'Microsoft.NET/Framework64/v4.0.30319/csc.exe'
$args = @(
    '/nologo', '/target:winexe', '/platform:x64', '/optimize+', '/codepage:65001',
    "/out:$(Join-Path $output 'Wenxu.exe')",
    '/reference:System.Windows.Forms.dll', '/reference:System.Drawing.dll',
    "/reference:$(Join-Path $output 'Microsoft.Web.WebView2.Core.dll')",
    "/reference:$(Join-Path $output 'Microsoft.Web.WebView2.WinForms.dll')"
)
if ($IconFile) { $args += "/win32icon:$IconFile" }
& $csc @args (Join-Path $PSScriptRoot 'WenxuDesktop.cs')
if ($LASTEXITCODE) { throw '文序桌面版编译失败。' }
Copy-Item -LiteralPath (Join-Path $PSScriptRoot '使用说明.txt') -Destination $output
Get-Item -LiteralPath (Join-Path $output 'Wenxu.exe')
