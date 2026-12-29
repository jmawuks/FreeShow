import { describe, expect, it } from "vitest"
import { getReading, isAlmostRead, toReadingWords } from "./reading"

const verse = toReadingWords("Sing aloud unto God our strength: make a joyful noise unto the God of Jacob.")
const read = (text: string) => getReading(toReadingWords(text), verse).words

describe("getReading", () => {
    it("follows the reader", () => {
        expect(read("Psalm eighty one verse one sing aloud unto God")).toBe(4)
        expect(read("sing aloud unto God our strength make a joyful noise")).toBe(10)
        expect(read("sing aloud unto God our strength make a joyful noise unto the God of Jacob")).toBe(15)
    })

    it("allows misheard and missing words", () => {
        expect(read("sing a loud unto God our strengths make joyful noise unto the")).toBe(12)
    })

    it("ignores other speech", () => {
        expect(read("I want you to know that God is our strength today")).toBe(0)
        expect(read("sing aloud unto God our strength and I remember the first time I came to this church many years ago")).toBe(0)
    })

    it("works with short verses", () => {
        expect(getReading(["and", "jesus", "wept"], ["jesus", "wept"]).words).toBe(2)
    })
})

describe("isAlmostRead", () => {
    it("is right before the end", () => {
        expect(isAlmostRead(0, 15)).toBe(false)
        expect(isAlmostRead(6, 15)).toBe(false)
        expect(isAlmostRead(10, 15)).toBe(true)
        expect(isAlmostRead(1, 40)).toBe(false)
        expect(isAlmostRead(32, 40)).toBe(true)
    })
})
