import { describe, expect, it } from "vitest"
import { getKnownWordsCount, getUncutStart } from "./knownWords"

const list = (text: string) => text.split(" ")
const numbered = (from: number, to: number) => Array.from({ length: to - from }, (_, i) => `word${from + i}`)

describe("getKnownWordsCount", () => {
    it("finds where the new words start", () => {
        expect(getKnownWordsCount([], list("in the beginning"))).toBe(0)
        expect(getKnownWordsCount(list("in the beginning"), list("in the beginning God created"))).toBe(3)
        expect(getKnownWordsCount(list("in the beginning"), list("in the beginning"))).toBe(3)
    })

    it("allows the last words to change", () => {
        expect(getKnownWordsCount(list("in the beginning got"), list("in the beginning God created"))).toBe(3)
    })

    it("still knows them when the oldest words are dropped", () => {
        expect(getKnownWordsCount(numbered(0, 120), numbered(4, 124))).toBe(116)
        expect(getKnownWordsCount([...numbered(0, 119), "wrong"], numbered(4, 124))).toBe(115)
    })

    it("handles repeated words", () => {
        const amen = Array(120).fill("amen")
        expect(getKnownWordsCount(amen, [...amen.slice(2), "praise", "God"])).toBe(118)
    })

    it("starts over with something else", () => {
        expect(getKnownWordsCount(list("in the beginning God created"), list("the Lord is my shepherd"))).toBe(0)
    })
})

describe("getUncutStart", () => {
    const words = list("the other verse Isaiah fifty four verse two clear lots of ground")

    it("keeps references whole", () => {
        expect(getUncutStart(words, 5)).toBe(3)
        expect(getUncutStart(words, 7)).toBe(3)
    })

    it("does not move otherwise", () => {
        expect(getUncutStart(words, 9)).toBe(9)
        expect(getUncutStart(words, 0)).toBe(0)
    })
})
