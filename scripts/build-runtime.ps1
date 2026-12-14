# Встроенный Python для установщика: официальный embeddable-пакет python.org,
# бэкенд и music-tidy с зависимостями в Lib\site-packages. Результат лежит в
# app\src-tauri\resources\runtime\python, откуда Tauri берёт ресурсы.
param(
    [string]$PythonVersion = "3.13.14",
    # По умолчанию берём соседний чекаут, а если его нет, копию из backend\vendor.
    [string]$MusicTidy = ""
)
$ErrorActionPreference = "Stop"
# Консоль CI кодирует вывод в cp1252 и роняет print с кириллицей: держим Python в UTF-8.
$env:PYTHONIOENCODING = "utf-8"
$root = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
if (-not $MusicTidy) {
    $sibling = Join-Path $root "..\music-files-app"
    $MusicTidy = if (Test-Path (Join-Path $sibling "musictidy")) {
        $sibling
    } else {
        Join-Path $root "backend\vendor\music-tidy"
    }
}
$target = Join-Path $root "app\src-tauri\resources\runtime\python"
$cache = Join-Path $root "build\cache"
$hostPython = Join-Path $root "backend\.venv\Scripts\python.exe"
$constraints = Join-Path $PSScriptRoot "runtime-constraints.txt"

# Хэши официальных архивов python.org: кэш мог оборваться или быть подменён.
$PythonHashes = @{
    "3.13.14" = "90B4E5B9898B72D744650524BFF92377C367F44BD5FBD09E3148656C080AD907"
}

$hostVersion = (& $hostPython -c "import platform; print(platform.python_version())").Trim()
if (-not $hostVersion.StartsWith(($PythonVersion -split "\.")[0..1] -join ".")) {
    throw "хостовый Python $hostVersion не совпадает с рантаймом $PythonVersion по major.minor: колёса не подойдут"
}
if (-not (Test-Path $constraints)) {
    throw "нет файла ограничений ${constraints}: сборка без него неповторяема"
}

New-Item -ItemType Directory -Force $cache | Out-Null
$zip = Join-Path $cache "python-$PythonVersion-embed-amd64.zip"
$expected = $PythonHashes[$PythonVersion]
if (-not $expected) { throw "для Python $PythonVersion не задан SHA256: добавьте его в таблицу `$PythonHashes" }
$url = "https://www.python.org/ftp/python/$PythonVersion/python-$PythonVersion-embed-amd64.zip"
if (Test-Path $zip) {
    $actual = (Get-FileHash $zip -Algorithm SHA256).Hash
    if ($actual -ne $expected) {
        Write-Host "Кэш архива повреждён ($actual), качаю заново"
        Remove-Item $zip -Force
    }
}
if (-not (Test-Path $zip)) {
    Write-Host "Скачиваю $url"
    Invoke-WebRequest -Uri $url -OutFile $zip -UseBasicParsing
}
$actual = (Get-FileHash $zip -Algorithm SHA256).Hash
if ($actual -ne $expected) { throw "SHA256 архива Python не совпал: $actual вместо $expected" }
Write-Host ("SHA256 {0}: {1}" -f (Split-Path $zip -Leaf), $actual)

# Рантайм собирается с нуля: старые пакеты не переживают пересборку.
if (Test-Path $target) { Remove-Item -Recurse -Force $target }
New-Item -ItemType Directory -Force $target | Out-Null
Expand-Archive -Path $zip -DestinationPath $target

# python313._pth: site-packages в путях поиска. import site не включается: он добавил бы
# пользовательский site-packages (%APPDATA%\Python), а .pth-хуков у наших пакетов нет.
$pth = Get-ChildItem $target -Filter "python3*._pth" | Select-Object -First 1
$lines = Get-Content $pth.FullName | Where-Object { $_ -notmatch "import site" -and $_ -notmatch "^# Uncomment" }
@($lines) + @("Lib\site-packages") | Set-Content -Encoding ascii $pth.FullName

$sitePackages = Join-Path $target "Lib\site-packages"
New-Item -ItemType Directory -Force $sitePackages | Out-Null
$sources = @((Resolve-Path $MusicTidy).Path, (Join-Path $root "backend"))
$ownBuild = $sources | Where-Object { -not (Test-Path (Join-Path $_ "build")) }
# Версии зависимостей зафиксированы: две сборки в разные дни дают одинаковый рантайм.
& $hostPython -m pip install --disable-pip-version-check --no-warn-script-location --target $sitePackages -c $constraints @sources
$installed = $LASTEXITCODE
# setuptools собирает колёса прямо в папках исходников: свой build убираем, чужой не трогаем.
foreach ($source in $ownBuild) {
    $build = Join-Path $source "build"
    if (Test-Path $build) { Remove-Item -Recurse -Force $build }
}
if ($installed -ne 0) { throw "pip install не удался" }

# Обёртки командной строки рантайму не нужны.
foreach ($name in @("bin", "Scripts")) {
    $dir = Join-Path $sitePackages $name
    if (Test-Path $dir) { Remove-Item -Recurse -Force $dir }
}

# Без import site .pth-файлы не исполняются: пакет, которому они нужны, сломался бы молча.
$hooks = Get-ChildItem $sitePackages -Filter "*.pth" | ForEach-Object Name
if ($hooks) { throw "пакеты принесли .pth ($($hooks -join ', ')): рантайму нужен import site и проверка путей" }

# Проверка: встроенный Python видит свои пакеты, а не чужие, и запускает бэкенд.
$python = Join-Path $target "python.exe"
$env:PYTHONPATH = $null
& $python -c "import sys, yt_dlp, yt_dlp_ejs, musictidy, mymusic, PIL, mutagen, fastapi, uvicorn; print('packages:', yt_dlp.version.__version__, sys.prefix)"
if ($LASTEXITCODE -ne 0) { throw "в рантайме не хватает пакетов" }
# music-tidy берётся из чекаута или vendored-копии: сверяем, что в рантайме именно его версия.
$tidyInstalled = (& $python -c "from importlib.metadata import version; print(version('music-tidy'))").Trim()
$tidyToml = Join-Path (Resolve-Path $MusicTidy).Path "pyproject.toml"
$tidySource = (Select-String -Path $tidyToml -Pattern '^version = "([^"]+)"').Matches.Groups[1].Value
if ($tidyInstalled -ne $tidySource) {
    throw "music-tidy в рантайме $tidyInstalled, а в исходниках $tidySource : чекаут $MusicTidy не тот"
}
Write-Host "music-tidy: $tidyInstalled"
$outside = & $python -c "import sys, os; root = os.path.normcase(sys.prefix); print('\n'.join(p for p in sys.path if p and not os.path.normcase(os.path.abspath(p)).startswith(root)))"
if ($outside) { throw "рантайм видит пути вне себя: $outside" }
$schema = Join-Path $cache "openapi-check.json"
if (Test-Path $schema) { Remove-Item $schema }
& $python -m mymusic --openapi $schema
if ($LASTEXITCODE -ne 0 -or -not (Test-Path $schema)) { throw "встроенный Python не запускает бэкенд" }

$size = (Get-ChildItem $target -Recurse -File | Measure-Object Length -Sum).Sum / 1MB
Write-Host ("Рантайм готов: {0} ({1:N0} МБ)" -f $target, $size)
