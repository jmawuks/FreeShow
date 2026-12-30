import { describe, expect, it } from "vitest"
import { findWordInVerse, findWordRequest, isBackToVerse, splitAtWord, type TaggedVerse } from "./wordRequest"

const find = (text: string) => findWordRequest(text.split(" "))
const havilah: TaggedVerse = {
    text: "The name of the first is Pison: that is it which compasseth the whole land of Havilah, where there is gold;",
    strongs: [
        [0, 2, "H8034"],
        [2, 3, "H259"],
        [6, 1, "H6376"],
        [9, 3, "H5437"],
        [12, 3, "H776"],
        [15, 2, "H2341"],
        [20, 1, "H2091"]
    ]
}

describe("findWordRequest", () => {
    it("finds the word", () => {
        const requests: [string, string, string?][] = [
            ["where there is gold take the meaning of Havilla Glory We are", "havilla"],
            ["what does Havilah mean", "havilah"],
            ["what does the word Havilah mean in Hebrew", "havilah", "H"],
            ["what is the Greek word for love", "love", "G"],
            ["what's the Hebrew for peace", "peace", "H"],
            ["give me the meaning of the word grace in the Greek", "grace", "G"],
            ["can you give us the Hebrew meaning of the name Eden please", "eden", "H"],
            ["what is gold in the Hebrew", "gold", "H"],
            ["look up grace in the Strong's", "grace"],
            ["check the word mercy in the concordance", "mercy"],
            ["show me the root word of shepherd", "shepherd"],
            ["tell me what is the meaning of Pison", "pison"]
        ]
        requests.forEach(([text, word, language]) => {
            const request = find(text)
            expect(request?.words[0], text).toBe(word)
            expect(request?.language, text).toBe(language)
            expect(request?.isUnsure, text).toBeUndefined()
        })
    })

    it("is unsure when a word only is mentioned", () => {
        expect(find("when I show you the Hebrew understanding of earth")).toMatchObject({ words: ["earth"], language: "H" })
        expect(find("before I come to the Hebraic understanding of the earth, Leviticus eighteen")).toMatchObject({ words: ["earth"], isUnsure: true })
        expect(find("in the Greek the word grace means favour")).toMatchObject({ words: ["grace"], isUnsure: true, language: "G" })
    })

    it("ignores everyday speech", () => {
        const texts = ["what does it mean to you", "what does this mean", "do you know what that means", "which means there is gold", "I mean look at the time", "what do you mean by that", "the meaning of this", "what is this in Hebrew", "take the meaning of", "he was a Hebrew of the Hebrews", "the three Hebrew boys in the fire", "give me the verse"]
        texts.forEach((text) => expect(find(text), text).toBe(null))
    })

    it("uses the last request", () => {
        expect(find("what does Pison mean okay now what does Havilah mean")?.words[0]).toBe("havilah")
    })
})

describe("findWordInVerse", () => {
    const word = (...words: string[]) => findWordInVerse(havilah, { words })?.ids

    it("finds words and names", () => {
        expect(word("gold")).toBe("H2091")
        expect(word("lands")).toBe("H776")
        expect(["havilah", "havilla", "havila", "avila", "javila"].map((a) => word(a))).toEqual(Array(5).fill("H2341"))
        expect(word("have", "ila")).toBe("H2341")
        expect(word("bison")).toBe("H6376")
    })

    it("does not guess other words", () => {
        expect(["cold", "hand", "holy", "life", "grace", "person", "family"].map((a) => word(a))).toEqual(Array(7).fill(undefined))
    })

    it("splits the verse", () => {
        const found = findWordInVerse(havilah, { words: ["havilla"] })!
        expect(found.word).toBe("Havilah")
        expect(splitAtWord(havilah, found)).toEqual(["The name of the first is Pison: that is it which compasseth the whole land ", "of Havilah,", " where there is gold;"])
    })
})

describe("isBackToVerse", () => {
    it("is only about the verse", () => {
        expect(isBackToVerse("okay let's go back to the verse".split(" "))).toBe(true)
        expect(isBackToVerse("go back to verse six".split(" "))).toBe(false)
    })
})
