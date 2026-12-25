//! Seedee replacing itself with a newer version.
//!
//! The page says when to look and when to fetch (app/src/lib/update.ts). What was fetched waits in the app’s data and
//! goes in when Seedee is next opened, before there is a window, a server or a song: “Restart now” is nothing more than
//! closing and opening. So there is one way in, and it is tried once: whatever goes wrong, also halfway or when the
//! computer goes off, the version that is there opens as ever, says so, and leaves that file alone from then on.
//!
//! Nothing goes in that isn’t signed with one of the keys built into this app (build.rs), for the version it says it is.

use std::{
    fs::{self, File, TryLockError}, path::{Path, PathBuf}, sync::{atomic::{AtomicBool, Ordering::SeqCst}, Mutex}, time::Duration,
};

use base64::{engine::general_purpose::STANDARD, Engine};
use serde::{Deserialize, Serialize};
use tauri::{ipc::Channel, plugin::{Builder, TauriPlugin}, utils::{config::BundleType, platform::bundle_type}, AppHandle, Manager, State, Url, Wry};
use tauri_plugin_updater::{Update, UpdaterBuilder, UpdaterExt};

type Answer<T> = Result<T, String>;
fn said<E: std::fmt::Display>(what: &str) -> impl FnOnce(E) -> String + '_ { move |e| format!("{what} ({e})") }

const LIMIT: u64 = 600 << 20;

#[derive(Default)]
pub struct News { found: Mutex<Option<Update>>, busy: AtomicBool, restart: AtomicBool }

/// `updates.json` as it was when this was built.
#[derive(Deserialize)]
struct Source { address: Url, page: String, keys: Vec<String> }
fn source() -> Option<Source> { serde_json::from_str(option_env!("SEEDEE_UPDATES_BUILT_IN")?).ok() }

/// How this app came here: its name in the list of a release, and the end of its file’s name.
#[derive(Clone, Copy, PartialEq, Debug)]
struct Kind { target: &'static str, file: &'static str }
fn kind() -> Option<Kind> {
    let arm = cfg!(target_arch = "aarch64");
    if !arm && !cfg!(target_arch = "x86_64") { return None; }
    Some(match bundle_type()? {
        BundleType::Nsis if !arm => Kind { target: "windows-x86_64-nsis", file: "windows-x64-setup.exe" },
        BundleType::App if arm => Kind { target: "darwin-aarch64-app", file: "mac-apple-silicon.app.tar.gz" },
        BundleType::App => Kind { target: "darwin-x86_64-app", file: "mac-intel.app.tar.gz" },
        BundleType::AppImage if !arm => Kind { target: "linux-x86_64-appimage", file: "linux-x64.AppImage" },
        BundleType::Deb if !arm => Kind { target: "linux-x86_64-deb", file: "linux-x64.deb" },
        _ => return None,
    })
}

/// What can be done about a new version here.
enum Way {
    /// It takes the place of this.
    Itself(PathBuf),
    /// It belongs to the system’s packages, and only an administrator puts those in. Seedee says how. If it is ever to
    /// ask for that itself, this is where.
    Package,
    /// It may not write where it is: a disk image that was never copied from, or a folder that is somebody else’s.
    Stuck,
}
fn way(app: &AppHandle, kind: Kind) -> Way {
    if kind.file.ends_with(".deb") { return Way::Package; }
    let Some(place) = place(app) else { return Way::Stuck };
    if cfg!(windows) || (place.parent().is_some_and(writable) && writable(&place)) { Way::Itself(place) } else { Way::Stuck }
}
#[cfg(target_os = "linux")]
fn place(app: &AppHandle) -> Option<PathBuf> { app.env().appimage.and_then(|f| fs::canonicalize(f).ok()) }
/// The whole Seedee.app. macOS runs one that was never moved from where it was downloaded out of a hidden place, which
/// is not where it is.
#[cfg(target_os = "macos")]
fn place(_: &AppHandle) -> Option<PathBuf> {
    let app = tauri::utils::platform::current_exe().ok()?.ancestors().nth(3)?.to_owned();
    (app.extension().is_some_and(|e| e == "app") && !app.components().any(|c| c.as_os_str() == "AppTranslocation")).then_some(app)
}
#[cfg(windows)]
fn place(_: &AppHandle) -> Option<PathBuf> { tauri::utils::platform::current_exe().ok() }
#[cfg(unix)]
fn writable(at: &Path) -> bool {
    use std::os::unix::ffi::OsStrExt;
    // SAFETY: the text ends in a zero and is there for as long as it is read
    std::ffi::CString::new(at.as_os_str().as_bytes()).is_ok_and(|at| unsafe { libc::access(at.as_ptr(), libc::W_OK) } == 0)
}
#[cfg(windows)]
fn writable(_: &Path) -> bool { true } // the installer sees to that

