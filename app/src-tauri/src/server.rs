//! The server on this computer: fetching it, starting it, and stopping it with the app.
//!
//! It comes packed inside the app (scripts/build-app.sh does that), or is downloaded. Either way it was made
//! together with this build of the app, and its checksum is built in here. Nothing else is ever unpacked or run.

use std::{
    fs, io::{self, Read, Write}, net::{SocketAddr, TcpListener, TcpStream}, path::{Path, PathBuf},
    process::{Child, ChildStdin, Command, Stdio}, sync::{atomic::{AtomicBool, Ordering::Relaxed}, Mutex}, time::{Duration, Instant},
};

use serde::Serialize;
use sha2::{Digest, Sha256};
use tauri::{ipc::Channel, plugin::{Builder, TauriPlugin}, AppHandle, Manager, State, Wry};
use tauri_plugin_opener::OpenerExt;

const VERSION: &str = env!("CARGO_PKG_VERSION");
/// The server inside the app: scripts/build-app.sh gives it this name.
pub const PACKED: &str = concat!("server-", env!("CARGO_PKG_VERSION"), ".tar.gz");
const PORT: u16 = 5190;
const LIMIT: u64 = 600 << 20;

#[derive(Default)]
pub struct Running { process: Mutex<Option<Process>>, asked: AtomicBool } // `asked`: the page wanted it since the app was opened
struct Process {
    child: Child, stdin: Option<ChildStdin>, address: String,
    #[cfg(windows)] _all: Option<std::os::windows::io::OwnedHandle>, // the job; letting go of it ends what is left
}

#[derive(Serialize, Clone)]
pub struct News { done: u64, total: u64 }
#[derive(Serialize)]
pub struct Here { ready: bool, offered: bool, before: bool, folder: String } // `before`: an earlier version’s server was here

type Answer<T> = Result<T, String>;
fn said<E: std::fmt::Display>(what: &str) -> impl FnOnce(E) -> String + '_ { move |e| format!("{what} ({e})") }

/// A setting from the build. While developing it can also come from the environment.
fn setting(name: &str, built: Option<&'static str>) -> Option<String> {
    if cfg!(debug_assertions) { if let Ok(v) = std::env::var(name) { return Some(v); } }
    built.filter(|v| !v.is_empty()).map(str::to_owned)
}
fn checksum() -> Option<String> { setting("SEEDEE_SERVER_SHA256", option_env!("SEEDEE_SERVER_SHA256")).map(|s| s.trim().to_lowercase()) }
enum Source { Inside(PathBuf), Address(String) }
fn source(app: &AppHandle) -> Option<(Source, String)> {
    let sum = checksum()?;
    let inside = app.path().resource_dir().ok().map(|d| d.join(PACKED)).filter(|f| f.is_file());
    let from = match inside { Some(file) => Source::Inside(file), None => Source::Address(setting("SEEDEE_SERVER_URL", option_env!("SEEDEE_SERVER_URL"))?) };
    Some((from, sum))
}

struct Places { programs: PathBuf, program: PathBuf, home: PathBuf, music: PathBuf, used: PathBuf }
fn places(app: &AppHandle) -> Answer<Places> {
    let data = app.path().app_local_data_dir().map_err(said("There is no folder for the app’s data"))?;
    let home = data.join("home");
    let music = app.path().audio_dir().map(|d| d.join("Seedee")).unwrap_or_else(|_| home.join("Music"));
    let programs = data.join("server");
    // named after what is in it, so another build of the app brings its own server
    let name = checksum().map_or(VERSION.to_owned(), |s| format!("{VERSION}-{}", s.chars().take(12).collect::<String>()));
    Ok(Places { program: programs.join(name), programs, home, music, used: data.join("server-used") })
}
fn node(program: &Path) -> PathBuf { program.join(if cfg!(windows) { "node.exe" } else { "node" }) }

#[tauri::command]
pub fn server_here(app: AppHandle) -> Answer<Here> {
    let p = places(&app)?;
    let before = fs::read_dir(&p.programs).into_iter().flatten().flatten().any(|e| node(&e.path()).exists());
    Ok(Here { ready: node(&p.program).exists(), offered: source(&app).is_some(), before, folder: p.music.display().to_string() })
}

