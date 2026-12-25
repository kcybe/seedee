{new}

These builds are not signed yet: nobody at Apple or Microsoft has checked who made them, so your computer warns you the first time.

| Your computer | File |
|---|---|
| Mac with Apple silicon (M1 or later) | `Seedee-{version}-mac-apple-silicon.dmg` |
| Mac with an Intel processor | `Seedee-{version}-mac-intel.dmg` |
| Linux, any | `Seedee-{version}-linux-x64.AppImage` |
| Debian, Ubuntu and Mint | `Seedee-{version}-linux-x64.deb` |
| Windows | `Seedee-{version}-windows-x64-setup.exe` |

Opening it the first time:

- **Mac** (13.5 or later): drag Seedee to Applications and open it. When macOS says *“Seedee” Not Opened*, press *Done*, open *System Settings* → *Privacy & Security*, and press *Open Anyway*.
- **Windows**: when *Windows protected your PC* appears, press *More info*, then *Run anyway*. Smart App Control, where it is on, blocks the installer without asking.
- **Linux**: `chmod +x` the AppImage and run it, or `sudo apt install ./Seedee-{version}-linux-x64.deb`.

The two `.app.tar.gz` files and `latest.json` are for Seedee updating itself. You don’t need them.

`SHA256SUMS` has the checksum of every file. [The full steps, and how to check a download]({guide}).

Every package lists the other people’s work in it, in `NOTICES.txt`. The AppImage also carries libraries from Ubuntu: `usr/share/doc/seedee/system-libraries.txt` in it says which, and where their source is. The source of those whose licence wants it in the same place is in `Seedee-{version}-linux-x64-AppImage-sources.tar`, which running Seedee doesn’t need.