// ---------- who signed it ----------
/// What a signature says about itself: the key’s number, the file and the version. This is only read, to know beforehand
/// which key to ask and what isn’t worth fetching; whether it is true is found out from the whole file.
#[derive(Debug, PartialEq)]
struct Signed { key: [u8; 8], file: String, version: String }
fn read_signature(signature: &str) -> Option<Signed> {
    let text = String::from_utf8(STANDARD.decode(signature.trim()).ok()?).ok()?;
    let mut lines = text.lines().skip(1);
    let key = number(lines.next()?)?;
    let said = lines.next()?.strip_prefix("trusted comment: ")?;
    let part = |name: &str| said.split('\t').find_map(|p| p.strip_prefix(name)?.strip_prefix(':')).map(str::to_owned);
    Some(Signed { key, file: part("file")?, version: part("version")? })
}
/// The number is the same in a key and in what it signed: after two letters for the kind.
fn number(line: &str) -> Option<[u8; 8]> { STANDARD.decode(line.trim()).ok()?.get(2..10)?.try_into().ok() }
fn number_of(key: &str) -> Option<[u8; 8]> { number(std::str::from_utf8(&STANDARD.decode(key.trim()).ok()?).ok()?.lines().nth(1)?) }

const STRANGE: &str = "There is a new version, but this one can’t tell whether it really comes from Seedee, so it stays as it is.";
/// The new version a release’s list offers this computer, ready to be checked against one of our keys. None if it isn’t newer.
fn trusted(app: &AppHandle, from: &Source, kind: Kind, list: serde_json::Value) -> Answer<Option<Update>> {
    let signature = list["platforms"][kind.target]["signature"].as_str().and_then(read_signature).ok_or(STRANGE)?;
    let key = from.keys.iter().find(|k| number_of(k) == Some(signature.key)).ok_or(STRANGE)?;
    let update = updater(app, from, kind).and_then(|b| b.pubkey(key.as_str()).build()).and_then(|u| u.restore_update(list)).map_err(said(STRANGE))?;
    match update {
        Some(u) if signature.version != u.version || signature.file != format!("Seedee-{}-{}", u.version, kind.file) => Err(STRANGE.into()),
        other => Ok(other),
    }
}
/// A server that has gone quiet isn’t waited for, and there is no way from an encrypted address to a plain one.
fn updater(app: &AppHandle, from: &Source, kind: Kind) -> tauri_plugin_updater::Result<UpdaterBuilder> {
    let safe = from.address.scheme() == "https";
    Ok(app.updater_builder().target(kind.target).endpoints(vec![from.address.clone()])?
        .configure_client(move |c| c.connect_timeout(Duration::from_secs(15)).read_timeout(Duration::from_secs(30)).https_only(safe)))
}

// ---------- what the page asks for ----------
#[derive(Serialize)]
pub struct Standing { version: &'static str, way: &'static str, page: String, ready: Option<String>, failed: Option<Failed> }
#[derive(Serialize, Deserialize)]
pub struct Failed { version: String, why: String }
#[derive(Serialize)]
pub struct Found { version: String, notes: String }
#[derive(Serialize, Clone)]
pub struct Got { done: u64, total: u64 }

