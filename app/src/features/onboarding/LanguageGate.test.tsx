import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"
import { chosenLocale, getLocale, resetLocale } from "@/i18n/locale"
import { LanguageGate } from "./LanguageGate"

describe("LanguageGate", () => {
  it("предлагает русский и английский и запоминает выбор", async () => {
    resetLocale()
    render(<LanguageGate />)
    expect(screen.getByRole("heading", { name: "Choose your language" })).toBeInTheDocument()
    expect(chosenLocale()).toBeNull()

    await userEvent.click(screen.getByRole("button", { name: /English/ }))
    expect(chosenLocale()).toBe("en")
    expect(getLocale()).toBe("en")
  })
})