#[tauri::command]
pub async fn install_server(app: AppHandle, news: Channel<News>) -> Answer<()> {
    let p = places(&app)?;
    let (from, sum) = source(&app).ok_or("There is no server to download for this computer yet.")?;
    tauri::async_runtime::spawn_blocking(move || install(&p, from, &sum, &news)).await.map_err(said("The download stopped"))?
}

fn install(p: &Places, from: Source, sum: &str, news: &Channel<News>) -> Answer<()> {
    if node(&p.program).exists() { return Ok(()); }
    fs::create_dir_all(&p.programs).map_err(said("Could not make a folder for the server"))?;
    let fresh = p.programs.join("new");
    let (from, total): (Box<dyn Read>, u64) = match from {
        Source::Inside(packed) => {
            let f = fs::File::open(packed).map_err(said("The server inside the app could not be opened"))?;
            let size = f.metadata().map(|m| m.len()).unwrap_or(0);
            (Box::new(f), size)
        }
        Source::Address(url) => {
            let r = ureq::get(&url).call().map_err(said("The server could not be downloaded. Check your connection and try again."))?;
            let size = r.headers().get("content-length").and_then(|v| v.to_str().ok()?.parse().ok()).unwrap_or(0);
            (Box::new(r.into_body().into_reader()), size)
        }
    };
    // kept in memory until it is checked, so that what is unpacked is what was checked
    let (mut body, mut packed, mut hash) = (from.take(LIMIT), Vec::with_capacity(total.min(LIMIT) as usize), Sha256::new());
    let (mut part, mut done, mut told) = (vec![0u8; 1 << 16], 0u64, Instant::now());
    loop {
        let n = body.read(&mut part).map_err(said("The download broke off. Try again."))?;
        if n == 0 { break; }
        hash.update(&part[..n]);
        packed.extend_from_slice(&part[..n]);
        done += n as u64;
        if told.elapsed() > Duration::from_millis(80) { told = Instant::now(); let _ = news.send(News { done, total }); }
    }
    let _ = news.send(News { done, total: done });
    let got = hash.finalize().iter().map(|b| format!("{b:02x}")).collect::<String>();
    if got != sum { return Err("That isn’t the server that belongs to this app, so it was thrown away. Try again.".into()); }
    // unpacked beside its place and then moved, so a server that is there is always whole
    let _ = fs::remove_dir_all(&fresh);
    tar::Archive::new(flate2::read::GzDecoder::new(&packed[..])).unpack(&fresh).map_err(said("Could not unpack the server. Is the disk full?"))?;
    put(&fresh, &p.program).map_err(said("Could not put the server in its place"))?;
    // the servers of earlier versions have no use any more, nor has what they were unpacked from
    for old in fs::read_dir(&p.programs).into_iter().flatten().flatten().map(|e| e.path()).filter(|f| *f != p.program) { let _ = fs::remove_dir_all(&old).or_else(|_| fs::remove_file(&old)); }
    Ok(())
}

// On Windows a virus scanner reads what was just written, and while it has a file open the folder can't be moved.
fn put(fresh: &Path, place: &Path) -> io::Result<()> {
    let began = Instant::now();
    loop {
        match fs::rename(fresh, place) {
            Err(_) if cfg!(windows) && began.elapsed() < Duration::from_secs(60) => std::thread::sleep(Duration::from_millis(200)),
            done => return done,
        }
    }
}

