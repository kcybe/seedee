//! What a desktop gives an app and a web page doesn't get: a tray, a small window, keys everywhere on the computer,
//! and going on while the window is closed. The page says when (app/src/lib/desktop.ts), and is told what was pressed.

use std::{fs, panic::{catch_unwind, AssertUnwindSafe}, path::PathBuf, sync::{atomic::{AtomicBool, Ordering::Relaxed}, Mutex}};

use serde::{Deserialize, Serialize};
use tauri::{
    include_image, ipc::Channel, menu::{Menu, MenuItem, PredefinedMenuItem}, tray::{TrayIcon, TrayIconBuilder},
    AppHandle, LogicalSize, Manager, PhysicalPosition, PhysicalSize, State, WebviewWindow, Window, WindowEvent, Wry,
};
use crate::frame;
use tauri_plugin_global_shortcut::{Builder, Code, GlobalShortcut, GlobalShortcutExt, Modifiers, Shortcut, ShortcutState};

const SMALL: LogicalSize<f64> = LogicalSize { width: 360.0, height: 132.0 };
const EDGE: f64 = 24.0; // how far from the corner a small window starts
/// Held with three other keys, which little else wants. On Windows those are Ctrl, Alt and Win: AltGr is Ctrl and Alt
/// there, so with Shift it types capitals such as Ń and Ñ on many keyboards. The settings page shows the keys
/// (app/src/components/Desktop.tsx).
const HELD: Modifiers = Modifiers::CONTROL.union(Modifiers::ALT).union(if cfg!(windows) { Modifiers::SUPER } else { Modifiers::SHIFT });
const KEYS: [(Code, &str); 3] = [(Code::KeyP, "toggle"), (Code::KeyN, "next"), (Code::KeyB, "prev")];

/// What the page is told.
#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub enum Told { Key(&'static str), Away(bool), Full(bool) }

#[derive(Default)]
pub struct Desk {
    page: Mutex<Option<Channel<Told>>>,
    keep: AtomicBool,                             // closing the window only hides it
    big: Mutex<Option<Big>>,                      // how the window was before it was made small; none while it isn't
    small: Mutex<Option<PhysicalPosition<i32>>>,  // where the small one was last
    tray: Mutex<Option<Entries>>,
}
#[derive(Clone, Copy)]
struct Big { place: PhysicalPosition<i32>, size: PhysicalSize<u32>, maximized: bool, fullscreen: bool }
struct Entries { icon: TrayIcon, song: MenuItem<Wry>, toggle: MenuItem<Wry>, next: MenuItem<Wry>, prev: MenuItem<Wry>, eject: MenuItem<Wry> }

fn tell(app: &AppHandle, what: Told) { if let Some(page) = &*app.state::<Desk>().page.lock().unwrap() { let _ = page.send(what); } }
fn main_window(app: &AppHandle) -> Option<WebviewWindow> { app.get_webview_window("main") }

/// The window, back from wherever it is: hidden, minimized or behind others.
pub fn show(app: &AppHandle) {
    if let Some(w) = main_window(app) { let _ = w.unminimize(); let _ = w.show(); let _ = w.set_focus(); }
    tell(app, Told::Away(false));
}
/// The same, and full size: what somebody means by “Show Seedee”, or by starting it again.
pub fn show_all(app: &AppHandle) { show(app); tell(app, Told::Full(true)); }

