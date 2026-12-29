import { describe, expect, it } from "vitest"
import type { Item, Template } from "../../../../types/Show"
import { defaultStrongsTemplates, fillStrongsItems, getMainStrongsEntry, getRootIds, getStrongsTemplateId, isLowerThird, isStrongsTemplate, splitStrongsVerse, strongsExampleValues } from "./strongsTemplates"

const item = (...lines: string[][]): Item => ({ type: "text", style: "top: 0px;", align: "", lines: lines.map((parts) => ({ align: "", text: parts.map((value) => ({ value, style: "color: red;" })) })) })
const text = (items: Item[]) => items.map((a) => a.lines?.map((b) => b.text.map((c) => c.value).join("")))
const template = (...tops: number[]): Template => ({ name: "", color: null, category: null, items: tops.map((top) => ({ ...item(["Text"]), style: `left:10px;top:${top}px;` })) })

describe("fillStrongsItems", () => {
    it("fills in values and keeps the style", () => {
        const template = [item(["{strongs_word}", " - {strongs_number}"])]
        const items = fillStrongsItems(template, { strongs_word: "χάρις", strongs_number: "G5485" })
        expect(text(items)).toEqual([["χάρις - G5485"]])
        expect(items[0].lines![0].text[0].style).toBe("color: red;")
        expect(template[0].lines![0].text[0].value).toBe("{strongs_word}")
    })

    it("removes parts, lines and boxes without a value", () => {
        const items = [item(["{strongs_word}", " ({strongs_pronunciation})"], ["KJV: ", "{strongs_usage}"]), item(["{strongs_origin}"]), item(["Word study"])]
        expect(text(fillStrongsItems(items, { strongs_word: "χάρις", strongs_usage: "" }))).toEqual([["χάρις"], ["Word study"]])
    })

    it("does not fill in values from the text itself", () => {
        expect(text(fillStrongsItems([item(["{strongs_word}"])], { strongs_word: "$& {strongs_number}", strongs_number: "G1" }))).toEqual([["$& {strongs_number}"]])
    })

    it("has only known values in the default templates", () => {
        Object.values(defaultStrongsTemplates).forEach((a) => {
            expect(isStrongsTemplate(a)).toBe(true)
            expect(JSON.stringify(fillStrongsItems(a.items, strongsExampleValues))).not.toContain("strongs_")
            const ids = [...JSON.stringify(a.items).matchAll(/\{(strongs_\w+)\}/g)].map((b) => b[1])
            ids.forEach((id) => expect(strongsExampleValues).toHaveProperty(id))
        })
    })
})

describe("splitStrongsVerse", () => {
    it("keeps punctuation out of the word", () => {
        expect(splitStrongsVerse(" ~ In the  ", "(beginning),", "\n God created. ")).toEqual({ before: "In the (", word: "beginning", after: "), God created." })
    })
    it("handles the first and last word", () => {
        expect(splitStrongsVerse("", "Jesus wept.", "")).toEqual({ before: "", word: "Jesus wept", after: "." })
    })
})

describe("getMainStrongsEntry", () => {
    const the = { id: "G3588", definition: "the", usage: "the, this, that" }
    const wrestling = { id: "G3823", definition: "wrestling", usage: "wrestle" }
    const we = { id: "G2254", definition: "to us", usage: "our, us, we" }

    it("finds the word that was clicked", () => {
        expect(getMainStrongsEntry([the, we, wrestling], "wrestle")).toBe(wrestling)
        expect(getMainStrongsEntry([the, { id: "G25", definition: "to love", usage: "(be-)love(-ed)" }], "loved")?.id).toBe("G25")
    })
    it("uses the first that is not just an article, if possible", () => {
        expect(getMainStrongsEntry([the, we, wrestling], "fight")).toBe(we)
        expect(getMainStrongsEntry([the], "the")).toBe(the)
        expect(getMainStrongsEntry([{ id: "G1", definition: "", usage: "" }], "a")).toBe(null)
    })
})

describe("getStrongsTemplateId", () => {
    const templates = { ...defaultStrongsTemplates, low: template(700, 900), full: template(80, 900) }

    it("finds lower thirds", () => {
        expect(isLowerThird(templates.low)).toBe(true)
        expect(isLowerThird(templates.full)).toBe(false)
        expect(isLowerThird(templates.strongsLT)).toBe(true)
        expect(isLowerThird(undefined)).toBe(false)
    })

    it("uses the template of the output, then a lower third if the output has that, then the default", () => {
        expect(getStrongsTemplateId({ name: "", templateStrongs: "strongs_word", templateScripture: "low" }, templates)).toBe("strongs_word")
        expect(getStrongsTemplateId({ name: "", templateScripture: "low" }, templates, "strongs_study")).toBe("strongsLT")
        expect(getStrongsTemplateId({ name: "", templateScripture: "full" }, templates, "strongs_study")).toBe("strongs_study")
        expect(getStrongsTemplateId(null, templates)).toBe("strongs")
    })

    it("ignores deleted templates", () => {
        expect(getStrongsTemplateId({ name: "", templateStrongs: "deleted" }, templates, "deleted too")).toBe("strongs")
    })
})

describe("getRootIds", () => {
    it("finds the words it comes from", () => {
        expect(getRootIds("H2341", "probably from H2342 (חוּל); circular")).toEqual(["H2342"])
        expect(getRootIds("H29", "from H1 (אָב) and H3050 (יָהּ)")).toEqual(["H1", "H3050"])
    })

    it("ignores similar words", () => {
        expect(getRootIds("H2616", "a primitive root; (compare H2603 (חָנַן))")).toEqual([])
        expect(getRootIds("H3027", "a primitive word; in distinction from H3709 (כַּף), the closed one)")).toEqual([])
        expect(getRootIds("H3", "from the same as H24 (אָבִיב)")).toEqual([])
    })

    it("reads other ways of writing it", () => {
        expect(getRootIds("G2", "of Hebrew origin (H0175)")).toEqual(["H175"])
        expect(getRootIds("G4", "from G1 (Α) (as a negative particle) and G922 (βάρος)")).toEqual(["G922"])
    })
})
