mod desktop;
mod frame;
mod server;
mod update;

use tauri::RunEvent;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    #[allow(unused_mut)] let mut context = tauri::generate_context!();
    // It is shown a moment later, when it is known what it has to be able to (frame.rs).
    #[cfg(target_os = "linux")] for w in &mut context.config_mut().app.windows { w.visible = false; }
    tauri::Builder::default()
        // a second start shows the window that is open, so there is one server for one collection
        .plugin(tauri_plugin_single_instance::init(|app, _, _| desktop::show_all(app)))
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(update::plugin()) // a new version goes in here, before there is a window
        .plugin(server::plugin()) // and only then a server
        .plugin(tauri_plugin_opener::init())
        .manage(server::Running::default())
        .manage(desktop::Desk::default())
        .manage(update::News::default())
        .invoke_handler(tauri::generate_handler![
            server::server_here, server::install_server, server::start_server, server::open_music,
            desktop::attach, desktop::now_playing, desktop::keep_playing, desktop::mini_player, desktop::drag_window, desktop::take_keys, desktop::waited_late,
            update::update_standing, update::update_told, update::look_for_update, update::fetch_update, update::restart_into_update,
        ])
        .setup(|app| {
            #[cfg(target_os = "linux")] for w in tauri::Manager::webview_windows(app).values() { frame::begins(w)?; }
            desktop::tray(app.handle()); Ok(())
        })
        .on_window_event(desktop::window_event)
        .build(context)
        .expect("the window could not be made")
        .run(|app, event| match event {
            RunEvent::Exit => { desktop::remember(app); server::stop(app); update::leaving(app); }
            // the icon in the Dock of a Mac, pressed while the window is away
            #[cfg(target_os = "macos")]
            RunEvent::Reopen { .. } => desktop::show(app),
            _ => {}
        });
}
