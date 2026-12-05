//! Запуск Python-бэкенда и надзор за ним.
//!
//! Бэкенд получает токен через MYMUSIC_TOKEN, сам выбирает порт и печатает
//! строку `MYMUSIC_READY {"port": N, "pid": P}`. Процесс сидит в Job Object
//! с KILL_ON_JOB_CLOSE: окно закрылось или упало, бэкенд завершился вместе
//! с ним. Код выхода 75 означает просьбу о перезапуске (после обновления
//! yt-dlp). Падения перезапускаются до трёх раз за минуту, дальше failed.

use std::io::{BufRead, BufReader, Read};
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::{Arc, Mutex, MutexGuard};
use std::thread;
use std::time::{Duration, Instant};

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, Manager};

pub const EXIT_RESTART: i32 = 75;
pub const MAX_CRASHES: usize = 3;
pub const CRASH_WINDOW: Duration = Duration::from_secs(60);
pub const STATUS_EVENT: &str = "backend://status";
const STARTUP_TIMEOUT: Duration = Duration::from_secs(60);
const SHUTDOWN_TIMEOUT: Duration = Duration::from_secs(3);
const POLL_INTERVAL: Duration = Duration::from_millis(250);
const RESTART_DELAY: Duration = Duration::from_millis(800);
const READY_PREFIX: &str = "MYMUSIC_READY ";
// Проверка здоровья готового бэкенда: процесс жив, но событийный цикл может зависнуть.
const HEALTH_INTERVAL: Duration = Duration::from_secs(15);
const HEALTH_TIMEOUT: Duration = Duration::from_secs(3);
const HEALTH_FAILURES: usize = 4;

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(tag = "state", rename_all = "snake_case")]
pub enum BackendStatus {
    Starting,
    Ready { port: u16, pid: u32 },
    Restarting { attempt: usize, message: String },
    Failed { message: String },
}

#[derive(Clone, Debug, Serialize)]
pub struct Endpoint {
    pub url: String,
    pub token: String,
}

#[derive(Debug, Deserialize, PartialEq)]
pub struct ReadyLine {
    pub port: u16,
    #[serde(default)]
    pub pid: u32,
}

/// Строка готовности бэкенда; прочие строки дают None.
pub fn parse_ready_line(line: &str) -> Option<ReadyLine> {
    let payload = line.trim().strip_prefix(READY_PREFIX)?;
    serde_json::from_str(payload).ok()
}

/// 32 случайных байта в hex: токен API на время жизни окна.
pub fn new_token() -> String {
    let mut bytes = [0u8; 32];
    getrandom::fill(&mut bytes).expect("системный генератор случайных чисел недоступен");
    bytes.iter().map(|byte| format!("{byte:02x}")).collect()
}

/// Перезапускать ли после падения: не больше MAX_CRASHES за CRASH_WINDOW.
#[derive(Debug, Default)]
pub struct CrashPolicy {
    crashes: Vec<Instant>,
}

impl CrashPolicy {
    /// Запоминает падение; true, если ещё можно перезапустить.
    pub fn record(&mut self, now: Instant) -> bool {
        self.crashes
            .retain(|at| now.duration_since(*at) < CRASH_WINDOW);
        self.crashes.push(now);
        self.crashes.len() <= MAX_CRASHES
    }

    pub fn attempts(&self) -> usize {
        self.crashes.len()
    }

    pub fn reset(&mut self) {
        self.crashes.clear();
    }
}

/// Папка данных: та же, что у бэкенда по умолчанию.
pub fn data_dir() -> PathBuf {
    std::env::var_os("LOCALAPPDATA")
        .map(PathBuf::from)
        .unwrap_or_else(std::env::temp_dir)
        .join("MyMusic")
}

pub fn logs_dir() -> PathBuf {
    data_dir().join("logs")
}

#[derive(Clone, Debug)]
pub struct LaunchConfig {
    pub python: PathBuf,
    pub args: Vec<String>,
    pub cwd: Option<PathBuf>,
}

