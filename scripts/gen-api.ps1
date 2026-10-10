# Генерация TS-типов API из схемы OpenAPI бэкенда (app/src/api/schema.d.ts).
$ErrorActionPreference = "Stop"
pnpm --dir (Join-Path $PSScriptRoot "..\app") gen:api