/// How things stand, without asking anybody.
#[tauri::command]
pub fn update_standing(app: AppHandle) -> Standing {
    let known = source().zip(kind());
    let way = known.as_ref().map(|(_, kind)| way(&app, *kind));
    let dir = folder(&app).ok();
    Standing {
        version: env!("CARGO_PKG_VERSION"),
        way: match way { None => "none", Some(Way::Itself(_)) => "itself", Some(Way::Package) => "package", Some(Way::Stuck) => "stuck" },
        page: known.map(|(from, _)| from.page).unwrap_or_default(),
        ready: dir.as_ref().and_then(|d| read::<Waiting>(&d.join("ready/about.json"))).map(|w| w.version),
        failed: dir.and_then(|d| read(&d.join("failed.json"))),
    }
}
/// It has been read.
#[tauri::command]
pub fn update_told(app: AppHandle) { if let Ok(dir) = folder(&app) { let _ = fs::remove_file(dir.join("failed.json")); } }

/// With what is at the bottom of it: “error sending request” says nothing about a name that isn’t known, or a computer without certificates.
fn away(e: tauri_plugin_updater::Error) -> String {
    let mut why: &dyn std::error::Error = &e;
    while let Some(deeper) = why.source() { why = deeper; }
    format!("Could not find out whether there is a new version. Check your connection and try again. ({why})")
}
#[tauri::command]
pub async fn look_for_update(app: AppHandle, news: State<'_, News>) -> Answer<Option<Found>> {
    let (from, kind) = source().zip(kind()).ok_or("This copy of Seedee doesn’t look for new versions.")?;
    let looking = updater(&app, &from, kind).and_then(|b| b.timeout(Duration::from_secs(30)).build()).map_err(away)?;
    let Some(new) = looking.check().await.map_err(away)? else { *news.found.lock().unwrap() = None; return Ok(None) };
    let found = trusted(&app, &from, kind, new.raw_json)?;
    let shown = found.as_ref().map(|u| Found { version: u.version.clone(), notes: u.body.as_deref().unwrap_or_default().chars().take(4000).collect() });
    *news.found.lock().unwrap() = found;
    Ok(shown)
}

/// Fetches what was found, checks it, and puts it where the next start finds it.
#[tauri::command]
pub async fn fetch_update(app: AppHandle, news: State<'_, News>, progress: Channel<Got>) -> Answer<()> {
    let update = news.found.lock().unwrap().clone().ok_or("There is no new version to fetch.")?;
    if news.busy.swap(true, SeqCst) { return Err("It is being fetched already.".into()); }
    let done = fetch(&app, update, progress).await;
    news.busy.store(false, SeqCst);
    done
}
async fn fetch(app: &AppHandle, update: Update, progress: Channel<Got>) -> Answer<()> {
    let (over, mut stop) = tauri::async_runtime::channel::<()>(1);
    let (mut done, mut told) = (0u64, None::<std::time::Instant>);
    let got = |part: usize, total: Option<u64>| {
        done += part as u64;
        if done > LIMIT || total.is_some_and(|t| t > LIMIT) { let _ = over.try_send(()); }
        if told.is_none_or(|t| t.elapsed() > Duration::from_millis(100)) { told = Some(std::time::Instant::now()); let _ = progress.send(Got { done, total: total.unwrap_or(0) }); }
    };
    // dropped as soon as it is too much, so that a server that never stops sending doesn’t fill the memory
    let bytes = tokio::select! {
        bytes = update.download(got, || {}) => bytes.map_err(|e| match e {
            tauri_plugin_updater::Error::Minisign(_) | tauri_plugin_updater::Error::MissingSignedVersion | tauri_plugin_updater::Error::SignedVersionMismatch { .. } => "What came isn’t what Seedee signed, so it was thrown away. This version stays as it is.".to_owned(),
            e => format!("The download broke off. This version goes on as it is; try again later. ({e})"),
        })?,
        _ = stop.recv() => return Err("What came is far too big to be Seedee, so it was thrown away. This version stays as it is.".into()),
    };
    let dir = folder(app)?;
    tauri::async_runtime::spawn_blocking(move || keep(&dir, &update, &bytes)).await.map_err(said("Could not save the new version"))?
}

