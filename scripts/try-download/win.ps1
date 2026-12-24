# What a script can't ask Windows from Node: windows and processes, keys, the tray, the media controls. For
# windows-app.mjs, which runs it once and talks to it in lines of JSON: {"do":"windows"} in, an answer out.
#   win.ps1            answer until the input ends
#   win.ps1 watch out  write every window that is shown from now on into `out`, one a line
#   win.ps1 hold dir   as soon as `dir\node.exe` is there, hold it open, and go on holding it for a few seconds
#                      after the last file has arrived in `dir`, as a virus scanner that reads them all does
param([string]$mode = 'serve', [string]$at = '')
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Console]::InputEncoding = New-Object System.Text.UTF8Encoding $false
Add-Type -AssemblyName System.Windows.Forms, System.Drawing, UIAutomationClient, UIAutomationTypes, System.Runtime.WindowsRuntime
Add-Type -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text;

public static class Win {
  public delegate bool Each(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] static extern bool EnumWindows(Each f, IntPtr l);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int left, top, right, bottom; }
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll", EntryPoint = "GetWindowLongPtrW")] static extern IntPtr GetWindowLongPtr(IntPtr h, int i);
  [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr h, int what, out int v, int size);
  [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr h, uint m, IntPtr w, IntPtr l);
  [DllImport("user32.dll")] public static extern IntPtr SendMessageTimeout(IntPtr h, uint m, IntPtr w, IntPtr l, uint flags, uint ms, out IntPtr result);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int how);
  [DllImport("user32.dll")] public static extern void keybd_event(byte vk, byte scan, uint flags, UIntPtr extra);
  [DllImport("user32.dll")] public static extern uint MapVirtualKey(uint code, uint how);
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
  [DllImport("user32.dll")] public static extern void mouse_event(uint flags, int dx, int dy, uint data, UIntPtr extra);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern IntPtr LoadKeyboardLayout(string id, uint flags);
  [DllImport("user32.dll")] public static extern IntPtr ActivateKeyboardLayout(IntPtr hkl, uint flags);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern short VkKeyScanEx(char c, IntPtr hkl);

  // Starting a program without an administrator's rights, from a script that has them: GitHub's runners run everything
  // as administrator, which nobody's Seedee is, and which the web view treats differently.
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)] struct STARTUPINFO { public int cb; public string reserved, desktop, title; public int x, y, xs, ys, xc, yc, fill, flags; public short show, cb2; public IntPtr r2, i, o, e; }
  [StructLayout(LayoutKind.Sequential)] struct PROCESS_INFORMATION { public IntPtr process, thread; public int pid, tid; }
  [StructLayout(LayoutKind.Sequential)] struct LABEL { public IntPtr sid; public int attributes; }
  [DllImport("advapi32.dll", SetLastError = true)] static extern bool SaferCreateLevel(int scope, int level, int flags, out IntPtr handle, IntPtr reserved);
  [DllImport("advapi32.dll", SetLastError = true)] static extern bool SaferComputeTokenFromLevel(IntPtr level, IntPtr token, out IntPtr result, int flags, IntPtr reserved);
  [DllImport("advapi32.dll", SetLastError = true)] static extern bool ConvertStringSidToSid(string text, out IntPtr sid);
  [DllImport("advapi32.dll", SetLastError = true)] static extern bool SetTokenInformation(IntPtr token, int what, ref LABEL label, int size);
  [DllImport("advapi32.dll", SetLastError = true)] static extern bool GetTokenInformation(IntPtr token, int what, IntPtr into, int size, out int needed);
  [DllImport("advapi32.dll", SetLastError = true)] static extern bool OpenProcessToken(IntPtr process, int access, out IntPtr token);
  [DllImport("advapi32.dll", SetLastError = true, CharSet = CharSet.Unicode)] static extern bool CreateProcessAsUser(IntPtr token, string file, StringBuilder line, IntPtr pa, IntPtr ta, bool inherit, int flags, IntPtr env, string cwd, ref STARTUPINFO si, out PROCESS_INFORMATION pi);
  static void Must(bool ok, string what) { if (!ok) throw new System.ComponentModel.Win32Exception(Marshal.GetLastWin32Error(), what + ": " + new System.ComponentModel.Win32Exception(Marshal.GetLastWin32Error()).Message); }
  public static int StartLimited(string file, string args) {
    IntPtr level, token, medium;
    Must(SaferCreateLevel(2, 0x20000, 1, out level, IntPtr.Zero), "level");
    Must(SaferComputeTokenFromLevel(level, IntPtr.Zero, out token, 0, IntPtr.Zero), "token");
    Must(ConvertStringSidToSid("S-1-16-8192", out medium), "sid");
    var label = new LABEL { sid = medium, attributes = 0x20 };
    Must(SetTokenInformation(token, 25, ref label, Marshal.SizeOf(label) + 12), "integrity");
    var si = new STARTUPINFO(); si.cb = Marshal.SizeOf(si); PROCESS_INFORMATION pi;
    Must(CreateProcessAsUser(token, file, new StringBuilder("\"" + file + "\" " + args), IntPtr.Zero, IntPtr.Zero, false, 0, IntPtr.Zero, System.IO.Path.GetDirectoryName(file), ref si, out pi), "start");
    return pi.pid;
  }
  // 8192 is what an ordinary program has, 12288 an administrator's
  public static int Integrity(IntPtr process) {
    IntPtr token; Must(OpenProcessToken(process, 8, out token), "open");
    int needed; GetTokenInformation(token, 25, IntPtr.Zero, 0, out needed);
    var into = Marshal.AllocHGlobal(needed);
    Must(GetTokenInformation(token, 25, into, needed, out needed), "read");
    var sid = new System.Security.Principal.SecurityIdentifier(Marshal.ReadIntPtr(into));
    var parts = sid.Value.Split('-');
    return int.Parse(parts[parts.Length - 1]);
  }

  // every window on the desktop that somebody can see, or with `hidden` also those nobody can
  public static List<object[]> Windows(bool hidden) {
    var all = new List<object[]>();
    EnumWindows((h, l) => {
      bool seen = IsWindowVisible(h);
      if (!seen && !hidden) return true;
      var cls = new StringBuilder(256); GetClassName(h, cls, 256);
      var title = new StringBuilder(512); GetWindowText(h, title, 512);
      uint pid; GetWindowThreadProcessId(h, out pid);
      RECT r; GetWindowRect(h, out r);
      long style = GetWindowLongPtr(h, -16).ToInt64(), ex = GetWindowLongPtr(h, -20).ToInt64();
      int cloaked = 0; DwmGetWindowAttribute(h, 14, out cloaked, 4);
      all.Add(new object[] { h.ToInt64(), pid, cls.ToString(), title.ToString(), r.left, r.top, r.right - r.left, r.bottom - r.top, (ex & 8) != 0, (style & 0x00C00000) == 0x00C00000, seen, cloaked != 0 });
      return true;
    }, IntPtr.Zero);
    return all;
  }

  // Restart Manager is how Windows installers ask a program to close: it sends the messages of a session that ends.
  [StructLayout(LayoutKind.Sequential)] struct RM_UNIQUE_PROCESS { public int pid; public System.Runtime.InteropServices.ComTypes.FILETIME started; }
  [DllImport("rstrtmgr.dll", CharSet = CharSet.Unicode)] static extern int RmStartSession(out uint session, int flags, StringBuilder key);
  [DllImport("rstrtmgr.dll", CharSet = CharSet.Unicode)] static extern int RmRegisterResources(uint session, uint files, string[] names, uint apps, RM_UNIQUE_PROCESS[] processes, uint services, string[] serviceNames);
  [DllImport("rstrtmgr.dll")] static extern int RmShutdown(uint session, uint flags, IntPtr progress);
  [DllImport("rstrtmgr.dll")] static extern int RmEndSession(uint session);
  public static int Shutdown(string file, bool force) {
    uint session; var key = new StringBuilder(64);
    int e = RmStartSession(out session, 0, key); if (e != 0) return e;
    try {
      e = RmRegisterResources(session, 1, new[] { file }, 0, null, 0, null); if (e != 0) return e;
      return RmShutdown(session, force ? 1u : 0u, IntPtr.Zero);
    } finally { RmEndSession(session); }
  }
}
'@

