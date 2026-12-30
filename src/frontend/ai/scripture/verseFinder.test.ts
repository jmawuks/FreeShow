import { describe, expect, it } from "vitest"
import { normalizeNumbers } from "./numbers"
import { findBackToBook, findMoveCommand } from "./moveCommand"
import { stem, VerseFinder } from "./verseFinder"
import { getIndexKey, isUsable } from "./verseFinderStorage"
import { findQuote, findVerseRequest } from "./verseRequest"
import { findVersionRequest } from "./versionCommand"

const words = (text: string) => text.split(" ")

const kjv: [string, number, number, number, string][] = [
    ["Genesis", 1, 1, 1, "In the beginning God created the heaven and the earth."],
    ["Genesis", 1, 1, 9, "Let the waters under the heaven be gathered together unto one place, and let the dry land appear"],
    ["Genesis", 1, 2, 10, "And a river went out of Eden to water the garden; and from thence it was parted, and became into four heads."],
    ["Genesis", 1, 2, 11, "The name of the first is Pison: that is it which compasseth the whole land of Havilah, where there is gold;"],
    ["Genesis", 1, 2, 12, "And the gold of that land is good: there is bdellium and the onyx stone."],
    ["Matthew", 40, 9, 20, "And, behold, a woman, which was diseased with an issue of blood twelve years, came behind him, and touched the hem of his garment"],
    ["Matthew", 40, 14, 29, "And when Peter was come down out of the ship, he walked on the water, to go to Jesus."],
    ["John", 43, 11, 35, "Jesus wept."]
]
const easy: typeof kjv = [
    ["Matthew", 40, 9, 20, "A woman who had lost blood for twelve years came behind Jesus. She touched the edge of his coat"],
    ["John", 43, 11, 35, "Jesus cried."]
]
function createFinder() {
    const finder = new VerseFinder()
    ;[kjv, easy].forEach((verses, i) => verses.forEach(([name, book, chapter, number, text]) => finder.addBook({ name, chapters: [{ number: chapter, verses: [{ number, text }] }] }, book, i === 0)))
    const index = finder.finish(2)!
    return { finder, index }
}

describe("VerseFinder", () => {
    const finder = createFinder().finder
    const find = (text: string) => {
        const found = finder.search(text)[0]
        return found ? `${finder.getBookName(found.book)} ${found.chapter}:${found.verse}` : null
    }

    it("finds a verse when the wrong chapter is mentioned", () => {
        expect(find("Find for me in Genesis 1 the Gold in Havilah. Where the rivers were parted. Something like that.")).toMatch(/^Genesis 2:1[0-2]$/)
    })
    it("finds the wording of any translation", () => {
        expect(find("the woman who touched the hem of his garment")).toBe("Matthew 9:20")
        expect(find("the woman who touched the edge of his coat")).toBe("Matthew 9:20")
        expect(find("where Jesus was crying")).toBe("John 11:35")
    })
    it("finds nothing in the request itself", () => expect(find("find that scripture for me please")).toBeNull())
    it("uses the same word for all endings", () => {
        for (const list of ["walk walks walked walking walketh", "touch touches touched", "stop stopped", "city cities", "love loved loves loveth", "weep wept"]) expect(new Set(list.split(" ").map(stem)).size, list).toBe(1)
    })
})

describe("findVerseRequest", () => {
    it.each([
        "find that verse for me where Peter walked on the water",
        "there's a scripture that talks about faith",
        "Find for me in Genesis 1 the gold",
        "where does the bible say money is evil",
        "get me that scripture about Joshua",
        "you know that verse God who sits up on the circle of the earth",
        "giving that verse unto him that is able to keep you from falling",
        "Please find for me the steps of a righteous man are something in the LORD",
        "the three boys in the fire. What scripture is that?"
    ])("%s", (text) => {
        expect(findVerseRequest(words(text))).not.toBeNull()
    })
    it.each(["Please find a seat in the front", "they'll look for a place in the US and then buy homes over there", "Please find me a chair for the pastor", "I find that when you begin to mention their names", "you will find the place where you belong", "I want God to find me faithful", "find your neighbour and tell them God is good", "Give me the next verse", "Find verse twelve", "The Bible says God is good", "There's a place for you here"])("ignores: %s", (text) => {
        expect(findVerseRequest(words(text))).toBeNull()
    })
    it("uses what was said before a question", () => {
        expect(findVerseRequest(words("Amen. The three boys in the fire. What scripture is that?"))?.focus).toBe("The three boys in the fire.")
    })
    it("ignores a request that is handled", () => expect(findVerseRequest(words("find that verse about faith"), 3)).toBeNull())
})

