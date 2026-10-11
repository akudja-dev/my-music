import { describe, expect, it } from "vitest"
import { secretsStatus } from "./settings"

describe("ключи", () => {
  it("статус ключей: недостающие считаются незаданными", () => {
    expect(secretsStatus({ lastfm_api_key: true })).toEqual({ lastfm_api_key: true, acoustid_api_key: false })
    expect(secretsStatus(undefined)).toEqual({ lastfm_api_key: false, acoustid_api_key: false })
  })
})
