mod desktop;
mod server;

use tauri::RunEvent;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        // a second start shows the window that is open, so there is one server for one collection
        .plugin(tauri_plugin_single_instance::init(|app, _, _| desktop::show_all(app)))
        .plugin(tauri_plugin_opener::init())
        .manage(server::Running::default())
        .manage(desktop::Desk::default())
        .invoke_handler(tauri::generate_handler![
            server::server_here, server::install_server, server::start_server, server::open_music,
            desktop::attach, desktop::now_playing, desktop::keep_playing, desktop::mini_player, desktop::drag_window, desktop::take_keys, desktop::waited_late,
        ])
        .setup(|app| { desktop::tray(app.handle()); Ok(()) })
        .on_window_event(desktop::window_event)
        .build(tauri::generate_context!())
        .expect("the window could not be made")
        .run(|app, event| match event {
            RunEvent::Exit => { desktop::remember(app); server::stop(app); }
            // the icon in the Dock of a Mac, pressed while the window is away
            #[cfg(target_os = "macos")]
            RunEvent::Reopen { .. } => desktop::show(app),
            _ => {}
        });
}
