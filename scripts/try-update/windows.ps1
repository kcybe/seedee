# Seedee updating itself on Windows, without an administrator's rights, as people have it: the walk through the window,
# everything that could break it halfway, and what Windows lists and links to afterwards. After windows.ps1 of
# scripts/try-download, on the same runner, which leaves the outside services without an address.
param([string]$before, [string]$after, [string]$offers, [string]$old, [string]$new)
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
Set-Location (Join-Path $PSScriptRoot '../..')
$work = Join-Path ([IO.Path]::GetTempPath()) "seedee-update-$PID"
New-Item -ItemType Directory -Force $work, shots | Out-Null
$app = "$env:LOCALAPPDATA\Seedee\seedee.exe"
$listed = { Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*', 'HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*', 'HKLM:\Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\*' -ErrorAction SilentlyContinue | Where-Object DisplayName -like 'Seedee*' }

# somebody new: what the tries before this left goes
Get-Process seedee -ErrorAction SilentlyContinue | Stop-Process -Force
foreach ($one in & $listed) { Start-Process ($one.UninstallString.Trim('"')) -ArgumentList '/S' -Wait }
Start-Sleep 5
Remove-Item -Recurse -Force "$env:LOCALAPPDATA\io.github.kcybe.seedee", "$env:LOCALAPPDATA\Seedee" -ErrorAction SilentlyContinue

$webview = (Get-ItemProperty 'HKLM:\SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}').pv
Invoke-WebRequest "https://msedgedriver.microsoft.com/$webview/edgedriver_win64.zip" -OutFile "$work\driver.zip"
Expand-Archive "$work\driver.zip" "$work\driver"
# from here on nothing may be asked of outside services
$env:SEEDEE_DOWNLOADS = '0'; $env:YTDLP_PATH = 'C:\nowhere'
$env:NODE_USE_ENV_PROXY = '1'; $env:HTTP_PROXY = $env:HTTPS_PROXY = 'http://127.0.0.1:9'; $env:NO_PROXY = '127.0.0.1,localhost'
$policy = 'HKLM:\SOFTWARE\Policies\Microsoft\Edge\WebView2\AdditionalBrowserArguments'
New-Item -Path $policy -Force | Out-Null
New-ItemProperty -Path $policy -Name 'seedee.exe' -Value '--remote-debugging-port=9333' -PropertyType String -Force | Out-Null

# Everything below runs with the rights of an ordinary program, and so does all it starts: Seedee, and the installer
# Seedee starts. One that asked for an administrator would get no answer.
icacls shots /grant '*S-1-5-32-545:(OI)(CI)F' | Out-Null
icacls $work /grant '*S-1-5-32-545:(OI)(CI)F' /T | Out-Null
$node = (Get-Command node).Source
@"
@echo off
cd /d "$PWD"
start "" /b "$work\driver\msedgedriver.exe" --port=4444 >"$work\driver.log" 2>&1
"$before" /S
"$node" scripts/try-update/walk.mjs "$app" "$PWD\tones" "$offers" shots $old $new && "$node" scripts/try-update/halfway.mjs "$before" "$after" "$offers" $old $new
echo exit %errorlevel%
"@ | Set-Content -Encoding utf8NoBOM "$work\try.cmd"
$log = "$work\try.log"
@{ do = 'limited'; file = "$env:SystemRoot\System32\cmd.exe"; args = "/d /c chcp 65001 >nul & `"$work\try.cmd`" >`"$log`" 2>&1"; env = @{} } | ConvertTo-Json -Compress | powershell -NoProfile -ExecutionPolicy Bypass -File scripts/try-download/win.ps1
$shown = 0; $end = (Get-Date).AddMinutes(18); $code = $null
while ($null -eq $code -and (Get-Date) -lt $end) {
  Start-Sleep 2
  $lines = @(Get-Content $log -Encoding utf8 -ErrorAction SilentlyContinue)
  for (; $shown -lt $lines.Count; $shown++) { if ($lines[$shown] -match '^exit (\d+)') { $code = [int]$Matches[1] } else { Write-Host $lines[$shown] } }
}
Get-Process msedgedriver -ErrorAction SilentlyContinue | Stop-Process -Force
Remove-ItemProperty -Path $policy -Name 'seedee.exe' -ErrorAction SilentlyContinue
if ($code -ne 0) { Get-Content "$work\driver.log" -Tail 15 -ErrorAction SilentlyContinue; Get-ChildItem (Split-Path $app); throw "The update does not work ($code)" }

$all = @(& $listed)
if ($all.Count -ne 1 -or $all[0].DisplayVersion -ne $new) { throw "Listed among the apps: $($all | ForEach-Object { "$($_.DisplayName) $($_.DisplayVersion)" })" }
Write-Host "ok   it is listed once among the apps, as $new"
$shell = New-Object -ComObject WScript.Shell
$links = @(Get-ChildItem ([Environment]::GetFolderPath('Programs')), ([Environment]::GetFolderPath('Desktop')) -Recurse -Filter 'Seedee*.lnk')
if (-not $links) { throw 'There are no shortcuts' }
foreach ($link in $links) { if ($shell.CreateShortcut($link.FullName).TargetPath -ne $app -or -not (Test-Path $app)) { throw "$link leads nowhere" }; Write-Host "ok   $($link.Name) in $($link.Directory.Name) opens it" }
Get-ChildItem (Split-Path $app)