#[tauri::command]
pub async fn start_server(app: AppHandle) -> Answer<String> {
    app.state::<Running>().asked.store(true, Relaxed);
    tauri::async_runtime::spawn_blocking(move || {
        let address = start(&app)?;
        if let Ok(p) = places(&app) { if !p.used.exists() { let _ = fs::write(p.used, b""); } }
        Ok(address)
    }).await.map_err(said("The server didn’t start"))?
}
/// Whoever used it last time will want it again, and it can start while the window is still being made. The page then
/// asks as ever, and gets the one that is there. If it fails, it is tried again then, and the page says why.
/// A page that hasn’t asked after a minute uses another server now, so this one goes, and doesn’t start early again.
pub fn plugin() -> TauriPlugin<Wry> {
    Builder::new("server").setup(|app, _| {
        let app = app.clone();
        std::thread::spawn(move || {
            let Some(p) = places(&app).ok().filter(|p| p.used.exists() && node(&p.program).exists()) else { return };
            let _ = start(&app);
            std::thread::sleep(Duration::from_secs(60));
            app.state::<Running>().end(&p.used, false);
        });
        Ok(())
    }).build()
}

fn start(app: &AppHandle) -> Answer<String> {
    let running: State<Running> = app.state();
    let mut now = running.process.lock().unwrap();
    if let Some(p) = now.as_mut() { if matches!(p.child.try_wait(), Ok(None)) { return Ok(p.address.clone()); } }
    *now = None;
    let p = places(app)?;
    fs::create_dir_all(&p.home).and_then(|_| fs::create_dir_all(&p.music)).map_err(said("Could not make a folder for your collection"))?;
    // the usual port, so other apps on this computer find it too; any other when that is taken
    let port = TcpListener::bind(("127.0.0.1", PORT)).or_else(|_| TcpListener::bind(("127.0.0.1", 0))).and_then(|l| l.local_addr()).map_err(said("There is no free port"))?.port();
    let log = p.home.join("server.log");
    let out = fs::File::create(&log).map_err(said("Could not write the server’s log"))?;
    let mut command = Command::new(node(&p.program));
    command.arg("bin/server.js").current_dir(&p.program)
        .env("NODE_ENV", "production").env("HOST", "127.0.0.1").env("PORT", port.to_string())
        .env("SEEDEE_HOME", &p.home).env("SEEDEE_MUSIC", &p.music).env("SEEDEE_PARENT", "app")
        .env_remove("NODE_OPTIONS").env_remove("APP_KEY")
        .stdin(Stdio::piped()).stdout(out.try_clone().map_err(said("Could not write the server’s log"))?).stderr(out);
    // With `tauri dev` the window shows Vite's page, which the server doesn't know as the app. A finished app
    // has its own address, and this isn't in it.
    #[cfg(dev)]
    if let Some(page) = &app.config().build.dev_url {
        let listed = std::env::var("SEEDEE_ORIGINS").unwrap_or_default();
        command.env("SEEDEE_ORIGINS", format!("{listed},{}", page.origin().ascii_serialization()));
    }
    // an AppImage changes where libraries come from; the server brings its own
    #[cfg(target_os = "linux")] command.env_remove("LD_LIBRARY_PATH");
    #[cfg(windows)] { use std::os::windows::process::CommandExt; command.creation_flags(0x0800_0000); } // no console window
    let mut child = command.spawn().map_err(said("The server didn’t start"))?;
    let stdin = child.stdin.take();
    let mut process = Process {
        #[cfg(windows)] _all: keep_together(&child).ok(),
        child, stdin, address: format!("http://127.0.0.1:{port}"),
    };

    // It writes its first line as soon as it listens, so that is when to ask. Without one it is asked now and then: on
    // Windows it takes long to find out that nobody listens yet.
    let (began, mut asked) = (Instant::now(), Instant::now());
    loop {
        if let Ok(Some(status)) = process.child.try_wait() {
            let last = fs::read_to_string(&log).unwrap_or_default().lines().rev().find(|l| !l.trim().is_empty()).unwrap_or_default().chars().take(800).collect::<String>();
            if status.code() == Some(65) && !last.is_empty() { return Err(last); } // it says itself what somebody can do (server/bin/server.ts)
            return Err(format!("The server stopped right after starting ({status}). {last}"));
        }
        if asked.elapsed() > Duration::from_millis(300) || fs::metadata(&log).is_ok_and(|m| m.len() > 0) {
            if answers(port) { break; }
            asked = Instant::now();
        }
        if began.elapsed() > Duration::from_secs(40) { stop_process(process); return Err("The server is taking too long to start. Try again.".into()); }
        std::thread::sleep(Duration::from_millis(5));
    }
    let address = process.address.clone();
    *now = Some(process);
    Ok(address)
}
/// Windows ends what a program started only if somebody sees to it. Node does for its own children and lets theirs
/// go, and yt-dlp.exe starts itself again: so the server is put in a job that keeps all of it, and ends with the app.
#[cfg(windows)]
fn keep_together(child: &Child) -> io::Result<std::os::windows::io::OwnedHandle> {
    use std::os::windows::io::{AsRawHandle, FromRawHandle, OwnedHandle};
    use windows_sys::Win32::System::JobObjects::*;
    let mut limits = JOBOBJECT_EXTENDED_LIMIT_INFORMATION::default();
    limits.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;
    // SAFETY: the handles are open for as long as they are used, and `limits` is as long as it is said to be
    unsafe {
        let job = CreateJobObjectW(std::ptr::null(), std::ptr::null());
        if job.is_null() { return Err(io::Error::last_os_error()); }
        let job = OwnedHandle::from_raw_handle(job);
        let set = SetInformationJobObject(job.as_raw_handle(), JobObjectExtendedLimitInformation, (&raw const limits).cast(), size_of_val(&limits) as u32);
        if set == 0 || AssignProcessToJobObject(job.as_raw_handle(), child.as_raw_handle()) == 0 { return Err(io::Error::last_os_error()); }
        Ok(job)
    }
}
fn answers(port: u16) -> bool {
    let ask = || -> io::Result<bool> {
        let mut s = TcpStream::connect_timeout(&SocketAddr::from(([127, 0, 0, 1], port)), Duration::from_millis(300))?;
        s.set_read_timeout(Some(Duration::from_secs(3)))?;
        write!(s, "GET /api/server HTTP/1.1\r\nHost: 127.0.0.1:{port}\r\nConnection: close\r\n\r\n")?;
        let mut head = [0; 12];
        s.read_exact(&mut head)?;
        Ok(head.ends_with(b"200"))
    };
    ask().unwrap_or(false)
}

