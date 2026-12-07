# Полная проверка перед коммитом: бэкенд, интерфейс, оболочка и схема API.
# Запуск из корня проекта: powershell -ExecutionPolicy Bypass -File scripts\check.ps1
param([switch]$SkipRust)
$ErrorActionPreference = "Stop"
$root = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$failed = @()

function Step([string]$name, [scriptblock]$action) {
    Write-Host ""
    Write-Host "=== $name ===" -ForegroundColor Cyan
    & $action
    if ($LASTEXITCODE -ne 0) {
        $script:failed += $name
        Write-Host "ПРОВАЛ: $name" -ForegroundColor Red
    }
}

# Vendored-копия music-tidy должна совпадать с соседним чекаутом, иначе CI
# проверяет один код, а локальные тесты другой.
$musicTidySource = Join-Path $root "..\music-files-app"
if (Test-Path (Join-Path $musicTidySource "musictidy")) {
    Step "vendor music-tidy" { & (Join-Path $root "scripts\sync-music-tidy.ps1") -Check }
}

Push-Location (Join-Path $root "backend")
Step "pytest" { & .\.venv\Scripts\python.exe -m pytest -q }
Pop-Location

Push-Location (Join-Path $root "app")
Step "oxlint" { pnpm lint }
Step "tsc" { pnpm typecheck }
Step "vitest" { pnpm test }
Step "schema drift" { pnpm gen:api:check }
Pop-Location

if (-not $SkipRust) {
    Push-Location (Join-Path $root "app\src-tauri")
    Step "cargo fmt" { cargo fmt --all --check }
    Step "cargo clippy" { cargo clippy --all-targets -- -D warnings }
    Step "cargo test" { cargo test }
    Pop-Location
}

Write-Host ""
if ($failed.Count) {
    Write-Host ("Не прошло: " + ($failed -join ", ")) -ForegroundColor Red
    exit 1
}
Write-Host "Все проверки прошли" -ForegroundColor Green
