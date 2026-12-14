#!/usr/bin/env node
/**
 * Собирает ключи перевода из исходников: `t("строка")` и `t("строка", ..., "status")`.
 * Нужен, чтобы проверить полноту словарей и не потерять строки при переводе.
 *
 *   node scripts/i18n-keys.mjs src/features/download src/features/queue
 */
import { readdirSync, readFileSync, statSync } from "node:fs"
import { join, relative } from "node:path"
import { dirname } from "node:path"
import { fileURLToPath } from "node:url"

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "app")
const targets = process.argv.slice(2)
const skip = /\.test\.|i18n[\\/]en[\\/]|schema\.d\.ts|node_modules/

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

const files = targets.flatMap((target) => {
  const full = join(root, target)
  try {
    return statSync(full).isDirectory() ? walk(full) : [full]
  } catch {
    return []
  }
})

const keys = new Map()
for (const file of files) {
  const text = readFileSync(file, "utf8")
  // t("строка") или t("строка", vars, "status")
  const re = /\bt\(\s*"((?:[^"\\]|\\.)*)"\s*(?:,[^,)]*(?:,[^)]*)?)?\)/g
  let match
  while ((match = re.exec(text))) {
    const raw = match[1].replace(/\\(.)/g, "$1")
    const tail = text.slice(match.index, match.index + match[0].length)
    const context = /,\s*"[a-z]+"\s*\)$/.test(tail) ? tail.match(/,\s*"([a-z]+)"\s*\)$/)?.[1] : null
    const key = context ? `${context}:${raw}` : raw
    if (!keys.has(key)) keys.set(key, [])
    keys.get(key).push(relative(root, file).replace(/\\/g, "/"))
  }
}

import { writeFileSync } from "node:fs"

const lines = [...keys.keys()].sort().map((key) => JSON.stringify(key))
const outFile = process.env.KEYS_OUT
if (outFile) writeFileSync(outFile, `${lines.join("\n")}\n`, "utf8")
else console.log(lines.join("\n"))
console.error(`уникальных ключей: ${keys.size}, файлов: ${files.length}`)