// ---------- between two starts ----------
/// Beside the package: the release’s list as it came, with the signature in it, which is checked again before use.
#[derive(Serialize, Deserialize)]
struct Waiting { version: String, target: String, list: serde_json::Value }

fn folder(app: &AppHandle) -> Answer<PathBuf> { Ok(app.path().app_local_data_dir().map_err(said("There is no folder for the app’s data"))?.join("update")) }
fn read<T: serde::de::DeserializeOwned>(file: &Path) -> Option<T> { serde_json::from_slice(&fs::read(file).ok()?).ok() }
/// On the disk itself when this returns, and not only on its way there.
fn write(file: &Path, what: &[u8]) -> std::io::Result<()> { fs::write(file, what)?; File::options().write(true).open(file)?.sync_all() }
fn settle(dir: &Path) { if cfg!(unix) { let _ = File::open(dir).and_then(|d| d.sync_all()); } } // Windows does this by itself

// both files, or neither: the folder gets its name once they are there
fn keep(dir: &Path, update: &Update, bytes: &[u8]) -> Answer<()> {
    let (part, ready) = (dir.join("part"), dir.join("ready"));
    let about = Waiting { version: update.version.clone(), target: update.target.clone(), list: update.raw_json.clone() };
    let put = || -> std::io::Result<()> {
        if part.exists() { fs::remove_dir_all(&part)?; }
        fs::create_dir_all(&part)?;
        write(&part.join("package"), bytes)?;
        write(&part.join("about.json"), &serde_json::to_vec(&about)?)?;
        if ready.exists() { fs::remove_dir_all(&ready)?; }
        let _ = fs::remove_file(dir.join("failed.json"));
        fs::rename(&part, &ready)
    };
    put().map_err(|e| { let _ = fs::remove_dir_all(&part); format!("Could not save the new version. Is the disk full? This one goes on as it is. ({e})") })?;
    settle(dir);
    Ok(())
}

