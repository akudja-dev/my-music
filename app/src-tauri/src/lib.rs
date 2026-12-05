//! Оболочка My Music: окно, запуск и надзор за Python-бэкендом, системные команды.

mod backend;
mod commands;
mod system;

use tauri::Manager;
use tauri::webview::PageLoadEvent;
use tauri_plugin_log::{RotationStrategy, Target, TargetKind};
use tauri_plugin_window_state::StateFlags;

use backend::{LaunchConfig, Supervisor};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    // В релизе консоли нет: без хука паника не видна ни в окне, ни в app.log.
    std::panic::set_hook(Box::new(|info| {
        log::error!("паника оболочки: {info}");
    }));
    let app = tauri::Builder::default()
        // Второй запуск только поднимает уже открытое окно.
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.show();
                let _ = window.set_focus();
            }
        }))
        .plugin(log_plugin())
        .plugin(
            tauri_plugin_window_state::Builder::default()
                .with_state_flags(
                    StateFlags::all() & !StateFlags::VISIBLE & !StateFlags::DECORATIONS,
                )
                .build(),
        )
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .setup(|app| {
            let config = LaunchConfig::detect(app.handle())?;
            log::info!("запуск бэкенда: {}", config.describe());
            let supervisor = Supervisor::new(app.handle().clone(), config);
            supervisor.start();
            app.manage(supervisor);
            Ok(())
        })
        // Окно создаётся скрытым и показывается, когда интерфейс загрузился.
        .on_page_load(|webview, payload| {
            if payload.event() == PageLoadEvent::Finished {
                let _ = webview.window().show();
            }
        })
        .invoke_handler(tauri::generate_handler![
            commands::backend_endpoint,
            commands::backend_status,
            commands::restart_backend,
            commands::system_accent,
            commands::platform_info,
            commands::open_logs,
            commands::open_folder,
            commands::reveal_path,
            commands::open_url,
        ])
        .build(tauri::generate_context!())
        .expect("не удалось собрать приложение Tauri");

    app.run(|handle, event| {
        if let tauri::RunEvent::Exit = event
            && let Some(supervisor) = handle.try_state::<Supervisor>()
        {
            supervisor.shutdown();
        }
    });
}

/// Лог оболочки и интерфейса в %LOCALAPPDATA%\MyMusic\logs\app.log, в отладке ещё и в консоль.
fn log_plugin() -> tauri::plugin::TauriPlugin<tauri::Wry> {
    let mut builder = tauri_plugin_log::Builder::new()
        .clear_targets()
        .target(Target::new(TargetKind::Folder {
            path: backend::logs_dir(),
            file_name: Some("app".into()),
        }))
        .max_file_size(2 * 1024 * 1024)
        .rotation_strategy(RotationStrategy::KeepSome(3))
        .level(log::LevelFilter::Info);
    if cfg!(debug_assertions) {
        builder = builder
            .target(Target::new(TargetKind::Stdout))
            .level(log::LevelFilter::Debug);
    }
    builder.build()
}
