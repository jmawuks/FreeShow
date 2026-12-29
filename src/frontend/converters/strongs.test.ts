import { describe, expect, it } from "vitest"
import { getBookDivs } from "./osisBooks"
import { extractStrongs, markStrongsWords, normalizeStrongs, prepareOsisStrongs, prepareZefaniaStrongs } from "./strongs"

const verseContent = (xml: string) => xml.replace(/^<[^>]*>|<\/[^>]*>$/g, "")

describe("normalizeStrongs", () => {
    it("adds language and removes padding", () => {
        expect(normalizeStrongs("07225", "H")).toBe("H7225")
        expect(normalizeStrongs("g0026", "H")).toBe("G26")
        expect(normalizeStrongs("abc", "H")).toBe("")
        expect(normalizeStrongs("0", "H")).toBe("")
    })
})

describe("Zefania", () => {
    it("keeps text and numbers when every word is tagged", () => {
        const xml = '<VERS vnumber="1"><gr str="7225">In the beginning</gr> <gr str="430">God</gr> <gr str="853 1254">created</gr></VERS>'
        expect(extractStrongs(verseContent(prepareZefaniaStrongs(xml)), 1)).toEqual({
            text: "In the beginning God created",
            strongs: [
                [0, 3, "H7225"],
                [3, 1, "H430"],
                [4, 1, "H853 H1254"]
            ]
        })
    })

    it("supports GRAM, notes, styles and Greek", () => {
        const xml = '<VERS vnumber="16"><STYLE css="x">For <GRAM str="G2316">God</GRAM></STYLE><NOTE>a note</NOTE> so <GRAM str="25">loved</GRAM>, the</VERS>'
        expect(extractStrongs(verseContent(prepareZefaniaStrongs(xml)), 43)).toEqual({
            text: "For God so loved, the",
            strongs: [
                [1, 1, "G2316"],
                [3, 1, "G25"]
            ]
        })
    })

    it("does not change a Bible with no numbers", () => {
        const xml = '<VERS vnumber="1">In the <STYLE css="x">beginning</STYLE></VERS>'
        expect(prepareZefaniaStrongs(xml)).toBe(xml)
        expect(extractStrongs("In the beginning", 1)).toEqual({ text: "In the beginning" })
    })
})

describe("OSIS", () => {
    it("writes the divine name in capitals", () => {
        const xml = '<verse osisID="Ps.23.1"><w lemma="strong:H03068">The <divineName>Lord</divineName></w> and <divineName>Lord’s</divineName> Lord</verse>'
        expect(extractStrongs(verseContent(prepareOsisStrongs(xml)), 19).text).toBe("The LORD and LORD’s Lord")
    })

    it("finds books that are grouped by testament", () => {
        const gen = { "@osisID": "Gen", chapter: [] }
        const matt = { "@osisID": "Matt", chapter: [] }
        expect(getBookDivs([{ div: [gen] }, { div: matt }])).toEqual([gen, matt])
        expect(getBookDivs([gen, matt])).toEqual([gen, matt])
        expect(getBookDivs(gen)).toEqual([gen])
        expect(getBookDivs(undefined)).toEqual([])
    })

    it("supports separate verse start and end elements", () => {
        const xml = '<verse osisID="Gen.1.2" sID="Gen.1.2"/><w lemma="strong:H0776" morph="x">And the earth</w> <transChange type="added">was</transChange> <w lemma="strong:H8414">without form</w><note>n</note>.<verse eID="Gen.1.2"/>'
        const prepared = prepareOsisStrongs(xml)
        expect(prepared.startsWith('<verse osisID="Gen.1.2" sID="Gen.1.2">')).toBe(true)
        expect(prepared.endsWith("</verse>")).toBe(true)
        expect(extractStrongs(verseContent(prepared), 1)).toEqual({
            text: "And the earth was without form.",
            strongs: [
                [0, 3, "H776"],
                [4, 2, "H8414"]
            ]
        })
    })

    it("keeps Jesus words", () => {
        const xml = '<verse osisID="John.11.25">Jesus said, <q who="Jesus" marker=""><w lemma="strong:G1473 lemma.TR:x">I</w> <w lemma="strong:G1510">am</w></q></verse>'
        expect(extractStrongs(verseContent(prepareOsisStrongs(xml)), 43)).toEqual({
            text: 'Jesus said, <span class="wj">I am</span>',
            strongs: [
                [2, 1, "G1473"],
                [3, 1, "G1510"]
            ]
        })
    })

    it("does not change a Bible with no numbers", () => {
        const xml = '<verse osisID="Gen.1.1" sID="a"/>In the beginning<verse eID="a"/>'
        expect(prepareOsisStrongs(xml)).toBe(xml)
    })
})

describe("markStrongsWords", () => {
    it("marks the right words between other elements", () => {
        const html = 'Jesus said, <span class="wj">I am</span>'
        expect(markStrongsWords(html, [[3, 1, "G1510"]])).toBe('Jesus said, <span class="wj">I <span class="strongs" data-strongs="G1510">am</span></span>')
    })

    it("can start in the middle of a verse", () => {
        expect(markStrongsWords("God created", [[3, 1, "H430"]], 3)).toBe('<span class="strongs" data-strongs="H430">God</span> created')
    })

    it("combines numbers for the same word", () => {
        const { text, strongs } = extractStrongs(verseContent(prepareZefaniaStrongs('<VERS vnumber="1"><gr str="1">with</gr><gr str="2">in</gr></VERS>')), 1)
        expect(text).toBe("within")
        expect(markStrongsWords(text, strongs)).toBe('<span class="strongs" data-strongs="H1 H2">within</span>')
    })
})
