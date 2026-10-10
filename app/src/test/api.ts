import { vi } from "vitest"
import { configureApi } from "@/api/client"
import { useConnection } from "@/stores/connection"

export interface ApiCall {
  method: string
  path: string
  body: unknown
}

type Handler = (request: { body: unknown; url: URL }) => unknown

function json(status: number, data: unknown): Response {
  return new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } })
}

/**
 * Подменённый бэкенд для интеграционных тестов: маршруты вида "POST /api/jobs",
 * обработчик возвращает тело ответа или готовый Response. Все запросы
 * записываются в calls. Адрес сразу виден хукам: useConnection.endpoint задан.
 */
export function mockApi(routes: Record<string, Handler>) {
  const calls: ApiCall[] = []
  const fetchMock = vi.fn(async (request: Request) => {
    const url = new URL(request.url)
    const text = await request.text()
    const body = text ? (JSON.parse(text) as unknown) : undefined
    calls.push({ method: request.method, path: url.pathname, body })
    const handler = routes[`${request.method} ${url.pathname}`]
    if (!handler) return json(404, { detail: `нет обработчика ${request.method} ${url.pathname}` })
    const result = await handler({ body, url })
    if (result instanceof Response) return result
    if (result === undefined) return new Response(null, { status: 204 })
    return json(200, result)
  })
  const endpoint = { url: "http://api.test", token: "t" }
  configureApi(endpoint, fetchMock)
  useConnection.setState({ endpoint })
  return { calls, fetchMock, reply: json }
}
