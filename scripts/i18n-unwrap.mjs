#!/usr/bin/env node
/**
 * Ищет пользовательские русские строки, которые ещё не обёрнуты в t(...).
 * Помогает проверить полноту локализации перед релизом.
 *
 *   node scripts/i18n-unwrap.mjs [каталог]
 */
import { readdirSync, readFileSync, statSync } from "node:fs"
import { join, relative } from "node:path"
import { dirname } from "node:path"
import { fileURLToPath } from "node:url"

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "app")
const target = process.argv[2] ? join(root, process.argv[2]) : join(root, "src")
const skip = /\.test\.|i18n[\\/]en[\\/]|schema\.d\.ts|node_modules|[\\/]i18n[\\/](index|locale|useT)/
const cyrillic = /[А-Яа-яЁё]/

function walk(dir) {
  const out = []
  for (const name of readdirSync(dir)) {
    const full = join(dir, name)
    if (skip.test(full)) continue
    const stat = statSync(full)
    if (stat.isDirectory()) out.push(...walk(full))
    else if (/\.(ts|tsx)$/.test(full)) out.push(full)
  }
  return out
}

const files = statSync(target).isDirectory() ? walk(target) : [target]
const found = []

for (const file of files) {
  const lines = readFileSync(file, "utf8").split("\n")
  lines.forEach((line, index) => {
    const trimmed = line.trim()
    if (trimmed.startsWith("//") || trimmed.startsWith("*") || trimmed.startsWith("/*")) return
    // Строки с кириллицей в кавычках.
    const literals = line.match(/"([^"\\]*[А-Яа-яЁё][^"\\]*)"|'([^'\\]*[А-Яа-яЁё][^'\\]*)'|\{`([^`]*[А-Яа-яЁё][^`]*)`\}/g)
    if (!literals) return
    // Строка считается переведённой, если вокруг литерала вызван t(.
    const wrapped = /\bt\(\s*["'`]/.test(line) || /\bt\(/.test(line)
    if (!wrapped) {
      found.push(`${relative(root, file).replace(/\\/g, "/")}:${index + 1}: ${trimmed}`)
    }
  })
}

console.log(found.join("\n"))
console.error(`непереведённых строк: ${found.length}`)