// ---------- the tray ----------
/// A computer without a tray is fine, and then closing the window goes on quitting.
pub fn tray(app: &AppHandle) {
    // the library under it panics on a Linux that has no appindicator installed
    match catch_unwind(AssertUnwindSafe(|| make_tray(app))) {
        Ok(Ok(made)) => *app.state::<Desk>().tray.lock().unwrap() = Some(made),
        Ok(Err(e)) => eprintln!("There is no tray: {e}"),
        Err(_) => eprintln!("There is no tray"),
    }
}
fn make_tray(app: &AppHandle) -> tauri::Result<Entries> {
    let entry = |id: &str, text: &str, on: bool| MenuItem::with_id(app, id, text, on, None::<&str>);
    let (song, toggle) = (entry("song", "Nothing playing", false)?, entry("toggle", "Play", false)?);
    let (next, prev, eject) = (entry("next", "Next", false)?, entry("prev", "Previous", false)?, entry("eject", "Eject", false)?);
    let (show, quit, line) = (entry("show", "Show Seedee", true)?, entry("quit", "Quit", true)?, PredefinedMenuItem::separator(app)?);
    let below = PredefinedMenuItem::separator(app)?;
    let menu = Menu::with_items(app, &[&song, &line, &toggle, &next, &prev, &eject, &below, &show, &quit])?;
    let builder = TrayIconBuilder::with_id("seedee").menu(&menu).tooltip("Seedee").on_menu_event(|app, event| match event.id().as_ref() {
        "toggle" => tell(app, Told::Key("toggle")),
        "next" => tell(app, Told::Key("next")),
        "prev" => tell(app, Told::Key("prev")),
        "eject" => tell(app, Told::Key("eject")),
        "show" => show_all(app),
        "quit" => app.exit(0),
        _ => {}
    });
    // the menu bar of a Mac paints the icon itself, light or dark; a Linux panel shows it as it is
    #[cfg(target_os = "macos")]
    let builder = builder.icon_templated(include_image!("tray/template.png"));
    #[cfg(not(target_os = "macos"))]
    let builder = builder.icon(include_image!("tray/icon.png"));
    Ok(Entries { icon: builder.build(app)?, song, toggle, next, prev, eject })
}

/// Whether a tray shows our icon, so that a hidden window can be had back from it.
#[cfg(target_os = "linux")]
fn hosted() -> bool {
    // a Linux desktop may have none: the icon is then made all the same, and nobody sees it
    let ask = || -> zbus::Result<bool> {
        let bus = zbus::blocking::connection::Builder::session()?.method_timeout(std::time::Duration::from_secs(1)).build()?;
        let watcher = "org.kde.StatusNotifierWatcher";
        let get = |what: &str| -> zbus::Result<zbus::zvariant::OwnedValue> {
            bus.call_method(Some(watcher), "/StatusNotifierWatcher", Some("org.freedesktop.DBus.Properties"), "Get", &(watcher, what))?.body().deserialize()
        };
        if !bool::try_from(get("IsStatusNotifierHostRegistered")?)? { return Ok(false); }
        // Now and then the library under the icon asks too early at the start, and ours never gets there. A tray that
        // doesn't say which it has is believed. It names them ":1.5/some/path" or ":1.5@/some/path".
        let Ok(icons) = get("RegisteredStatusNotifierItems").and_then(|v| Ok(Vec::<String>::try_from(v)?)) else { return Ok(true) };
        let ours = |icon: &String| -> zbus::Result<bool> {
            let owner = icon.split(['/', '@']).next().unwrap_or_default();
            let pid: u32 = bus.call_method(Some("org.freedesktop.DBus"), "/org/freedesktop/DBus", Some("org.freedesktop.DBus"), "GetConnectionUnixProcessID", &owner)?.body().deserialize()?;
            Ok(pid == std::process::id())
        };
        Ok(icons.iter().any(|icon| ours(icon).unwrap_or(false)))
    };
    ask().unwrap_or(false)
}
#[cfg(not(target_os = "linux"))]
fn hosted() -> bool { true }
fn reachable(app: &AppHandle) -> bool { app.state::<Desk>().tray.lock().unwrap().is_some() && hosted() }

#[derive(Deserialize)]
pub struct Now { line: String, on: bool, playing: bool, eject: bool } // `on`: there is something to play or pause

#[tauri::command]
pub fn now_playing(desk: State<'_, Desk>, now: Now) {
    let Some(tray) = &*desk.tray.lock().unwrap() else { return };
    let line = if now.line.is_empty() { "Nothing playing".to_owned() } else { short(&now.line) };
    let _ = tray.icon.set_tooltip(Some(if now.line.is_empty() { "Seedee" } else { &line })); // Linux has no such thing
    let _ = tray.song.set_text(line.replace('&', "&&")); // or it would underline the letter after it
    let _ = tray.toggle.set_text(if now.playing { "Pause" } else { "Play" });
    for entry in [&tray.toggle, &tray.next, &tray.prev] { let _ = entry.set_enabled(now.on); }
    let _ = tray.eject.set_enabled(now.eject);
}
// a menu is as wide as its longest line
fn short(line: &str) -> String { if line.chars().count() <= 48 { line.to_owned() } else { format!("{}…", line.chars().take(47).collect::<String>().trim_end()) } }

/// The page has loaded and listens. It shows no small player yet, so a small window becomes big again.
#[tauri::command]
pub async fn attach(app: AppHandle, news: Channel<Told>) {
    *app.state::<Desk>().page.lock().unwrap() = Some(news);
    let _ = grow(&app);
}