impl LaunchConfig {
    /// Python: MYMUSIC_PYTHON, в отладке backend\.venv, в релизе встроенный рантайм.
    pub fn detect(app: &AppHandle) -> Result<Self, String> {
        let dev_backend = Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("..")
            .join("..")
            .join("backend");
        let (python, cwd) = if let Some(custom) = std::env::var_os("MYMUSIC_PYTHON") {
            (
                PathBuf::from(custom),
                dev_backend.is_dir().then_some(dev_backend),
            )
        } else if cfg!(debug_assertions) {
            (
                dev_backend.join(".venv").join("Scripts").join("python.exe"),
                Some(dev_backend),
            )
        } else {
            let resources = app
                .path()
                .resource_dir()
                .map_err(|err| format!("нет папки ресурсов: {err}"))?;
            (
                resources.join("runtime").join("python").join("python.exe"),
                None,
            )
        };
        let args = ["-m", "mymusic", "--port", "0"].map(String::from).to_vec();
        Ok(Self { python, args, cwd })
    }

    pub fn describe(&self) -> String {
        format!("{} {}", self.python.display(), self.args.join(" "))
    }
}

struct State {
    child: Option<Child>,
    status: BackendStatus,
    port: Option<u16>,
    generation: u64,
    started_at: Instant,
    crashes: CrashPolicy,
    restart_requested: bool,
    shutting_down: bool,
    health_failures: usize,
    last_health: Instant,
}

struct Shared {
    app: AppHandle,
    config: LaunchConfig,
    token: String,
    state: Mutex<State>,
    #[cfg(windows)]
    job: Option<win32job::Job>,
}

/// Надзор за процессом бэкенда. Клонируется дёшево: общее состояние за Arc.
#[derive(Clone)]
pub struct Supervisor {
    shared: Arc<Shared>,
}

impl Supervisor {
    pub fn new(app: AppHandle, config: LaunchConfig) -> Self {
        let state = State {
            child: None,
            status: BackendStatus::Starting,
            port: None,
            generation: 0,
            started_at: Instant::now(),
            crashes: CrashPolicy::default(),
            restart_requested: false,
            shutting_down: false,
            health_failures: 0,
            last_health: Instant::now(),
        };
        Self {
            shared: Arc::new(Shared {
                app,
                config,
                token: new_token(),
                state: Mutex::new(state),
                #[cfg(windows)]
                job: create_job(),
            }),
        }
    }

