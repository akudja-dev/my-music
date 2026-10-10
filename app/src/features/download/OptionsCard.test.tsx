import { screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"
import type { Preset } from "@/api/downloads"
import { keys } from "@/api/queries"
import { mockApi } from "@/test/api"
import { PRESETS, makeFormat, makeSettings } from "@/test/fixtures"
import { createTestClient, renderWithProviders } from "@/test/render"
import { OptionsCard } from "./OptionsCard"
import { useDownloadOptions } from "./options"

function Harness() {
  const state = useDownloadOptions()
  return <OptionsCard state={state} formats={[makeFormat(), makeFormat({ format_id: "140", acodec: "mp4a.40.2", abr: 129 })]} />
}

function setup() {
  const saved: Preset = {
    id: "mine",
    name: "Мой",
    options: { format: "mp3", mp3_quality: "v0", sponsorblock: true, split_chapters: false },
    builtin: false,
  }
  const api = mockApi({ "POST /api/presets": () => saved, "GET /api/presets": () => [...PRESETS, saved] })
  const client = createTestClient()
  client.setQueryData(keys.settings, makeSettings())
  client.setQueryData(keys.presets, PRESETS)
  renderWithProviders(<Harness />, client)
  return api
}

describe("OptionsCard", () => {
  it("по умолчанию пресет из настроек, правка формата даёт свои настройки", async () => {
    setup()
    expect(screen.getByRole("combobox", { name: "Пресет" })).toHaveTextContent("Оригинал")
    await userEvent.click(screen.getByRole("radio", { name: "MP3" }))
    expect(screen.getByRole("combobox", { name: "Пресет" })).toHaveTextContent("Свои настройки")
    expect(screen.getByRole("radio", { name: "320 CBR" })).toBeInTheDocument()
  })

  it("сохраняет свой пресет и выбирает его", async () => {
    const api = setup()
    await userEvent.click(screen.getByRole("radio", { name: "MP3" }))
    await userEvent.click(screen.getByRole("radio", { name: "V0" }))
    await userEvent.click(screen.getByRole("button", { name: "Сохранить как пресет" }))
    await userEvent.type(screen.getByLabelText("Название"), "Мой")
    await userEvent.click(screen.getByRole("button", { name: "Сохранить" }))
    await vi.waitFor(() =>
      expect(api.calls.find((call) => call.method === "POST" && call.path === "/api/presets")?.body).toEqual({
        name: "Мой",
        options: { format: "mp3", mp3_quality: "v0", sponsorblock: true, split_chapters: false },
      }),
    )
    await vi.waitFor(() => expect(screen.getByRole("combobox", { name: "Пресет" })).toHaveTextContent("Мой"))
  })

  it("список аудиопотоков раскрывается", async () => {
    setup()
    await userEvent.click(screen.getByRole("button", { name: "Аудиопотоки (2)" }))
    expect(screen.getByRole("cell", { name: "AAC" })).toBeInTheDocument()
  })
})