/// Closing its input asks the server to finish what it is doing; after three seconds it isn't asked any more.
fn stop_process(mut p: Process) {
    drop(p.stdin.take());
    let began = Instant::now();
    while began.elapsed() < Duration::from_secs(3) {
        if !matches!(p.child.try_wait(), Ok(None)) { return; }
        std::thread::sleep(Duration::from_millis(30));
    }
    let _ = p.child.kill();
    let _ = p.child.wait();
}
impl Running {
    /// Ends the server if the app is closing, or if it was started early for nothing.
    fn end(&self, used: &Path, closing: bool) {
        let mut now = self.process.lock().unwrap();
        // A page says that it wants it before it waits for the lock. So that is seen here, or the page finds none
        // afterwards and starts it again.
        let asked = self.asked.load(Relaxed);
        if closing || !asked { if let Some(p) = now.take() { stop_process(p); } }
        if !asked { let _ = fs::remove_file(used); }
    }
}
pub fn stop(app: &AppHandle) { app.state::<Running>().end(&places(app).map(|p| p.used).unwrap_or_default(), true); }

#[tauri::command]
pub fn open_music(app: AppHandle) -> Answer<()> {
    let p = places(&app)?;
    fs::create_dir_all(&p.music).map_err(said("Could not make the folder"))?;
    app.opener().open_path(p.music.display().to_string(), None::<&str>).map_err(said("Could not open the folder"))
}

#[cfg(test)]
mod tests {
    use super::*;

