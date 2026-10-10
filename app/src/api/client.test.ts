import { afterEach, describe, expect, it, vi } from "vitest"
import { ApiError, api, call, configureApi, errorMessage, mediaUrl, releaseCoverUrl } from "./client"

afterEach(() => configureApi(null))

describe("errorMessage", () => {
  it("строка detail", () => expect(errorMessage(409, "занято")).toBe("занято"))
  it("ErrorInfo от загрузок", () =>
    expect(errorMessage(422, { code: "sign_in", message: "Нужен вход", action: "enable_cookies" })).toBe("Нужен вход"))
  it("ошибки валидации FastAPI", () =>
    expect(errorMessage(422, [{ msg: "field required" }, { msg: "bad value" }])).toBe("field required; bad value"))
  it("нет связи", () => expect(errorMessage(0, null)).toBe("Нет соединения с сервисом"))
  it("прочее", () => expect(errorMessage(500, null)).toBe("Ошибка сервиса (500)"))
})

describe("call", () => {
  it("возвращает данные", async () => {
    const response = new Response(null, { status: 200 })
    await expect(call(Promise.resolve({ data: { ok: true }, response }))).resolves.toEqual({ ok: true })
  })

  it("HTTP-ошибка становится ApiError с ErrorInfo", async () => {
    const response = new Response(null, { status: 422 })
    const detail = { code: "sign_in", message: "Нужен вход", action: "enable_cookies" }
    const error = await call(Promise.resolve({ error: { detail }, response })).catch((caught: unknown) => caught)
    expect(error).toBeInstanceOf(ApiError)
    expect((error as ApiError).status).toBe(422)
    expect((error as ApiError).message).toBe("Нужен вход")
    expect((error as ApiError).info?.action).toBe("enable_cookies")
  })

  it("обрыв связи даёт статус 0", async () => {
    const error = await call(() => Promise.reject(new TypeError("Failed to fetch"))).catch((caught: unknown) => caught)
    expect((error as ApiError).status).toBe(0)
  })

  it("без адреса сервиса запрос не уходит", async () => {
    await expect(call(() => api().GET("/api/health"))).rejects.toBeInstanceOf(ApiError)
  })
})

describe("configureApi", () => {
  it("ставит адрес и токен", async () => {
    const fetchMock = vi.fn(
      async (_request: Request) =>
        new Response(JSON.stringify({ version: "0.1.0", pid: 1, ytdlp: { channel: "stable" } }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
    )
    configureApi({ url: "http://127.0.0.1:9", token: "tok" }, fetchMock)
    const health = await call(() => api().GET("/api/health"))
    expect(health.version).toBe("0.1.0")
    const request = fetchMock.mock.calls[0][0]
    expect(request.url).toBe("http://127.0.0.1:9/api/health")
    expect(request.headers.get("Authorization")).toBe("Bearer tok")
  })

  it("mediaUrl добавляет токен параметром t", () => {
    configureApi({ url: "http://127.0.0.1:9", token: "tok" })
    expect(mediaUrl("/api/files/audio", { path: "C:\\a b.mp3" })).toBe(
      "http://127.0.0.1:9/api/files/audio?path=C%3A%5Ca+b.mp3&t=tok",
    )
  })

  it("без адреса mediaUrl пуст", () => expect(mediaUrl("/api/files/audio")).toBeNull())

  it("обложка релиза идёт через бэкенд: кэш и запасной Deezer", () => {
    configureApi({ url: "http://127.0.0.1:9", token: "tok" })
    expect(releaseCoverUrl("r1", "Band", "Album")).toBe(
      "http://127.0.0.1:9/api/covers/release/r1?artist=Band&album=Album&t=tok",
    )
  })
})