function WindowList([bool]$hidden) {
  $names = @{}; Get-Process | ForEach-Object { $names[[uint32]$_.Id] = $_.ProcessName }
  [Win]::Windows($hidden) | ForEach-Object {
    [pscustomobject]@{ hwnd = $_[0]; pid = $_[1]; name = $names[$_[1]]; cls = $_[2]; title = $_[3]; x = $_[4]; y = $_[5]; w = $_[6]; h = $_[7]; topmost = $_[8]; caption = $_[9]; visible = $_[10]; cloaked = $_[11] }
  }
}

if ($mode -eq 'watch') {
  $known = @{}
  [Win]::Windows($false) | ForEach-Object { $known["$($_[0])"] = 1 }
  'ready'
  while ($true) {
    $new = @([Win]::Windows($false) | Where-Object { -not $known.ContainsKey("$($_[0])") })
    if ($new.Count) {
      $names = @{}; Get-Process | ForEach-Object { $names[[uint32]$_.Id] = $_.ProcessName }
      foreach ($w in $new) {
        $known["$($w[0])"] = 1
        Add-Content -Path $at -Encoding UTF8 -Value (ConvertTo-Json -Compress @{ hwnd = $w[0]; pid = $w[1]; name = $names[$w[1]]; cls = $w[2]; title = $w[3]; w = $w[6]; h = $w[7]; cloaked = $w[11]; at = (Get-Date -Format o) })
      }
    }
    Start-Sleep -Milliseconds 30
  }
}
if ($mode -eq 'hold') {
  'ready'
  $file = Join-Path $at 'node.exe'
  $until = (Get-Date).AddSeconds(150)
  while ((Get-Date) -lt $until) {
    try { $held = [IO.File]::Open($file, 'Open', 'Read', 'Read') } catch { Start-Sleep -Milliseconds 5; continue }
    'held'
    $files, $since = 0, (Get-Date)
    while ((Test-Path $at) -and ((Get-Date) - $since).TotalSeconds -lt 4) {
      $now = @(Get-ChildItem -LiteralPath $at -Recurse -File -ErrorAction SilentlyContinue).Count
      if ($now -ne $files) { $files, $since = $now, (Get-Date) }
      Start-Sleep -Milliseconds 500
    }
    $held.Close(); "let go after $files files"; exit 0
  }
  'never there'; exit 1
}