    /// A packed server with these files, and its checksum.
    fn pack(files: &[(&str, &str)]) -> (Vec<u8>, String) {
        let mut tar = tar::Builder::new(flate2::write::GzEncoder::new(Vec::new(), flate2::Compression::fast()));
        for (name, text) in files {
            let mut head = tar::Header::new_gnu();
            head.set_size(text.len() as u64);
            head.set_mode(0o755);
            tar.append_data(&mut head, name, text.as_bytes()).unwrap();
        }
        let packed = tar.into_inner().unwrap().finish().unwrap();
        let sum = sum(&packed);
        (packed, sum)
    }
    fn sum(packed: &[u8]) -> String { Sha256::digest(packed).iter().map(|b| format!("{b:02x}")).collect() }
    const NODE: &str = if cfg!(windows) { "node.exe" } else { "node" };

    /// The app's folder, where an earlier version left its server.
    struct At { data: PathBuf, places: Places }
    impl At {
        fn new(name: &str) -> Self {
            let data = std::env::temp_dir().join(format!("seedee-{name}-{}", std::process::id()));
            let programs = data.join("server");
            for f in [format!("old/{NODE}"), "old/node_modules/a/b/index.js".into(), "new/half".into()] {
                let f = programs.join(f);
                fs::create_dir_all(f.parent().unwrap()).unwrap();
                fs::write(f, "old").unwrap();
            }
            fs::write(programs.join("download"), "half").unwrap();
            Self { places: Places { program: programs.join("fresh"), programs, home: data.join("home"), music: data.join("music"), used: data.join("used") }, data }
        }
        fn install(&self, packed: &[u8], sum: &str) -> Answer<()> {
            let file = self.data.join("packed");
            fs::write(&file, packed).unwrap();
            install(&self.places, Source::Inside(file), sum, &Channel::new(|_| Ok(())))
        }
        fn there(&self) -> Vec<String> {
            let mut names: Vec<_> = fs::read_dir(&self.places.programs).unwrap().map(|e| e.unwrap().file_name().into_string().unwrap()).collect();
            names.sort();
            names
        }
    }
    impl Drop for At { fn drop(&mut self) { let _ = fs::remove_dir_all(&self.data); } }

    #[test]
    fn the_server_of_an_earlier_version_goes_when_the_new_one_is_there() {
        let (at, (packed, sum)) = (At::new("goes"), pack(&[(NODE, "node"), ("app/server.js", "code")]));
        at.install(&packed, &sum).unwrap();
        assert_eq!(at.there(), ["fresh"]);
        assert_eq!(fs::read_to_string(at.places.program.join("app/server.js")).unwrap(), "code");
        at.install(b"not looked at any more", "").unwrap();
    }

    /// `cat` does what the server does: it ends once its input is closed.
    #[test] #[cfg(unix)]
    fn started_early_it_stays_only_if_the_page_asks() {
        let at = At::new("early");
        for (asked, closing, stays) in [(true, false, true), (false, false, false), (true, true, false), (false, true, false)] {
            let mut child = Command::new("cat").stdin(Stdio::piped()).spawn().unwrap();
            let running = Running { process: Mutex::new(Some(Process { stdin: child.stdin.take(), child, address: String::new() })), asked: asked.into() };
            fs::write(&at.places.used, "").unwrap();
            running.end(&at.places.used, closing);
            assert_eq!((running.process.lock().unwrap().is_some(), at.places.used.exists()), (stays, asked), "asked {asked}, closing {closing}");
            running.end(&at.places.used, true);
        }
    }

    #[test]
    fn what_is_not_the_server_is_not_unpacked() {
        let (at, (packed, _)) = (At::new("not"), pack(&[(NODE, "node")]));
        assert!(at.install(&packed, &sum(b"another")).unwrap_err().contains("thrown away"));
        assert!(!at.places.program.exists() && at.there().contains(&"old".into()));
    }

    #[test]
    fn half_a_server_never_gets_its_place_and_the_next_try_does() {
        let (at, (packed, whole)) = (At::new("half"), pack(&[(NODE, "node"), ("app/server.js", &"code ".repeat(50_000))]));
        let half = &packed[..packed.len() / 2];
        assert!(at.install(half, &sum(half)).unwrap_err().contains("Could not unpack"));
        assert!(!at.places.program.exists() && at.there().contains(&"old".into()));
        at.install(&packed, &whole).unwrap();
        assert_eq!(at.there(), ["fresh"]);
    }
}
