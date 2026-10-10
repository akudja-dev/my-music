import { beforeEach, describe, expect, it } from "vitest"
import { currentView, useDownload } from "./store"

const initial = useDownload.getState()

beforeEach(() => {
  useDownload.setState(initial, true)
})

describe("useDownload", () => {
  it("запрос без ссылок открывает поиск", () => {
    useDownload.getState().submit("pink   floyd")
    expect(currentView(useDownload.getState())).toEqual({ kind: "search", query: "pink floyd" })
  })

  it("одна ссылка открывает превью", () => {
    useDownload.getState().submit("https://youtu.be/abc")
    expect(currentView(useDownload.getState())).toEqual({ kind: "preview", url: "https://youtu.be/abc" })
  })

  it("несколько ссылок открывают пакет не больше 10", () => {
    const urls = Array.from({ length: 12 }, (_, index) => `https://youtu.be/v${index}`)
    useDownload.getState().submit(urls.join("\n"))
    expect(currentView(useDownload.getState())).toEqual({ kind: "batch", urls: urls.slice(0, 10), dropped: 2 })
  })

  it("пустой ввод ничего не открывает", () => {
    useDownload.getState().submit("   ")
    expect(currentView(useDownload.getState())).toEqual({ kind: "home" })
  })

  it("результат поиска открывается поверх, назад возвращает к поиску и домой", () => {
    useDownload.getState().submit("song")
    useDownload.getState().openResult("https://youtu.be/a")
    expect(currentView(useDownload.getState())).toEqual({ kind: "preview", url: "https://youtu.be/a" })
    useDownload.getState().back()
    expect(currentView(useDownload.getState()).kind).toBe("search")
    useDownload.getState().back()
    expect(currentView(useDownload.getState()).kind).toBe("home")
  })

  it("ссылки извне заменяют экран и попадают в поле", () => {
    useDownload.getState().submit("song")
    useDownload.getState().openUrls(["https://youtu.be/a"])
    expect(useDownload.getState().stack).toEqual([{ kind: "preview", url: "https://youtu.be/a" }])
    expect(useDownload.getState().input).toBe("https://youtu.be/a")
  })

  it("скрытая подсказка буфера не возвращается для той же ссылки", () => {
    const store = useDownload.getState()
    store.offerClipboard("https://youtu.be/a")
    expect(useDownload.getState().clipboardUrl).toBe("https://youtu.be/a")
    useDownload.getState().dismissClipboard()
    useDownload.getState().offerClipboard("https://youtu.be/a")
    expect(useDownload.getState().clipboardUrl).toBeNull()
    useDownload.getState().offerClipboard("https://youtu.be/b")
    expect(useDownload.getState().clipboardUrl).toBe("https://youtu.be/b")
  })
})