    fn lock(&self) -> MutexGuard<'_, State> {
        self.shared
            .state
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
    }

    pub fn status(&self) -> BackendStatus {
        self.lock().status.clone()
    }

    pub fn endpoint(&self) -> Option<Endpoint> {
        let state = self.lock();
        match (&state.status, state.port) {
            (BackendStatus::Ready { .. }, Some(port)) => Some(Endpoint {
                url: format!("http://127.0.0.1:{port}"),
                token: self.shared.token.clone(),
            }),
            _ => None,
        }
    }

    pub fn start(&self) {
        self.spawn();
    }

    /// Перезапуск по просьбе пользователя: счётчик падений сбрасывается.
    pub fn restart(&self) {
        let mut state = self.lock();
        state.crashes.reset();
        if let Some(child) = state.child.as_mut() {
            let _ = child.kill();
            state.restart_requested = true;
            return;
        }
        drop(state);
        self.spawn();
    }

    /// Выход приложения: процесс останавливается, новые не запускаются.
    pub fn shutdown(&self) {
        let child = {
            let mut state = self.lock();
            state.shutting_down = true;
            state.child.take()
        };
        let Some(mut child) = child else { return };
        let _ = child.kill();
        // Без бесконечного wait: если kill не сработал, окно иначе не закроется.
        let deadline = Instant::now() + SHUTDOWN_TIMEOUT;
        loop {
            match child.try_wait() {
                Ok(Some(_)) => return,
                Ok(None) => {
                    if Instant::now() >= deadline {
                        log::warn!(
                            "бэкенд не завершился за {} с, его добьёт Job Object",
                            SHUTDOWN_TIMEOUT.as_secs()
                        );
                        return;
                    }
                    thread::sleep(Duration::from_millis(50));
                }
                Err(err) => {
                    log::warn!("не удалось дождаться бэкенда: {err}");
                    return;
                }
            }
        }
    }

    fn spawn(&self) {
        let mut state = self.lock();
        if state.shutting_down {
            return;
        }
        if let Some(mut old) = state.child.take() {
            let _ = old.kill();
            let _ = old.wait();
        }
        state.generation += 1;
        let generation = state.generation;
        state.port = None;
        state.started_at = Instant::now();
        state.health_failures = 0;
        state.last_health = Instant::now();
        self.set_status(&mut state, BackendStatus::Starting);
        match self.command().spawn() {
            Ok(mut child) => {
                #[cfg(windows)]
                self.attach_to_job(&child);
                log::info!("бэкенд запущен, pid {}", child.id());
                let stdout = child.stdout.take();
                let stderr = child.stderr.take();
                state.child = Some(child);
                drop(state);
                if let Some(stdout) = stdout {
                    self.read_stdout(generation, stdout);
                }
                if let Some(stderr) = stderr {
                    read_stderr(stderr);
                }
                self.watch(generation);
            }
            Err(err) => {
                let message = format!(
                    "не удалось запустить {}: {err}",
                    self.shared.config.python.display()
                );
                log::error!("{message}");
                self.set_status(&mut state, BackendStatus::Failed { message });
            }
        }
    }

    fn command(&self) -> Command {
        let config = &self.shared.config;
        let mut command = Command::new(&config.python);
        command
            .args(&config.args)
            .env("MYMUSIC_TOKEN", &self.shared.token)
            .env("MYMUSIC_PARENT_PID", std::process::id().to_string())
            .env("PYTHONIOENCODING", "utf-8")
            .env("PYTHONUTF8", "1")
            .env("PYTHONUNBUFFERED", "1")
            .stdin(Stdio::null())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped());
        if let Some(cwd) = &config.cwd {
            command.current_dir(cwd);
        }
        #[cfg(windows)]
        {
            use std::os::windows::process::CommandExt;
            const CREATE_NO_WINDOW: u32 = 0x0800_0000;
            command.creation_flags(CREATE_NO_WINDOW);
        }
        command
    }

    fn read_stdout(&self, generation: u64, stdout: impl Read + Send + 'static) {
        let supervisor = self.clone();
        thread::spawn(move || {
            // Побайтово: одна строка не в UTF-8 не должна убивать читателя навсегда,
            // иначе следующая строка MYMUSIC_READY уже не будет прочитана.
            let mut reader = BufReader::new(stdout);
            let mut buffer = Vec::new();
            loop {
                buffer.clear();
                match reader.read_until(b'\n', &mut buffer) {
                    Ok(0) | Err(_) => break,
                    Ok(_) => {}
                }
                let line = String::from_utf8_lossy(&buffer);
                match parse_ready_line(&line) {
                    Some(ready) => supervisor.on_ready(generation, ready),
                    None if !line.trim().is_empty() => {
                        log::info!(target: "backend", "{}", line.trim_end())
                    }
                    None => {}
                }
            }
        });
    }

    fn on_ready(&self, generation: u64, ready: ReadyLine) {
        let mut state = self.lock();
        if state.generation != generation || state.shutting_down {
            return;
        }
        state.port = Some(ready.port);
        log::info!("бэкенд готов: порт {}", ready.port);
        self.set_status(
            &mut state,
            BackendStatus::Ready {
                port: ready.port,
                pid: ready.pid,
            },
        );
    }

    /// Следит за процессом: выход, зависший запуск и зависший готовый бэкенд.
    fn watch(&self, generation: u64) {
        let supervisor = self.clone();
        thread::spawn(move || {
            loop {
                thread::sleep(POLL_INTERVAL);
                let probe = {
                    let mut state = supervisor.lock();
                    if state.generation != generation || state.shutting_down {
                        return;
                    }
                    let timed_out = matches!(state.status, BackendStatus::Starting)
                        && state.started_at.elapsed() > STARTUP_TIMEOUT;
                    let Some(child) = state.child.as_mut() else {
                        return;
                    };
                    if timed_out {
                        log::error!(
                            "бэкенд не ответил за {} с, останавливаю",
                            STARTUP_TIMEOUT.as_secs()
                        );
                        let _ = child.kill();
                    }
                    match child.try_wait() {
                        Ok(Some(status)) => {
                            state.child = None;
                            drop(state);
                            supervisor.on_exit(generation, status.code());
                            return;
                        }
                        Ok(None) => {}
                        Err(err) => log::warn!("не удалось проверить процесс бэкенда: {err}"),
                    }
                    let port = match state.status {
                        BackendStatus::Ready { port, .. } => Some(port),
                        _ => None,
                    };
                    // Сеть подождём без лока: иначе опрос процесса встанет на таймауте.
                    if state.last_health.elapsed() >= HEALTH_INTERVAL {
                        state.last_health = Instant::now();
                        port
                    } else {
                        None
                    }
                };
                if let Some(port) = probe {
                    supervisor.check_health(generation, port);
                }
            }
        });
    }

    /// Процесс жив, но может не отвечать: проверяем /api/health и перезапускаем зависший.
    fn check_health(&self, generation: u64, port: u16) {
        let ok = health_ok(port, &self.shared.token);
        let mut state = self.lock();
        if state.generation != generation || state.shutting_down {
            return;
        }
        if ok {
            state.health_failures = 0;
            return;
        }
        state.health_failures += 1;
        log::warn!(
            "бэкенд не ответил на проверку здоровья ({}/{})",
            state.health_failures,
            HEALTH_FAILURES
        );
        if state.health_failures < HEALTH_FAILURES {
            return;
        }
        state.health_failures = 0;
        log::error!(
            "бэкенд не отвечает {} с, перезапускаю",
            HEALTH_INTERVAL.as_secs() * HEALTH_FAILURES as u64
        );
        if let Some(child) = state.child.as_mut() {
            let _ = child.kill();
        }
        // Выход процесса заметит watch и применит обычную политику падений.
    }

    fn on_exit(&self, generation: u64, code: Option<i32>) {
        let mut state = self.lock();
        if state.generation != generation || state.shutting_down {
            return;
        }
        state.port = None;
        if state.restart_requested || code == Some(EXIT_RESTART) {
            state.restart_requested = false;
            log::info!("бэкенд перезапускается по запросу (код {code:?})");
            drop(state);
            self.spawn();
            return;
        }
        let message = match code {
            Some(code) => format!("бэкенд завершился с кодом {code}"),
            None => "бэкенд аварийно завершился".to_string(),
        };
        log::error!("{message}");
        if state.crashes.record(Instant::now()) {
            let attempt = state.crashes.attempts();
            self.set_status(&mut state, BackendStatus::Restarting { attempt, message });
            drop(state);
            thread::sleep(RESTART_DELAY);
            if self.lock().generation == generation {
                self.spawn();
            }
        } else {
            self.set_status(
                &mut state,
                BackendStatus::Failed {
                    message: format!("{message}; подробности в логах"),
                },
            );
        }
    }

    fn set_status(&self, state: &mut State, status: BackendStatus) {
        state.status = status.clone();
        if let Err(err) = self.shared.app.emit(STATUS_EVENT, status) {
            log::warn!("не удалось отправить статус бэкенда: {err}");
        }
    }

    #[cfg(windows)]
    fn attach_to_job(&self, child: &Child) {
        use std::os::windows::io::AsRawHandle;
        if let Some(job) = &self.shared.job
            && let Err(err) = job.assign_process(child.as_raw_handle() as isize)
        {
            log::warn!("бэкенд не привязан к Job Object: {err:?}");
        }
    }
}

