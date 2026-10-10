import { describe, expect, it } from "vitest"
import { devEndpoint, fetchBackendState, fetchEndpoint } from "./backend"

describe("devEndpoint", () => {
  it("адрес и токен из переменных Vite", () => {
    expect(devEndpoint({ VITE_BACKEND_URL: "http://127.0.0.1:8765/", VITE_BACKEND_TOKEN: "dev" })).toEqual({
      url: "http://127.0.0.1:8765",
      token: "dev",
    })
  })
  it("без пары переменных адреса нет", () => {
    expect(devEndpoint({})).toBeNull()
    expect(devEndpoint({ VITE_BACKEND_URL: "http://127.0.0.1:1" })).toBeNull()
  })
})

describe("в браузере", () => {
  const env = { VITE_BACKEND_URL: "http://127.0.0.1:8765", VITE_BACKEND_TOKEN: "dev" }

  it("сервис готов, если адрес задан", async () => {
    expect(await fetchBackendState(env)).toEqual({ state: "ready", port: 0, pid: 0 })
    expect(await fetchEndpoint(env)).toEqual({ url: "http://127.0.0.1:8765", token: "dev" })
  })

  it("без адреса ошибка с объяснением", async () => {
    expect(await fetchBackendState({})).toMatchObject({ state: "failed" })
  })
})
