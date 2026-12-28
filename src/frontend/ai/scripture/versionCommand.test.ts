import { describe, expect, it } from "vitest"
import { findVersionRequest } from "./versionCommand"

const bibles = ["AA", "AMP", "EASY", "ESV", "KJV", "MSG", "NET", "NIVA1984", "NIV", "NKJV", "NLT"].map((name) => ({ id: name, name }))
const find = (text: string) => findVersionRequest(text, bibles)

describe("findVersionRequest", () => {
    it.each([
        ["read that in the NIV", "NIV"],
        ["Can you read that in the N.I.V.?", "NIV"],
        ["let's see that in the n i v", "NIV"],
        ["read that in the New International Version", "NIV"],
        ["show that same verse for me in NLT please", "NLT"],
        ["switch to the King James Version", "KJV"],
        ["switch to the New King James", "NKJV"],
        ["put it up in the English Standard Version", "ESV"],
        ["read that in the NIVA 1984", "NIVA1984"],
        ["read that in the Message.", "MSG"],
        ["read that in the message translation", "MSG"]
    ])("%s", (text, id) => expect(find(text)).toBe(id))

    it("uses the last request", () => {
        expect(find("read that in the NIV and now read it in the KJV")).toBe("KJV")
    })

    it.each(["the NIV is a translation from 1978", "as it says in the King James", "look at this in the message of Paul", "look at this in the message", "put the fish in the net", "do it in the easy way", "for God so loved the world", ""])("ignores: %s", (text) => {
        expect(find(text)).toBeNull()
    })

    it("uses the full and custom name", () => {
        const named = [
            { id: "a", name: "New International Version (NIV)" },
            { id: "b", name: "file_2", customName: "Bibelen 2011" }
        ]
        expect(findVersionRequest("read that in the NIV", named)).toBe("a")
        expect(findVersionRequest("read that in the New International Version", [{ id: "a", name: "New International Version" }])).toBe("a")
        expect(findVersionRequest("read it in Bibelen 2011", named)).toBe("b")
    })
})