/// Ответ /api/health со статусом 200: тело не нужно, важен только статус.
pub fn health_response_ok(head: &str) -> bool {
    head.starts_with("HTTP/1.1 200") || head.starts_with("HTTP/1.0 200")
}

/// Минимальный HTTP-запрос без клиентской библиотеки: оболочке незачем тянуть reqwest.
fn health_ok(port: u16, token: &str) -> bool {
    use std::io::{Read, Write};
    use std::net::TcpStream;

    let Ok(mut stream) = TcpStream::connect(("127.0.0.1", port)) else {
        return false;
    };
    let _ = stream.set_read_timeout(Some(HEALTH_TIMEOUT));
    let _ = stream.set_write_timeout(Some(HEALTH_TIMEOUT));
    let request = format!(
        "GET /api/health HTTP/1.1\r\nHost: 127.0.0.1\r\nAuthorization: Bearer {token}\r\nConnection: close\r\n\r\n"
    );
    if stream.write_all(request.as_bytes()).is_err() {
        return false;
    }
    let mut buffer = [0u8; 128];
    match stream.read(&mut buffer) {
        Ok(0) | Err(_) => false,
        Ok(read) => health_response_ok(&String::from_utf8_lossy(&buffer[..read])),
    }
}

fn read_stderr(stderr: impl Read + Send + 'static) {
    thread::spawn(move || {
        let mut reader = BufReader::new(stderr);
        let mut buffer = Vec::new();
        loop {
            buffer.clear();
            match reader.read_until(b'\n', &mut buffer) {
                Ok(0) | Err(_) => break,
                Ok(_) => {}
            }
            let line = String::from_utf8_lossy(&buffer);
            let text = line.trim_end();
            if text.is_empty() {
                continue;
            }
            // Обычный вывод бэкенда уже лежит в backend.log: предупреждением он не является.
            if text.contains("Traceback") || text.contains("ERROR") || text.contains("CRITICAL") {
                log::warn!(target: "backend", "{text}");
            } else {
                log::info!(target: "backend", "{text}");
            }
        }
    });
}

