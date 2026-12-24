# Opening Seedee the first time

[Mac](#mac) · [Windows](#windows) · [Linux](#linux) · [Checking a download](#checking-a-download)

These steps are for the files of a [release](https://github.com/kcybe/seedee/releases). The builds aren't signed yet, which means neither Apple nor Microsoft has checked who made them, so your computer warns you, and it can't tell you if somebody else changed the file. Take them from that page only.

| Your computer | File |
|---|---|
| Mac with Apple silicon (M1 or later) | `Seedee-…-mac-apple-silicon.dmg` |
| Mac with an Intel processor | `Seedee-…-mac-intel.dmg` |
| Linux, x64 | `Seedee-…-linux-x64.AppImage` |
| Debian, Ubuntu, Mint and their relatives, x64 | `Seedee-…-linux-x64.deb` |
| Windows, x64 | `Seedee-…-windows-x64-setup.exe` |

Which Mac you have is in the Apple menu, *About This Mac*: it names a *Chip* (Apple silicon) or a *Processor* (Intel).

## Mac

macOS 13.5 or later.

1. Open the `.dmg` and drag Seedee to *Applications*.
2. Open Seedee. macOS says *“Seedee” Not Opened*: Apple could not verify that it's free of malware. Press *Done*. The button that stands out is *Move to Trash*, which is not the one.
3. Open *System Settings* → *Privacy & Security* and scroll down to *Security*, where it says *“Seedee” was blocked to protect your Mac*. Press *Open Anyway*. The button is there for about an hour after step 2.
4. Press *Open Anyway* again when it asks, and give your password.

From then on it opens like any app. This lets through this one app and nothing else ([Apple on it](https://support.apple.com/en-us/102445)).

A new version has to be let through the same way. It may also ask again for things you had allowed, such as the microphone or your local network: without a signature macOS can't tell that it's the same app as before.

## Windows

1. Run the setup file. If your browser says it isn't commonly downloaded, choose to keep it.
2. *Windows protected your PC* appears. Press *More info*, then *Run anyway*.

It installs for you only and asks for no administrator password. Where Windows has no WebView2, which Windows 11 always has, the installer fetches it from Microsoft.

On a computer with an ARM processor it runs on Windows 11, which [translates it](https://learn.microsoft.com/en-us/windows/arm/apps-on-arm-x86-emulation) as it goes. Windows 10 on ARM can’t run it. Windows 10 on other computers should, but it hasn’t been tried there.

To remove it, open *Settings* → *Apps*, find Seedee and press *Uninstall*. The program goes, with the server it unpacked. Your collection, your settings and your music stay. Tick *Delete the application data* to take the collection and the settings too. The music in your *Music* folder stays either way.

If Windows says *Smart App Control* blocked it, it can't be installed there: [that protection makes no exceptions](https://support.microsoft.com/en-us/windows/security/threat-malware-protection/smart-app-control-frequently-asked-questions) for a single app. It would take a signed build.

## Linux

Built on Ubuntu 22.04, so it wants a system at least that new (glibc 2.35).

The AppImage runs from where it is:

```sh
chmod +x Seedee-*-linux-x64.AppImage
./Seedee-*-linux-x64.AppImage
```

The `.deb` installs it among your other apps, with what it needs to play:

```sh
sudo apt install ./Seedee-*-linux-x64.deb
```

## Checking a download

`SHA256SUMS`, on the same page, has a checksum for every file. It shows that what you have is what's there, whole and unchanged. It doesn't show who made it.

On a Mac, in the folder with both files:

```sh
shasum -a 256 --check --ignore-missing SHA256SUMS
```

On Linux:

```sh
sha256sum --check --ignore-missing SHA256SUMS
```

On Windows, in PowerShell, compare what this prints with the line for the file in `SHA256SUMS`. Capitals don't matter.

```powershell
Get-FileHash .\Seedee-*-windows-x64-setup.exe
```

## Updating

Seedee doesn't update itself. Download the newer version and install it over the old one; your collection stays.

On Windows the installer offers to remove the old version first. Leave *Delete the application data* unticked there, or your collection goes with it. If Seedee is still open, also in the tray, the installer asks before it closes it.
