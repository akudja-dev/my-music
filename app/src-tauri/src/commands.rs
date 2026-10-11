//! Команды для интерфейса.

use std::path::Path;

use serde::Serialize;
use tauri::{AppHandle, State};
use tauri_plugin_opener::OpenerExt;

use crate::backend::{self, BackendStatus, Endpoint, Supervisor};
use crate::system;

#[tauri::command]
pub fn backend_endpoint(supervisor: State<'_, Supervisor>) -> Option<Endpoint> {
    supervisor.endpoint()
}

#[tauri::command]
pub fn backend_status(supervisor: State<'_, Supervisor>) -> BackendStatus {
    supervisor.status()
}

#[tauri::command]
pub fn restart_backend(supervisor: State<'_, Supervisor>) {
    supervisor.restart();
}

#[tauri::command]
pub fn system_accent() -> Option<String> {
    system::system_accent()
}

#[derive(Debug, Serialize)]
pub struct PlatformInfo {
    pub mica: bool,
    pub build: u32,
}

#[tauri::command]
pub fn platform_info() -> PlatformInfo {
    let build = system::windows_build();
    PlatformInfo { mica: system::supports_mica(build, system::transparency_enabled()), build }
}

#[tauri::command]
pub fn open_logs(app: AppHandle) -> Result<(), String> {
    let dir = backend::logs_dir();
    std::fs::create_dir_all(&dir).map_err(|err| err.to_string())?;
    app.opener().open_path(dir.to_string_lossy(), None::<&str>).map_err(|err| err.to_string())
}

/// Открывает папку в проводнике. Только папки: файл открылся бы своей программой.
#[tauri::command]
pub fn open_folder(app: AppHandle, path: String) -> Result<(), String> {
    if !Path::new(&path).is_dir() {
        return Err(format!("папка не найдена: {path}"));
    }
    app.opener().open_path(path, None::<&str>).map_err(|err| err.to_string())
}

/// Показывает файл или папку в проводнике, ничего не запуская.
#[tauri::command]
pub fn reveal_path(app: AppHandle, path: String) -> Result<(), String> {
    if !Path::new(&path).exists() {
        return Err(format!("не найдено: {path}"));
    }
    app.opener().reveal_item_in_dir(&path).map_err(|err| err.to_string())
}

/// Ссылка в браузере: только http и https.
#[tauri::command]
pub fn open_url(app: AppHandle, url: String) -> Result<(), String> {
    if !is_web_url(&url) {
        return Err("поддерживаются только ссылки http и https".into());
    }
    app.opener().open_url(url, None::<&str>).map_err(|err| err.to_string())
}

pub fn is_web_url(url: &str) -> bool {
    let lower = url.to_ascii_lowercase();
    let rest = lower.strip_prefix("https://").or_else(|| lower.strip_prefix("http://"));
    matches!(rest, Some(rest) if !rest.is_empty() && !rest.chars().any(char::is_whitespace))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_web_links_are_opened() {
        assert!(is_web_url("https://musicbrainz.org/release/1"));
        assert!(is_web_url("HTTP://Example.com"));
        assert!(!is_web_url("file:///C:/Windows/notepad.exe"));
        assert!(!is_web_url("javascript:alert(1)"));
        assert!(!is_web_url("https://"));
        assert!(!is_web_url("https://a b"));
    }
}