/// Job Object с KILL_ON_JOB_CLOSE: живёт, пока жив процесс окна.
#[cfg(windows)]
fn create_job() -> Option<win32job::Job> {
    let job = match win32job::Job::create() {
        Ok(job) => job,
        Err(err) => {
            log::warn!("Job Object не создан: {err:?}");
            return None;
        }
    };
    let mut info = match job.query_extended_limit_info() {
        Ok(info) => info,
        Err(err) => {
            log::warn!("Job Object не прочитан, дети бэкенда могут пережить окно: {err:?}");
            return None;
        }
    };
    info.limit_kill_on_job_close();
    if let Err(err) = job.set_extended_limit_info(&info) {
        log::warn!("Job Object не настроен, дети бэкенда могут пережить окно: {err:?}");
        return None;
    }
    Some(job)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ready_line_parsed() {
        assert_eq!(
            parse_ready_line(r#"MYMUSIC_READY {"port": 51234, "pid": 77}"#),
            Some(ReadyLine {
                port: 51234,
                pid: 77
            })
        );
        assert_eq!(
            parse_ready_line("  MYMUSIC_READY {\"port\": 1}\r"),
            Some(ReadyLine { port: 1, pid: 0 })
        );
    }

    #[test]
    fn other_lines_ignored() {
        assert_eq!(parse_ready_line("INFO started"), None);
        assert_eq!(parse_ready_line("MYMUSIC_READY not-json"), None);
        assert_eq!(parse_ready_line(r#"MYMUSIC_READY {"port": 70000}"#), None);
    }

    #[test]
    fn token_is_random_hex() {
        let first = new_token();
        let second = new_token();
        assert_eq!(first.len(), 64);
        assert!(first.chars().all(|c| c.is_ascii_hexdigit()));
        assert_ne!(first, second);
    }

    #[test]
    fn crash_policy_allows_three_per_minute() {
        let mut policy = CrashPolicy::default();
        let start = Instant::now();
        assert!(policy.record(start));
        assert!(policy.record(start + Duration::from_secs(10)));
        assert!(policy.record(start + Duration::from_secs(20)));
        assert!(!policy.record(start + Duration::from_secs(30)));
    }

    #[test]
    fn old_crashes_expire() {
        let mut policy = CrashPolicy::default();
        let start = Instant::now();
        for second in [0, 1, 2] {
            assert!(policy.record(start + Duration::from_secs(second)));
        }
        assert!(policy.record(start + Duration::from_secs(65)));
        assert_eq!(policy.attempts(), 1);
    }

    #[test]
    fn status_serializes_with_state_tag() {
        let ready = serde_json::to_value(BackendStatus::Ready { port: 5, pid: 9 }).unwrap();
        assert_eq!(
            ready,
            serde_json::json!({"state": "ready", "port": 5, "pid": 9})
        );
        let starting = serde_json::to_value(BackendStatus::Starting).unwrap();
        assert_eq!(starting, serde_json::json!({"state": "starting"}));
        let restarting = serde_json::to_value(BackendStatus::Restarting {
            attempt: 2,
            message: "x".into(),
        })
        .unwrap();
        assert_eq!(
            restarting,
            serde_json::json!({"state": "restarting", "attempt": 2, "message": "x"})
        );
    }

    #[test]
    fn data_dir_is_my_music() {
        assert!(data_dir().ends_with("MyMusic"));
        assert!(logs_dir().ends_with("logs"));
    }

    #[test]
    fn health_needs_status_200() {
        assert!(health_response_ok(
            "HTTP/1.1 200 OK\r\ncontent-type: application/json"
        ));
        assert!(health_response_ok("HTTP/1.0 200 OK"));
        assert!(!health_response_ok("HTTP/1.1 401 Unauthorized"));
        assert!(!health_response_ok("HTTP/1.1 500 Internal Server Error"));
        assert!(!health_response_ok(""));
    }
}