/// Opens Seedee once more when it has closed, which is what puts the new version in.
#[tauri::command]
pub fn restart_into_update(app: AppHandle, news: State<'_, News>) { news.restart.store(true, SeqCst); app.exit(0); }
pub fn leaving(app: &AppHandle) { if app.state::<News>().restart.load(SeqCst) { open_again(app); } }
fn open_again(app: &AppHandle) -> ! {
    app.cleanup_before_exit(); // so that the next one doesn’t take this for a Seedee that is running
    // opened as from the Dock, so that it comes to the front
    #[cfg(target_os = "macos")]
    if let Some(app) = place(app) { if std::process::Command::new("/usr/bin/open").arg("-n").arg(app).status().is_ok_and(|s| s.success()) { std::process::exit(0); } }
    tauri::process::restart(&app.env())
}

// ---------- going in ----------
/// Comes right after the plugin that sees to there being one Seedee, and before anything else.
pub fn plugin() -> TauriPlugin<Wry> { Builder::new("update").setup(|app, _| { at_start(app); Ok(()) }).build() }

fn at_start(app: &AppHandle) {
    let (Some(from), Some(kind), Ok(dir)) = (source(), kind(), folder(app)) else { return };
    if !dir.is_dir() { return; }
    // the installer that this version started, or the last one, opens Seedee when it is done
    #[cfg(windows)]
    if dir.join("ready/tried").exists() && read::<Waiting>(&dir.join("ready/about.json")).is_some_and(|w| w.version != env!("CARGO_PKG_VERSION")) && wait_for_installer(&dir) { app.cleanup_before_exit(); std::process::exit(0); }
    // Two starts at once: the other one is at it. The lock is let go of when the program ends, however it does.
    let Ok(lock) = File::create(dir.join("lock")) else { return };
    if let Err(TryLockError::WouldBlock) = lock.try_lock() { return; }
    sweep(app, &dir);
    let ready = dir.join("ready");
    if ready.exists() {
        let version = read::<Waiting>(&ready.join("about.json")).map(|w| w.version).unwrap_or_default();
        match go_in(app, &from, kind, &ready) {
            Ok(false) => { let _ = fs::remove_dir_all(&ready); } // nothing to do any more
            Ok(true) => { let _ = fs::remove_dir_all(&ready); drop(lock); open_again(app) }
            Err(why) => {
                sweep(app, &dir);
                let _ = fs::remove_dir_all(&ready); // before the note, which may need the room
                let _ = write(&dir.join("failed.json"), &serde_json::to_vec(&Failed { version, why }).unwrap_or_default());
            }
        }
    }
    // The installer opens this while it still runs itself, and until it has ended Windows doesn’t let go of its file.
    #[cfg(windows)]
    { let app = app.clone(); std::thread::spawn(move || for _ in 0..60 { if installers_gone(&app) { break; } std::thread::sleep(Duration::from_secs(2)); }); }
}

/// Whether the new version is in now. On Windows it never says so: there the installer takes over, and this ends.
fn go_in(app: &AppHandle, from: &Source, kind: Kind, ready: &Path) -> Answer<bool> {
    let Some(about) = read::<Waiting>(&ready.join("about.json")) else { return Err("What was fetched is damaged.".into()) };
    if about.target != kind.target { return Ok(false); } // another Seedee on this computer fetched it
    // Not newer than this: it went in, or somebody was quicker by hand.
    let Some(update) = trusted(app, from, kind, about.list)? else { return Ok(false) };
    let tried = ready.join("tried");
    if tried.exists() { return Err("It was stopped halfway.".into()); }
    let Way::Itself(place) = way(app, kind) else { return Err("Seedee may not write to the folder it is in.".into()) };
    let bytes = fs::read(ready.join("package")).map_err(said("What was fetched can’t be read"))?;
    update.verify(&bytes).map_err(said("What was fetched isn’t what Seedee signed"))?;
    write(&tried, b"").map_err(said("There may be no room on the disk"))?;
    settle(ready);
    put_in(&place, &update, &bytes).map(|_| true)
}

/// What an earlier try left behind.
fn sweep(app: &AppHandle, dir: &Path) {
    for name in ["part", "new"] { let _ = fs::remove_dir_all(dir.join(name)); }
    #[cfg(unix)]
    if let Some(place) = place(app) { let beside = beside(&place); let _ = fs::remove_file(&beside).or_else(|_| fs::remove_dir_all(&beside)); }
    // what an installer that was cut off left
    #[cfg(windows)]
    {
        if let (false, Some(place)) = (installing(), place(app)) {
            let _ = fs::remove_file(place.with_extension("new"));
            for f in place.parent().and_then(|d| fs::read_dir(d).ok()).into_iter().flatten().flatten() {
                let name = f.file_name(); let name = name.to_string_lossy();
                if name.starts_with("server") && name.ends_with(".tar.gz") && name != crate::server::PACKED { let _ = fs::remove_file(f.path()); }
            }
        }
        installers_gone(app);
    }
}
/// The updater’s copies of the installer, which it leaves in the folder for temporary files.
#[cfg(windows)]
fn installers_gone(app: &AppHandle) -> bool {
    let ours = format!("{}-", app.package_info().name);
    fs::read_dir(std::env::temp_dir()).into_iter().flatten().flatten().filter(|f| { let name = f.file_name(); let name = name.to_string_lossy(); name.starts_with(&ours) && name.contains("-updater-") })
        .fold(true, |gone, old| fs::remove_dir_all(old.path()).is_ok() && gone)
}
/// Hidden, and named after what it is for, should anybody find it.
#[cfg(unix)]
fn beside(place: &Path) -> PathBuf { place.with_file_name(format!(".{}.new", place.file_name().unwrap_or_default().to_string_lossy())) }

/// Written beside the old one and then given its name, which is one step. The old one stays whole until then, and what
/// runs from it goes on. It keeps the name somebody gave it, so what points to it still does.
#[cfg(target_os = "linux")]
fn put_in(place: &Path, _: &Update, bytes: &[u8]) -> Answer<()> {
    if !bytes.starts_with(b"\x7fELF") || bytes.get(8..11) != Some(b"AI\x02") { return Err("What was fetched isn’t an AppImage.".into()); }
    let fresh = beside(place);
    let put = || -> std::io::Result<()> {
        write(&fresh, bytes)?;
        fs::set_permissions(&fresh, fs::metadata(place)?.permissions())?;
        fs::rename(&fresh, place)
    };
    put().map_err(|e| { let _ = fs::remove_file(&fresh); format!("It could not be put in the place of this one. Is the disk full? ({e})") })?;
    if let Some(parent) = place.parent() { settle(parent); }
    Ok(())
}

/// Unpacked beside it, and then the two change places, which is one step too. macOS may forbid an app that isn’t signed
/// with an Apple account to do that. Then it stays as it is: nobody is asked for a password.
#[cfg(target_os = "macos")]
fn put_in(place: &Path, _: &Update, bytes: &[u8]) -> Answer<()> {
    use std::{ffi::CString, os::unix::ffi::OsStrExt};
    let stage = beside(place);
    let put = || -> std::io::Result<()> {
        fs::create_dir(&stage)?;
        tar::Archive::new(flate2::read::GzDecoder::new(bytes)).unpack(&stage)?;
        let fresh = stage.join("Seedee.app");
        if !fresh.join("Contents/Info.plist").is_file() { return Err(std::io::Error::other("there is no app in it")); }
        let text = |p: &Path| CString::new(p.as_os_str().as_bytes()).map_err(std::io::Error::other);
        let (from, to) = (text(&fresh)?, text(place)?);
        // SAFETY: both texts end in a zero and are there for as long as they are read
        unsafe {
            libc::sync();
            if libc::renamex_np(from.as_ptr(), to.as_ptr(), libc::RENAME_SWAP) != 0 { return Err(std::io::Error::last_os_error()); }
        }
        Ok(())
    };
    let done = put();
    let _ = fs::remove_dir_all(&stage); // with the old one in it, or the new one that couldn’t go in
    done.map_err(|e| match e.raw_os_error() {
        Some(libc::EPERM | libc::EACCES) => "macOS doesn’t let Seedee replace itself.".into(),
        _ => format!("It could not be put in the place of this one. Is the disk full? ({e})"),
    })
}

/// The installer closes this, puts the new one in and opens it (windows/hooks.nsh sees to it that it can be cut off).
#[cfg(windows)]
fn put_in(_: &Path, update: &Update, bytes: &[u8]) -> Answer<()> {
    update.install(bytes).map_err(said("Windows didn’t let the installer run"))
}
/// Whether an installer is at work, which says so with a name every program can ask for.
#[cfg(windows)]
fn installing() -> bool {
    use windows_sys::Win32::{Foundation::CloseHandle, System::Threading::{OpenMutexW, SYNCHRONIZATION_SYNCHRONIZE}};
    let name: Vec<u16> = "io.github.kcybe.seedee-installing\0".encode_utf16().collect();
    // SAFETY: the name ends in a zero, and the handle is closed right away
    unsafe { let h = OpenMutexW(SYNCHRONIZATION_SYNCHRONIZE, 0, name.as_ptr()); if !h.is_null() { CloseHandle(h); } !h.is_null() }
}
/// One that was started a moment ago gets some time to say it.
#[cfg(windows)]
fn wait_for_installer(dir: &Path) -> bool {
    let fresh = || fs::metadata(dir.join("ready/tried")).and_then(|m| m.modified()).is_ok_and(|t| t.elapsed().is_ok_and(|e| e < Duration::from_secs(15)));
    loop {
        if installing() { return true; }
        if !fresh() { return false; }
        std::thread::sleep(Duration::from_millis(250));
    }
}