# ---------- answering ----------
function Key([int]$vk, [bool]$up) {
  $extended = if ($vk -in 0x5B, 0xA5, 0xA3, 0x25, 0x26, 0x27, 0x28, 0xB0, 0xB1, 0xB2, 0xB3) { 1 } else { 0 }
  [Win]::keybd_event($vk, [Win]::MapVirtualKey($vk, 0), ($extended -bor $(if ($up) { 2 } else { 0 })), [UIntPtr]::Zero)
}
function Press($keys) {
  foreach ($k in $keys) { Key $k $false; Start-Sleep -Milliseconds 20 }
  $back = @($keys); [array]::Reverse($back)
  foreach ($k in $back) { Key $k $true; Start-Sleep -Milliseconds 20 }
}
function Click($x, $y, [bool]$right) {
  [void][Win]::SetCursorPos($x, $y); Start-Sleep -Milliseconds 150
  $down, $up = if ($right) { 8, 16 } else { 2, 4 }
  [Win]::mouse_event($down, 0, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 60; [Win]::mouse_event($up, 0, 0, 0, [UIntPtr]::Zero)
}

$AE = [System.Windows.Automation.AutomationElement]
$all = [System.Windows.Automation.Condition]::TrueCondition
function ByClass($name) { $AE::RootElement.FindFirst('Children', (New-Object System.Windows.Automation.PropertyCondition ($AE::ClassNameProperty), $name)) }
function Buttons($root) { if ($root) { $root.FindAll('Descendants', $all) | Where-Object { $_.Current.ClassName -like 'SystemTray.*' -or $_.Current.AutomationId -eq 'NotifyItemIcon' } } }
function Ours($root, $pattern) { Buttons $root | Where-Object { $_.Current.AutomationId -eq 'NotifyItemIcon' -and $_.Current.Name -match $pattern } | Select-Object -First 1 }
function Centre($e) { $r = $e.Current.BoundingRectangle; [int]($r.X + $r.Width / 2), [int]($r.Y + $r.Height / 2) }

# The icon is on the taskbar, or in the little window of hidden ones that the arrow beside it opens.
function TrayIcon($pattern) {
  $bar = ByClass 'Shell_TrayWnd'
  $icon = Ours $bar $pattern
  if ($icon) { return @{ icon = $icon; where = 'on the taskbar' } }
  $arrow = Buttons $bar | Where-Object { $_.Current.Name -match 'Hidden Icons' } | Select-Object -First 1
  if (-not $arrow) { throw 'There is no tray icon on the taskbar, and no arrow to hidden ones' }
  $x, $y = Centre $arrow; Click $x $y $false
  for ($i = 0; $i -lt 40; $i++) {
    Start-Sleep -Milliseconds 100
    $icon = Ours (ByClass 'TopLevelWindowForOverflowXamlIsland') $pattern
    if ($icon) { return @{ icon = $icon; where = 'among the hidden icons' } }
  }
  $names = (@(Buttons $bar) + @(Buttons (ByClass 'TopLevelWindowForOverflowXamlIsland')) | ForEach-Object { $_.Current.Name }) -join ' | '
  Press @(0x1B)
  throw "No tray icon named like $pattern. There are: $names"
}

# Opens the icon's menu with the right button, says what is in it, and presses one entry if asked to.
function TrayMenu($pattern, $press) {
  $found = TrayIcon $pattern
  $x, $y = Centre $found.icon
  $named = $found.icon.Current.Name
  Click $x $y $true
  $menu = $null
  for ($i = 0; $i -lt 40 -and -not $menu; $i++) { Start-Sleep -Milliseconds 100; $menu = ByClass '#32768' }
  if (-not $menu) { throw "A right click on the tray icon ($named) opened no menu" }
  Start-Sleep -Milliseconds 300
  $items = @($menu.FindAll('Descendants', (New-Object System.Windows.Automation.PropertyCondition ($AE::ControlTypeProperty), ([System.Windows.Automation.ControlType]::MenuItem))))
  $said = @($items | ForEach-Object { @{ text = $_.Current.Name; on = $_.Current.IsEnabled } })
  Screen (Join-Path $env:SHOTS 'tray-menu.png')
  if ($press) {
    $item = $items | Where-Object { $_.Current.Name -eq $press } | Select-Object -First 1
    if (-not $item) { Press @(0x1B); throw "The menu has no '$press': $(($said | ForEach-Object { $_.text }) -join ' | ')" }
    $x, $y = Centre $item; Click $x $y $false
  } else { Press @(0x1B) }
  Start-Sleep -Milliseconds 300
  @{ named = $named; where = $found.where; items = $said }
}

function Screen($file) {
  $b = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
  $bitmap = New-Object System.Drawing.Bitmap $b.Width, $b.Height
  $g = [System.Drawing.Graphics]::FromImage($bitmap); $g.CopyFromScreen($b.Location, [System.Drawing.Point]::Empty, $b.Size)
  $bitmap.Save($file); $g.Dispose(); $bitmap.Dispose()
}

# A plain text box with a keyboard layout of its own, to see what arrives of what is typed.
function Typed($layout, $keys) {
  $form = New-Object System.Windows.Forms.Form -Property @{ Text = 'Typing'; Width = 320; Height = 120; TopMost = $true; StartPosition = 'CenterScreen' }
  $box = New-Object System.Windows.Forms.TextBox -Property @{ Width = 280; Left = 10; Top = 10 }
  $form.Controls.Add($box); $form.Show()
  try {
    for ($i = 0; $i -lt 10; $i++) { [System.Windows.Forms.Application]::DoEvents(); Start-Sleep -Milliseconds 50 }
    # clicked into, as somebody would: only then is it in front, whatever was before
    $middle = $box.PointToScreen((New-Object System.Drawing.Point 140, 10)); Click $middle.X $middle.Y $false
    for ($i = 0; $i -lt 5; $i++) { [System.Windows.Forms.Application]::DoEvents(); Start-Sleep -Milliseconds 50 }
    $hkl = [Win]::LoadKeyboardLayout($layout, 1); [void][Win]::ActivateKeyboardLayout($hkl, 0)
    for ($i = 0; $i -lt 10; $i++) { [System.Windows.Forms.Application]::DoEvents(); Start-Sleep -Milliseconds 50 }
    if ([Win]::GetForegroundWindow() -ne $form.Handle) { throw 'The text box did not come to the front' }
    Press $keys
    for ($i = 0; $i -lt 30; $i++) { [System.Windows.Forms.Application]::DoEvents(); Start-Sleep -Milliseconds 50 }
    @{ text = $box.Text }
  } finally {
    [void][Win]::ActivateKeyboardLayout([Win]::LoadKeyboardLayout('00000409', 1), 0)
    $form.Close(); $form.Dispose()
  }
}

# ---------- the media controls of Windows, where the volume keys and the lock screen get their song from ----------
$asTask = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' })[0]
function Await($job, $type) { $task = $asTask.MakeGenericMethod($type).Invoke($null, @($job)); if (-not $task.Wait(8000)) { throw 'Windows did not answer' }; $task.Result }
function Media($what) {
  $null = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType = WindowsRuntime]
  $manager = Await ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]::RequestAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager])
  $sessions = @($manager.GetSessions() | ForEach-Object {
    $props = Await ($_.TryGetMediaPropertiesAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties])
    @{ app = $_.SourceAppUserModelId; title = $props.Title; artist = $props.Artist; album = $props.AlbumTitle; status = "$($_.GetPlaybackInfo().PlaybackStatus)"; session = $_ }
  })
  if ($what) {
    $one = $sessions | Select-Object -First 1
    if (-not $one) { throw 'Windows knows of nothing that plays' }
    $job = switch ($what) { 'toggle' { $one.session.TryTogglePlayPauseAsync() } 'next' { $one.session.TrySkipNextAsync() } 'previous' { $one.session.TrySkipPreviousAsync() } }
    if (-not (Await $job ([bool]))) { throw "Windows could not $what" }
  }
  @($sessions | ForEach-Object { $_.Remove('session'); $_ })
}

