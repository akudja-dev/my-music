// Генерирует src/api/schema.d.ts из схемы OpenAPI бэкенда.
// Python берётся из MYMUSIC_PYTHON или из backend\.venv.
// Флаг --check ничего не пишет: сравнивает и возвращает 1, если схема разъехалась.
import { execFileSync } from "node:child_process"
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import openapiTS, { astToString } from "openapi-typescript"

const check = process.argv.includes("--check")
const app = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const backend = path.resolve(app, "..", "backend")
const python = process.env.MYMUSIC_PYTHON ?? path.join(backend, ".venv", "Scripts", "python.exe")
const folder = mkdtempSync(path.join(tmpdir(), "mymusic-openapi-"))
const schemaFile = path.join(folder, "openapi.json")

try {
  execFileSync(python, ["-m", "mymusic", "--openapi", schemaFile], { cwd: backend, stdio: "inherit" })
  const schema = JSON.parse(readFileSync(schemaFile, "utf8"))
  const ast = await openapiTS(schema)
  const header = "// Сгенерировано scripts/gen-api.mjs из OpenAPI бэкенда (pnpm gen:api). Не править вручную.\n\n"
  const generated = header + astToString(ast)
  const target = path.join(app, "src", "api", "schema.d.ts")
  // Git на Windows может чекаутить файл с CRLF, а генератор пишет LF:
  // одинаковое содержимое не должно выглядеть расхождением.
  const normalize = (value) => value.replace(/\r\n/g, "\n")
  if (check) {
    const current = existsSync(target) ? readFileSync(target, "utf8") : ""
    if (normalize(current) !== normalize(generated)) {
      console.error("schema.d.ts разошёлся с OpenAPI бэкенда: запустите pnpm gen:api и закоммитьте результат")
      process.exitCode = 1
    } else {
      console.log("schema.d.ts совпадает с OpenAPI бэкенда")
    }
  } else {
    mkdirSync(path.dirname(target), { recursive: true })
    writeFileSync(target, generated)
    console.log("schema.d.ts обновлён")
  }
} finally {
  rmSync(folder, { recursive: true, force: true })
}
