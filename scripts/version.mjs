#!/usr/bin/env node
/**
 * Единый источник версии приложения: app/package.json.
 * Скрипт разносит её по оболочке, бэкенду и Cargo.lock, чтобы установщик,
 * сервис и интерфейс всегда сообщали одну версию.
 *
 *   node scripts/version.mjs show
 *   node scripts/version.mjs set 0.2.0
 *   node scripts/version.mjs check
 *   node scripts/version.mjs check-tag v0.2.0
 */
import { readFileSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const root = join(dirname(fileURLToPath(import.meta.url)), "..")
const SOURCE = "app/package.json"
const SEMVER = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/

function read(relative) {
  return readFileSync(join(root, relative), "utf8")
}

function write(relative, text) {
  writeFileSync(join(root, relative), text)
}

function json(relative) {
  return JSON.parse(read(relative))
}

function saveJson(relative, data) {
  write(relative, `${JSON.stringify(data, null, 2)}\n`)
}

function currentVersion() {
  return json(SOURCE).version
}

/** Первая строка `version = "..."` внутри указанной секции TOML. */
function setTomlVersion(relative, section, version) {
  const lines = read(relative).split("\n")
  let inside = false
  let found = false
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index]
    if (/^\s*\[/.test(line)) inside = line.trim() === `[${section}]`
    if (inside && /^version\s*=\s*"[^"]*"/.test(line)) {
      lines[index] = line.replace(/^version\s*=\s*"[^"]*"/, `version = "${version}"`)
      found = true
      break
    }
  }
  if (!found) throw new Error(`${relative}: не найдена версия в секции [${section}]`)
  write(relative, lines.join("\n"))
}

function tomlVersion(relative, section) {
  const match = read(relative).match(new RegExp(`\\[${section}\\][\\s\\S]*?^version\\s*=\\s*"([^"]+)"`, "m"))
  if (!match) throw new Error(`${relative}: не найдена версия в секции [${section}]`)
  return match[1]
}

/** Cargo.lock: версия пакета my-music, а не одноимённых зависимостей. */
function setLockVersion(version) {
  const relative = "app/src-tauri/Cargo.lock"
  const text = read(relative)
  const updated = text.replace(/(name = "my-music"\r?\nversion = ")[^"]+(")/, `$1${version}$2`)
  if (updated === text && !text.includes(`name = "my-music"\nversion = "${version}"`)) {
    throw new Error(`${relative}: не найден пакет my-music`)
  }
  write(relative, updated)
}

function lockVersion() {
  const match = read("app/src-tauri/Cargo.lock").match(/name = "my-music"\r?\nversion = "([^"]+)"/)
  if (!match) throw new Error("Cargo.lock: не найден пакет my-music")
  return match[1]
}

function setPackageVersion(version) {
  const pkg = json(SOURCE)
  pkg.version = version
  saveJson(SOURCE, pkg)
}

function setTauriVersion(version) {
  const conf = json("app/src-tauri/tauri.conf.json")
  conf.version = version
  saveJson("app/src-tauri/tauri.conf.json", conf)
}

function setBackendVersion(version) {
  setTomlVersion("backend/pyproject.toml", "project", version)
  const relative = "backend/mymusic/__init__.py"
  const text = read(relative)
  if (!/^__version__\s*=\s*"[^"]*"/m.test(text)) throw new Error(`${relative}: нет __version__`)
  write(relative, text.replace(/^__version__\s*=\s*"[^"]*"/m, `__version__ = "${version}"`))
}

function setVersion(version) {
  if (!SEMVER.test(version)) throw new Error(`не SemVer: ${version}`)
  setPackageVersion(version)
  setTauriVersion(version)
  setTomlVersion("app/src-tauri/Cargo.toml", "package", version)
  setLockVersion(version)
  setBackendVersion(version)
  console.log(`Версия ${version} записана во все файлы`)
}

function versions() {
  return {
    [SOURCE]: currentVersion(),
    "app/src-tauri/tauri.conf.json": json("app/src-tauri/tauri.conf.json").version,
    "app/src-tauri/Cargo.toml": tomlVersion("app/src-tauri/Cargo.toml", "package"),
    "app/src-tauri/Cargo.lock": lockVersion(),
    "backend/pyproject.toml": tomlVersion("backend/pyproject.toml", "project"),
    "backend/mymusic/__init__.py": read("backend/mymusic/__init__.py").match(/^__version__\s*=\s*"([^"]+)"/m)?.[1],
  }
}

function check() {
  const expected = currentVersion()
  const found = versions()
  const wrong = Object.entries(found).filter(([, value]) => value !== expected)
  if (wrong.length) {
    for (const [file, value] of wrong) console.error(`${file}: ${value ?? "нет версии"}, ожидалось ${expected}`)
    process.exitCode = 1
    return
  }
  console.log(`Версия ${expected} совпадает во всех файлах`)
}

const [command, argument] = process.argv.slice(2)

try {
  if (command === "show") {
    console.log(currentVersion())
  } else if (command === "set") {
    if (!argument) throw new Error("укажите версию: node scripts/version.mjs set 0.2.0")
    setVersion(argument)
  } else if (command === "check") {
    check()
  } else if (command === "check-tag") {
    if (!argument) throw new Error("укажите тег: node scripts/version.mjs check-tag v0.2.0")
    const tag = argument.replace(/^v/, "")
    if (tag !== currentVersion()) {
      console.error(`тег ${argument} не совпадает с версией ${currentVersion()}`)
      process.exitCode = 1
    } else {
      console.log(`Тег ${argument} совпадает с версией ${currentVersion()}`)
    }
  } else {
    console.error("команды: show | set <version> | check | check-tag <tag>")
    process.exitCode = 2
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
}