describe("findMoveCommand", () => {
    it.each([
        ["Give me the next verse", "verse", 1, 1],
        ["Amen. Next verse.", "verse", 1, 1],
        ["let us start from verse ten Next verse", "verse", 1, 1],
        ["The next three verses", "verse", 1, 3],
        ["Go back one verse", "verse", -1, 1],
        ["go back to the previous verse", "verse", -1, 1],
        ["Go to the next chapter", "chapter", 1, 1],
        ["Take it off the screen", "clear", 0, 0]
    ])("%s", (text, type, amount, count) => expect(findMoveCommand(words(text))).toMatchObject({ type, amount, count }))
    it.each(["the next chapter of your life", "I was talking about the next verse", "we will continue next week", "go back to your seat", "take it off the table"])("ignores: %s", (text) => {
        expect(findMoveCommand(words(text))).toBeNull()
    })
})

it("reads hundreds and ranges", () => {
    expect(normalizeNumbers("psalm one hundred and twenty one verse one")).toBe("psalm 121 verse 1")
    expect(normalizeNumbers("verse four to seven")).toBe("verse 4-7")
})
it("finds short translation requests", () => {
    const bibles = ["KJV", "NIV", "NKJV"].map((name) => ({ id: name, name }))
    expect(findVersionRequest("NIV please", bibles)).toBe("NIV")
    expect(findVersionRequest("give me NIV", bibles)).toBe("NIV")
    expect(findVersionRequest("I like the NIV", bibles)).toBeNull()
})

describe("findBackToBook", () => {
    const find = (text: string) => findBackToBook(text.split(" "), ["Genesis", "Isaiah", "1 John"])

    it("finds the book", () => {
        expect(find("in Jesus name back to Genesis we just stay on this")).toBe("Genesis")
        expect(find("let's go back to the book of Isaiah.")).toBe("Isaiah")
    })

    it.each(["back to Genesis chapter 2", "back to Isaiah fifty four", "back to the verse", "Genesis is the first book", "back to Exodus"])("ignores: %s", (text) => {
        expect(find(text)).toBeNull()
    })
})

describe("findQuote", () => {
    const words = (text: string) => text.split(" ")
    it("needs enough words", () => {
        expect(findQuote(words("that's why the Bible says a good name is better than riches and"))[1]).toBe("a good name is better than riches and")
        expect(findQuote(words("the Bible says a good name is better"))).toEqual([])
        expect(findQuote(words("he said a good name is better than riches and more"))).toEqual([])
    })
})

describe("stored index", () => {
    it("finds the same", () => {
        const { finder, index } = createFinder()
        const stored = VerseFinder.fromIndex(structuredClone(index))
        const texts = ["the woman who touched the hem of his garment", "Peter walked on the water", "in Genesis the gold in Havilah", "Jesus wept"]
        texts.forEach((text) => {
            expect(finder.search(text).length, text).toBeGreaterThan(0)
            expect(stored.search(text)).toEqual(finder.search(text))
        })
        expect(stored.getBookName(40)).toBe("Matthew")
    })

    it("is only used for the same Bibles", () => {
        const { index } = createFinder()
        const key = getIndexKey([{ id: "a", name: "KJV" }])
        expect(isUsable({ key, created: 1000, index }, key, 2000)).toBe(true)
        expect(isUsable({ key, created: 1000, index }, getIndexKey([{ id: "b", name: "NIV" }]), 2000)).toBe(false)
        expect(isUsable({ key, created: 1000, index }, key, 1000 + 31 * 24 * 60 * 60 * 1000)).toBe(false)
        expect(isUsable(undefined, key)).toBe(false)
    })
})