// ---------- closing ----------
/// Says whether there is a tray to come back from; without one closing still quits.
#[tauri::command]
pub fn keep_playing(app: AppHandle, on: bool) -> bool {
    app.state::<Desk>().keep.store(on, Relaxed);
    reachable(&app)
}
pub fn window_event(window: &Window, event: &WindowEvent) {
    let WindowEvent::CloseRequested { api, .. } = event else { return };
    let app = window.app_handle();
    remember(app);
    // asked now and not at the start, because trays come and go
    if !app.state::<Desk>().keep.load(Relaxed) || !reachable(app) { return; }
    api.prevent_close();
    // hidden while it fills the screen of a Mac, a window leaves that screen black
    #[cfg(target_os = "macos")]
    if window.is_fullscreen().unwrap_or(false) {
        let (window, app) = (window.clone(), app.clone());
        let _ = window.set_fullscreen(false);
        std::thread::spawn(move || { std::thread::sleep(std::time::Duration::from_secs(1)); let _ = window.hide(); tell(&app, Told::Away(true)); });
        return;
    }
    let _ = window.hide();
    tell(app, Told::Away(true));
}

// ---------- the small window ----------
/// Says whether the page has to make the corners round, as nothing else does (frame.rs).
#[tauri::command]
pub async fn mini_player(app: AppHandle, on: bool) -> Result<bool, String> {
    if on { shrink(&app) } else { grow(&app) }.map_err(|e| e.to_string())
}
#[tauri::command]
pub fn drag_window(window: WebviewWindow) { let _ = window.start_dragging(); }

// The same window, made small: a second one would be a second player with a sound of its own.
fn shrink(app: &AppHandle) -> tauri::Result<bool> {
    let (Some(w), desk) = (main_window(app), app.state::<Desk>()) else { return Ok(false) };
    if desk.big.lock().unwrap().is_some() { return Ok(frame::OPEN.load(Relaxed)); }
    let (maximized, fullscreen) = (w.is_maximized()?, w.is_fullscreen()?);
    if fullscreen {
        w.set_fullscreen(false)?;
        #[cfg(target_os = "macos")] std::thread::sleep(std::time::Duration::from_secs(1)); // it slides back, and can't be sized until it has
    }
    if maximized { w.unmaximize()?; }
    let big = Big { place: w.outer_position()?, size: w.inner_size()?, maximized, fullscreen };
    *desk.big.lock().unwrap() = Some(big); // no lock is held while the window is asked for something: the thread that answers may want it
    w.set_min_size(None::<LogicalSize<f64>>)?; // the usual smallest size is far bigger than this
    let open = frame::small(&w)?;
    w.set_size(SMALL)?;
    w.set_min_size(Some(SMALL))?;
    w.set_max_size(Some(SMALL))?;
    w.set_maximizable(false)?;
    w.set_always_on_top(true)?; // Wayland lets nobody do this, or say where a window goes
    if let Some(place) = place(app, &w) { w.set_position(place)?; }
    Ok(open)
}
fn grow(app: &AppHandle) -> tauri::Result<bool> {
    remember(app);
    let (Some(w), desk) = (main_window(app), app.state::<Desk>()) else { return Ok(false) };
    let Some(big) = desk.big.lock().unwrap().take() else { return Ok(false) };
    let least = app.config().app.windows.first().and_then(|c| Some(LogicalSize::new(c.min_width?, c.min_height?)));
    w.set_always_on_top(false)?;
    w.set_max_size(None::<LogicalSize<f64>>)?;
    w.set_min_size(None::<LogicalSize<f64>>)?;
    w.set_maximizable(true)?;
    frame::large(&w)?;
    w.set_size(big.size)?;
    w.set_min_size(least)?;
    w.set_position(big.place)?;
    if big.maximized { w.maximize()?; }
    if big.fullscreen { w.set_fullscreen(true)?; }
    Ok(false)
}
fn note(app: &AppHandle) -> Option<PathBuf> { Some(app.path().app_config_dir().ok()?.join("mini.json")) }
/// Where the small window is, kept for the next time, also after quitting.
pub fn remember(app: &AppHandle) {
    let desk = app.state::<Desk>();
    if desk.big.lock().unwrap().is_none() { return; }
    let Some(at) = main_window(app).and_then(|w| w.outer_position().ok()) else { return };
    *desk.small.lock().unwrap() = Some(at);
    if let Some(file) = note(app) { let _ = file.parent().map(fs::create_dir_all); let _ = fs::write(file, serde_json::json!([at.x, at.y]).to_string()); }
}
// Where it was, if that is still on a screen; or else the top right corner of the screen the big one is on.
fn place(app: &AppHandle, w: &WebviewWindow) -> Option<PhysicalPosition<i32>> {
    let was = *app.state::<Desk>().small.lock().unwrap();
    let was = was.or_else(|| serde_json::from_str::<[i32; 2]>(&fs::read_to_string(note(app)?).ok()?).ok().map(|[x, y]| PhysicalPosition::new(x, y)));
    let screens = w.available_monitors().ok()?;
    let seen = |p: &PhysicalPosition<i32>| screens.iter().any(|s| {
        let (at, size) = (s.position(), s.size());
        p.x >= at.x && p.y >= at.y && p.x < at.x + size.width as i32 - 80 && p.y < at.y + size.height as i32 - 40
    });
    if let Some(p) = was.filter(seen) { return Some(p); }
    let screen = w.current_monitor().ok().flatten().or_else(|| screens.first().cloned())?;
    let (area, scale) = (screen.work_area(), screen.scale_factor());
    Some(PhysicalPosition::new(area.position.x + area.size.width as i32 - ((SMALL.width + EDGE) * scale) as i32, area.position.y + (EDGE * scale) as i32))
}

