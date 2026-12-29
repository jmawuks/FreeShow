import { describe, expect, it } from "vitest"
import { version } from "../../../package.json"
import { isNewerVersion, OFFICIAL_VERSION } from "./versions"

describe("isNewerVersion", () => {
    it.each([
        ["1.7.0", "1.6.9"],
        ["1.6.10", "1.6.9"],
        ["1.6.9", "1.6.9-beta.1"],
        ["1.6.9-beta.10", "1.6.9-beta.2"],
        ["1.6.9-fork.2", "1.6.9-fork.1"],
        ["1.7.0-fork.1", "1.6.9-fork.12"],
        ["v1.7.0", "1.6.9"]
    ])("%s is newer than %s, not the other way around", (newer, older) => {
        expect(isNewerVersion(newer, older)).toBe(true)
        expect(isNewerVersion(older, newer)).toBe(false)
    })

    it("does not count the same version as newer", () => {
        expect(isNewerVersion("1.6.9-fork.1", "1.6.9-fork.1")).toBe(false)
    })
})

describe("fork version", () => {
    it("has the number of the official version it is based on", () => {
        expect(version).toMatch(/^\d+\.\d+\.\d+-fork\.\d+$/)
        expect(version.split("-")[0]).toBe(OFFICIAL_VERSION.split("-")[0])
    })
})
