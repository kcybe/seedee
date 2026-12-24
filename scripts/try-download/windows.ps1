# The Windows installer, run as somebody would for themselves, then the app used through its real window. For try.yml.
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
Set-Location (Join-Path $PSScriptRoot '../..')
$work = Join-Path ([IO.Path]::GetTempPath()) "seedee-try-$PID"
New-Item -ItemType Directory -Force $work, shots | Out-Null
$setup = (Resolve-Path download\*-setup.exe).Path
$app = "$env:LOCALAPPDATA\Seedee\seedee.exe"

Write-Host '::group::As downloaded'
# what a browser leaves on what it downloads
Set-Content -Path $setup -Stream Zone.Identifier -Value "[ZoneTransfer]`r`nZoneId=3"
Get-Content -Path $setup -Stream Zone.Identifier
Write-Host "Signature: $((Get-AuthenticodeSignature $setup).Status)"
$manifest = [regex]::Match([Text.Encoding]::ASCII.GetString([IO.File]::ReadAllBytes($setup)), 'requestedExecutionLevel\s+level="(\w+)"').Groups[1].Value
if ($manifest -ne 'asInvoker') { throw "The installer asks for '$manifest', so it may want admin rights" }
Write-Host 'ok   the installer asks for no admin rights'

# Opening a marked file asks first, and waits for an answer: seen from outside, in a process of its own, then dropped.
$asking = Start-Process pwsh -ArgumentList '-NoProfile', '-Command', "Start-Process '$setup' -ArgumentList '/S' -Wait" -PassThru
Start-Sleep 15
try {
  Add-Type -AssemblyName System.Windows.Forms, System.Drawing
  $screen = [Windows.Forms.SystemInformation]::VirtualScreen
  $picture = [Drawing.Bitmap]::new($screen.Width, $screen.Height)
  [Drawing.Graphics]::FromImage($picture).CopyFromScreen($screen.Location, [Drawing.Point]::Empty, $screen.Size)
  $picture.Save("$PWD\shots\1-first-open.png")
} catch { Write-Host "(no picture of the screen: $_)" }
Write-Host "What the first opening shows:"
Get-Process | Where-Object MainWindowTitle | ForEach-Object { Write-Host "  $($_.Name): $($_.MainWindowTitle)" }
Write-Host "Installed without an answer: $(Test-Path $app)"
taskkill /PID $asking.Id /T /F 2>&1 | Out-Null
$global:LASTEXITCODE = 0
# what “Run anyway” does: the mark goes
Unblock-File $setup
$installing = Start-Process $setup -ArgumentList '/S' -PassThru
if (-not $installing.WaitForExit(180000)) { throw 'The installer does not finish' }
if (-not (Test-Path $app)) { throw "Nothing was installed at $app" }
if (-not (Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*' | Where-Object DisplayName -eq 'Seedee')) { throw "It is not listed among this user's apps" }
Write-Host 'ok   installed for this user only'
Write-Host '::endgroup::'

# The driver must be of the WebView2’s own version, which is often behind the Edge the runner’s driver is for.
$webview = (Get-ItemProperty 'HKLM:\SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}').pv
Invoke-WebRequest "https://msedgedriver.microsoft.com/$webview/edgedriver_win64.zip" -OutFile "$work\driver.zip"
Expand-Archive "$work\driver.zip" "$work\driver"
$msedgedriver = "$work\driver\msedgedriver.exe"
if ((Get-AuthenticodeSignature $msedgedriver).Status -ne 'Valid') { throw 'The driver is not signed' }

# nothing may be asked of outside services: the server's own requests go to a proxy where nobody listens
$env:SEEDEE_DOWNLOADS = '0'; $env:YTDLP_PATH = 'C:\nowhere'
$env:NODE_USE_ENV_PROXY = '1'; $env:HTTP_PROXY = $env:HTTPS_PROXY = 'http://127.0.0.1:9'; $env:NO_PROXY = '127.0.0.1,localhost'
# and the names of the services lead nowhere, for what the window itself might load
./.github/block-outside.ps1
# WebView2 listens for a driver when a policy says so. The variable that does the same it ignores for an elevated
# user, which a runner is.
$policy = 'HKLM:\SOFTWARE\Policies\Microsoft\Edge\WebView2\AdditionalBrowserArguments'
New-Item -Path $policy -Force | Out-Null
New-ItemProperty -Path $policy -Name 'seedee.exe' -Value '--remote-debugging-port=9333' -PropertyType String -Force | Out-Null
$driver = Start-Process $msedgedriver -ArgumentList '--port=4444' -PassThru -NoNewWindow
try {
  Start-Sleep 3
  foreach ($run in 'first', 'again') { node scripts/try-download/drive.mjs $run $app "$PWD\tones" shots }
} finally {
  Stop-Process -Id $driver.Id -Force -ErrorAction SilentlyContinue
  Remove-ItemProperty -Path $policy -Name 'seedee.exe' -ErrorAction SilentlyContinue
}

Write-Host '::group::Inside the app'
node scripts/try-download/inside.mjs "$env:LOCALAPPDATA\Seedee" seedee.exe
Write-Host '::endgroup::'
Get-ChildItem download