// ---------- keys everywhere ----------
/// Takes the three shortcuts from the whole computer, or gives them back. What it says when it can't goes in the settings.
#[tauri::command]
pub fn take_keys(app: AppHandle, on: bool) -> Result<(), String> {
    if on { refused()?; }
    // only now is there a thread that watches for keys
    if app.try_state::<GlobalShortcut<Wry>>().is_none() {
        if !on { return Ok(()); }
        let heard = Builder::new().with_handler(|app, shortcut, event| {
            if event.state != ShortcutState::Pressed { return; }
            if let Some((_, what)) = KEYS.iter().find(|(key, _)| shortcut.key == *key) { tell(app, Told::Key(what)); }
        });
        app.plugin(heard.build()).map_err(|e| format!("The system refused ({e})."))?;
    }
    let shortcuts = app.global_shortcut();
    let _ = shortcuts.unregister_all();
    if !on { return Ok(()); }
    for (key, _) in KEYS {
        if shortcuts.register(Shortcut::new(Some(HELD), key)).is_err() {
            let _ = shortcuts.unregister_all();
            return Err("The system wouldn’t give these keys. Another program may have them.".into());
        }
    }
    Ok(())
}
// On Linux only X11 hands out keys. Elsewhere it seems to work and nothing ever comes, so it is said beforehand.
fn refused() -> Result<(), String> {
    #[cfg(target_os = "linux")]
    {
        let set = |name| std::env::var_os(name).is_some_and(|v| !v.is_empty());
        if set("WAYLAND_DISPLAY") || std::env::var("XDG_SESSION_TYPE").is_ok_and(|t| t == "wayland") {
            return Err("Wayland doesn’t let an app take keys from the whole computer.".into());
        }
        if !set("DISPLAY") { return Err("This desktop has no way to take keys from the whole computer.".into()); }
    }
    Ok(())
}

// ---------- the sound ----------
/// Whether a song that has waited plays late, as it does with PulseAudio's library before 17 (`#anew` in
/// app/src/cd/audio.js). WebKit plays through the library found here: in the AppImage its own, else the computer's.
/// None where that can't be found out.
#[tauri::command]
pub fn waited_late() -> Option<bool> {
    #[cfg(target_os = "linux")]
    return pulse().map(|version| version < 17);
    #[cfg(not(target_os = "linux"))]
    Some(false)
}
#[cfg(target_os = "linux")]
fn pulse() -> Option<u32> {
    use std::{ffi::{c_char, CStr}, mem::ManuallyDrop};
    // SAFETY: a library that every sound of the app goes through anyway; it stays loaded, and the text it gives is its own
    let version = unsafe {
        let library = ManuallyDrop::new(libloading::Library::new("libpulse.so.0").ok()?);
        let ask = library.get::<unsafe extern "C" fn() -> *const c_char>(b"pa_get_library_version\0").ok()?;
        CStr::from_ptr(ask())
    };
    version.to_str().ok()?.split('.').next()?.parse().ok()
}
