mod server;

use tauri::{Manager, RunEvent};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        // a second start shows the window that is open, so there is one server for one collection
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            if let Some(w) = app.get_webview_window("main") { let _ = w.unminimize(); let _ = w.show(); let _ = w.set_focus(); }
        }))
        .plugin(tauri_plugin_opener::init())
        .manage(server::Running::default())
        .invoke_handler(tauri::generate_handler![server::server_here, server::install_server, server::start_server, server::open_music])
        .build(tauri::generate_context!())
        .expect("the window could not be made")
        .run(|app, event| if let RunEvent::Exit = event { server::stop(app); });
}
