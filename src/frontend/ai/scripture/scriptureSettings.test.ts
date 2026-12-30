import { describe, expect, it } from "vitest"
import { DEFAULT_SCRIPTURE_SETTINGS, getAiScriptureSettings } from "./scriptureSettings"

describe("getAiScriptureSettings", () => {
    it("uses the defaults", () => {
        expect(getAiScriptureSettings({})).toEqual({ confidence: "named", described: "auto", reading: "auto", words: "ask" })
    })
    it("keeps what is chosen", () => {
        expect(getAiScriptureSettings({ scripture: { confidence: "ask", described: "ask" } })).toEqual({ ...DEFAULT_SCRIPTURE_SETTINGS, confidence: "ask", described: "ask" })
    })
})