while ($null -ne ($line = [Console]::In.ReadLine())) {
  try {
    $c = $line | ConvertFrom-Json
    $out = switch ($c.do) {
      'windows' { , @(WindowList ([bool]$c.hidden)) }
      'procs' { , @(Get-CimInstance Win32_Process | ForEach-Object { @{ pid = $_.ProcessId; ppid = $_.ParentProcessId; name = $_.Name; path = $_.ExecutablePath; cmd = $_.CommandLine } }) }
      'close' { @{ ok = [Win]::PostMessage([IntPtr][long]$c.hwnd, 0x10, [IntPtr]::Zero, [IntPtr]::Zero) } }
      'limited' {
        foreach ($v in $c.env.PSObject.Properties) { [Environment]::SetEnvironmentVariable($v.Name, $v.Value) }
        @{ pid = [Win]::StartLimited($c.file, "$($c.args)") }
      }
      'integrity' { @{ level = [Win]::Integrity((Get-Process -Id $c.pid).Handle) } }
      'kill' { Stop-Process -Id $c.pid -Force; @{} }
      'rm' { @{ error = [Win]::Shutdown($c.file, [bool]$c.force) } }
      'keys' { Press @($c.keys); @{} }
      'type' { Typed $c.layout @($c.keys) }
      'scan' { $h = [Win]::LoadKeyboardLayout($c.layout, 0); @{ scan = [Win]::VkKeyScanEx([char]$c.char, $h) } }
      'tray' { TrayMenu $c.pattern $c.press }
      'media' { , @(Media $c.press) }
      'screen' { Screen $c.file; @{} }
      'explorers' { , @((New-Object -ComObject Shell.Application).Windows() | ForEach-Object { @{ path = $_.Document.Folder.Self.Path; hwnd = $_.HWND } }) }
      'quitexplorers' { (New-Object -ComObject Shell.Application).Windows() | ForEach-Object { $_.Quit() }; @{} }
      default { throw "No such thing to do: $($c.do)" }
    }
    [Console]::Out.WriteLine((ConvertTo-Json -Compress -Depth 6 -InputObject @{ ok = $true; value = $out }))
  } catch {
    [Console]::Out.WriteLine((ConvertTo-Json -Compress -InputObject @{ ok = $false; error = "$($_.Exception.Message) (line $($_.InvocationInfo.ScriptLineNumber))" }))
  }
}
