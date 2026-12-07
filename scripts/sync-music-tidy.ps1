# Копирует music-tidy из соседнего чекаута в backend\vendor\music-tidy.
# Vendored-копия нужна джобе бэкенда в CI: music-tidy нет на PyPI, а проверять
# бэкенд надо из одного репозитория, без доступа ко второму и без секретов.
# -Check сверяет копию с исходниками и завершается кодом 1 при расхождении.
param(
    [string]$Source = (Join-Path $PSScriptRoot "..\..\music-files-app"),
    [switch]$Check
)
$ErrorActionPreference = "Stop"
$root = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$target = Join-Path $root "backend\vendor\music-tidy"
$items = @("musictidy", "pyproject.toml", "README.md")

function Get-NormalizedHash([string]$path) {
    # Сравниваем текст, а не байты: git на разных машинах меняет CRLF на LF.
    $text = [System.Text.Encoding]::UTF8.GetString([System.IO.File]::ReadAllBytes($path))
    $data = [System.Text.Encoding]::UTF8.GetBytes($text.Replace("`r`n", "`n"))
    $sha = [System.Security.Cryptography.SHA256]::Create()
    try {
        ($sha.ComputeHash($data) | ForEach-Object { $_.ToString("X2") }) -join ""
    } finally {
        $sha.Dispose()
    }
}

function Get-PackageFiles([string]$base) {
    $base = (Resolve-Path $base).Path
    $files = foreach ($item in $items) {
        $path = Join-Path $base $item
        if (-not (Test-Path $path)) { throw "нет $path : это не чекаут music-tidy" }
        if (Test-Path $path -PathType Container) {
            Get-ChildItem $path -Recurse -File |
                Where-Object { $_.FullName -notmatch "__pycache__" -and $_.Extension -ne ".pyc" }
        } else {
            Get-Item $path
        }
    }
    $files | ForEach-Object {
        [pscustomobject]@{
            Relative = $_.FullName.Substring($base.Length + 1)
            Hash = Get-NormalizedHash $_.FullName
        }
    }
}

if ($Check) {
    if (-not (Test-Path $target)) {
        Write-Host "Vendored music-tidy отсутствует: $target" -ForegroundColor Red
        exit 1
    }
    $sourceFiles = @(Get-PackageFiles $Source)
    $targetFiles = @(Get-PackageFiles $target)
    $drift = @()
    foreach ($file in $sourceFiles) {
        $copy = $targetFiles | Where-Object Relative -eq $file.Relative
        if (-not $copy) {
            $drift += "нет в vendor: $($file.Relative)"
        } elseif ($copy.Hash -ne $file.Hash) {
            $drift += "отличается: $($file.Relative)"
        }
    }
    foreach ($file in $targetFiles) {
        if (-not ($sourceFiles | Where-Object Relative -eq $file.Relative)) {
            $drift += "лишний файл: $($file.Relative)"
        }
    }
    if ($drift) {
        Write-Host "Vendored music-tidy разошёлся с $Source :" -ForegroundColor Red
        $drift | ForEach-Object { Write-Host "  $_" -ForegroundColor Red }
        Write-Host "Обновите копию: powershell -ExecutionPolicy Bypass -File scripts\sync-music-tidy.ps1"
        exit 1
    }
    Write-Host "Vendored music-tidy совпадает с $Source"
    exit 0
}

$source = (Resolve-Path $Source).Path
if (Test-Path $target) { Remove-Item -Recurse -Force $target }
New-Item -ItemType Directory -Force $target | Out-Null
foreach ($item in $items) {
    Copy-Item (Join-Path $source $item) $target -Recurse
}
Get-ChildItem $target -Recurse -Directory -Filter "__pycache__" | Remove-Item -Recurse -Force
Get-ChildItem $target -Recurse -File -Filter "*.pyc" | Remove-Item -Force

$commit = (& git -C $source rev-parse --short HEAD).Trim()
$version = (Select-String -Path (Join-Path $source "pyproject.toml") -Pattern '^version = "([^"]+)"').Matches.Groups[1].Value
$note = @(
    "Источник: $source",
    "Коммит: $commit",
    "Версия: $version",
    "Скопировано: $(Get-Date -Format 'yyyy-MM-dd')",
    "",
    "Копия нужна CI: music-tidy не опубликован на PyPI, а джоба бэкенда",
    "собирается из одного репозитория.",
    "Обновить: powershell -ExecutionPolicy Bypass -File scripts\sync-music-tidy.ps1",
    "Проверить расхождения: powershell -ExecutionPolicy Bypass -File scripts\sync-music-tidy.ps1 -Check"
)
Set-Content (Join-Path $target "SOURCE.txt") ($note -join "`n") -Encoding UTF8
Write-Host "music-tidy $version ($commit) скопирован в $target"
