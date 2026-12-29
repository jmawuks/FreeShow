import { describe, expect, it } from "vitest"
import { getSttLanguage } from "./sttLanguage"

describe("getSttLanguage", () => {
    it("follows the app language", () => {
        expect(getSttLanguage(undefined, "en")).toBe("en")
        expect(getSttLanguage(undefined, "en_GB")).toBe("en")
        expect(getSttLanguage("", "pt_BR")).toBe("pt")
        expect(getSttLanguage(undefined, "no")).toBe("nb")
        expect(getSttLanguage(undefined, "ua")).toBe("uk")
        expect(getSttLanguage(undefined, "")).toBe("en")
    })

    it("detects languages the model can't be locked to", () => {
        expect(getSttLanguage(undefined, "id_ID")).toBeUndefined()
    })

    it("uses the selected language", () => {
        expect(getSttLanguage("de", "en")).toBe("de")
        expect(getSttLanguage("auto", "en")).toBeUndefined()
    })
})
