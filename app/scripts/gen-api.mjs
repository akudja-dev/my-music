// Генерирует src/api/schema.d.ts из схемы OpenAPI бэкенда.
// Python берётся из MYMUSIC_PYTHON или из backend\.venv.
import { execFileSync } from "node:child_process"
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import openapiTS, { astToString } from "openapi-typescript"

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
  const target = path.join(app, "src", "api")
  mkdirSync(target, { recursive: true })
  writeFileSync(path.join(target, "schema.d.ts"), header + astToString(ast))
  console.log("schema.d.ts обновлён")
} finally {
  rmSync(folder, { recursive: true, force: true })
}
