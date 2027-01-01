//! What is around the small window (desktop.rs). It has no title and no buttons. Its corners, its shadow and its edge are those that any other window of the system has, as far as the system draws them
//! for a window without a title; where it doesn't, the page makes the corners round (app/src/components/mini.css).

use std::sync::atomic::AtomicBool;
#[cfg(not(target_os = "macos"))] use std::sync::atomic::Ordering::Relaxed;

use tauri::WebviewWindow;

/// What is behind the window shows where the page leaves it open.
pub static OPEN: AtomicBool = AtomicBool::new(false);

/// Says whether the page has to make the corners round.
pub fn small(w: &WebviewWindow) -> tauri::Result<bool> { bare(w, true) }
pub fn large(w: &WebviewWindow) -> tauri::Result<()> { bare(w, false).map(|_| ()) }

/// A window of a Mac that has no title at all is a square. So this one keeps it, above the page and not to be seen.
#[cfg(target_os = "macos")]
fn bare(w: &WebviewWindow, yes: bool) -> tauri::Result<bool> {
    use objc2_app_kit::{NSWindow, NSWindowButton, NSWindowStyleMask, NSWindowTitleVisibility};
    let window = w.clone();
    w.run_on_main_thread(move || {
        let Ok(at) = window.ns_window() else { return };
        let it = unsafe { &*at.cast::<NSWindow>() };
        it.setTitlebarAppearsTransparent(yes); // before the page goes under it, or WebKit would keep clear of it
        it.setTitleVisibility(if yes { NSWindowTitleVisibility::Hidden } else { NSWindowTitleVisibility::Visible });
        let style = it.styleMask();
        it.setStyleMask(if yes { style | NSWindowStyleMask::FullSizeContentView } else { style & !NSWindowStyleMask::FullSizeContentView });
        for which in [NSWindowButton::CloseButton, NSWindowButton::MiniaturizeButton, NSWindowButton::ZoomButton] { if let Some(b) = it.standardWindowButton(which) { b.setHidden(yes); } }
    })?;
    Ok(false)
}

/// Windows 11 makes the corners of such a window round if it is asked to, and would draw a white line around it. Windows 10 knows neither, and has no round windows.
#[cfg(windows)]
fn bare(w: &WebviewWindow, yes: bool) -> tauri::Result<bool> {
    use windows_sys::Win32::Graphics::Dwm::{DwmSetWindowAttribute, DWMWA_BORDER_COLOR, DWMWA_COLOR_DEFAULT, DWMWA_COLOR_NONE, DWMWA_WINDOW_CORNER_PREFERENCE, DWMWCP_DEFAULT, DWMWCP_ROUND};
    w.set_decorations(!yes)?;
    let at = w.hwnd()?.0;
    for (what, value) in [(DWMWA_WINDOW_CORNER_PREFERENCE, if yes { DWMWCP_ROUND } else { DWMWCP_DEFAULT } as u32), (DWMWA_BORDER_COLOR, if yes { DWMWA_COLOR_NONE } else { DWMWA_COLOR_DEFAULT })] {
        unsafe { DwmSetWindowAttribute(at, what as u32, (&raw const value).cast(), size_of::<u32>() as u32); }
    }
    OPEN.store(false, Relaxed);
    Ok(false)
}

/// Linux makes no window round that has no title, so the page does it, and this window lets what is behind it show in the corners. That takes a desktop that puts the windows together
/// (Wayland always does, X11 may not) and a window with see-through colours; without one of them it stays a square.
#[cfg(target_os = "linux")]
fn bare(w: &WebviewWindow, yes: bool) -> tauri::Result<bool> {
    w.set_decorations(!yes)?;
    let (says, said) = std::sync::mpsc::channel();
    let window = w.clone();
    w.run_on_main_thread(move || { // GTK answers only there
        let open = yes && window.gtk_window().is_ok_and(|it| shows(&it)) && see_through(&window, true).is_ok();
        if !open { let _ = see_through(&window, false); }
        OPEN.store(open, Relaxed);
        let _ = says.send(open);
    })?;
    Ok(said.recv().unwrap_or(false))
}
#[cfg(target_os = "linux")]
fn shows(it: &gtk::ApplicationWindow) -> bool {
    use gtk::prelude::*;
    let screen = WidgetExt::screen(it);
    screen.is_some_and(|s| s.is_composited() && s.rgba_visual().is_some() && s.rgba_visual() == it.visual())
}
/// The window and the page in it. Without a colour both are as they were made, and nothing shows through.
#[cfg(target_os = "linux")]
fn see_through(w: &WebviewWindow, yes: bool) -> tauri::Result<()> { w.set_background_color(yes.then_some(tauri::window::Color(0, 0, 0, 0))) }

/// X11 wants to know of see-through colours before it makes the window, so the window waits for this to be shown (lib.rs). While it is large it paints all of itself, and is as opaque as any.
#[cfg(target_os = "linux")]
pub fn begins(w: &WebviewWindow) -> tauri::Result<()> {
    use gtk::prelude::*;
    let it = w.gtk_window()?;
    if let Some(screen) = WidgetExt::screen(&it) {
        if let Some(visual) = screen.rgba_visual() { it.set_visual(Some(&visual)); }
        // on X11 that which puts the windows together can end while the window is small, and its corners would turn black
        let window = w.clone();
        screen.connect_composited_changed(move |_| if OPEN.load(Relaxed) { let _ = see_through(&window, window.gtk_window().is_ok_and(|it| shows(&it))); });
    }
    w.show()
}
