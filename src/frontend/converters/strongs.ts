// Strong's numbers in imported Bibles
// They are stored next to the verse text, so everything that uses the text can stay unaware of them.

/** first word index, word count, Strong's numbers separated by space (e.g. "H853 H1254") */
export type StrongsTag = [number, number, string]
export type StrongsVerse = { strongs?: StrongsTag[] }

// private use characters, these are not affected by the XML parsing
const WORD_START = "\uE000"
const WORD_CODES = "\uE001"
const WORD_END = "\uE002"
const JESUS_START = "\uE003"
const JESUS_END = "\uE004"

const FIRST_GREEK_BOOK = 40
const getLanguagePrefix = (bookNumber: number) => (bookNumber >= FIRST_GREEK_BOOK ? "G" : "H")

/** "07225" -> "H7225" (the book decides the language if missing) */
export function normalizeStrongs(value: string, defaultPrefix = "") {
    const match = value.trim().match(/^([HG])?0*(\d+)[a-z]?$/i)
    if (!match || match[2] === "0") return ""
    const prefix = match[1]?.toUpperCase() || defaultPrefix
    return prefix ? prefix + match[2] : ""
}

const getAttribute = (attributes: string, name: string) =>
    attributes
        .match(new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, "i"))
        ?.slice(1)
        .find((a) => a !== undefined) || ""

/** replaces tagged words with markers, as words in their own elements would be lost when converting to JSON */
function markWords(xml: string, tagName: string, getCodes: (attributes: string) => string[]) {
    // words with no text are not translated
    xml = xml.replace(new RegExp(`<${tagName}\\b[^>]*/>`, "gi"), "")

    // innermost first
    const word = new RegExp(`<${tagName}(\\s[^>]*)?>((?:(?!<${tagName}[\\s>])[\\s\\S])*?)</${tagName}>`, "gi")
    let previous = ""
    while (previous !== xml) {
        previous = xml
        xml = xml.replace(word, (_match, attributes: string | undefined, text: string) => {
            const codes = getCodes(attributes || "")
            return codes.length && text.trim() ? WORD_START + text + WORD_CODES + codes.join(" ") + WORD_END : text
        })
    }
    return xml
}

const unwrap = (xml: string, tagNames: string) => xml.replace(new RegExp(`</?(?:${tagNames})\\b[^>]*>`, "gi"), "")

/** returns the XML unchanged if there are no Strong's numbers */
export function prepareZefaniaStrongs(xml: string) {
    if (!/<(?:gr|gram)\s[^>]*\bstr\s*=/i.test(xml)) return xml

    xml = xml.replace(/<note\b[^>]*\/>|<note\b[\s\S]*?<\/note>/gi, "").replace(/<br\b[^>]*\/?>/gi, " ")
    xml = markWords(xml, "gr(?:am)?", (attributes) =>
        getAttribute(attributes, "str")
            .split(/[\s,;|]+/)
            .filter(Boolean)
    )
    return unwrap(xml, "style")
}

/** returns the XML unchanged if there are no Strong's numbers */
export function prepareOsisStrongs(xml: string) {
    if (!/<w\s[^>]*strongs?:/i.test(xml)) return xml

    xml = xml.replace(/<!--[\s\S]*?-->/g, "").replace(/<(note|title)\b[^>]*\/>|<(note|title)\b[\s\S]*?<\/\2>/gi, "")
    xml = markWords(xml, "w", (attributes) => [...getAttribute(attributes, "lemma").matchAll(/strongs?:\s*([HG]?\d+)/gi)].map((a) => a[1]))

    // Jesus words, either around the text or as separate start & end elements
    xml = xml.replace(/<q\b[^>]*\beID=[^>]*\/>/gi, JESUS_END).replace(/<q\b(?=[^>]*\bsID=)([^>]*)\/>/gi, (_match, attributes) => (/who="Jesus"/i.test(attributes) ? JESUS_START : ""))
    xml = xml.replace(/<q\b(?=[^>]*who="Jesus")[^>]*>([\s\S]*?)<\/q>/gi, JESUS_START + "$1" + JESUS_END)

    // "the LORD" is printed in capitals, to tell it apart from "the Lord"
    xml = xml.replace(/(<divineName\b[^>]*>)([\s\S]*?)(?=<\/divineName>)/gi, (_match, tag, name) => tag + name.replace(/(<[^>]*>)|\b(?!s\b)\p{L}+/gu, (part: string, element?: string) => element || part.toUpperCase()))

    // elements that can be inside a verse, or start in one verse and end in another
    xml = unwrap(xml, "q|p|l|lg|lb|seg|hi|foreign|inscription|divineName|transChange|milestone|name|abbr|rdg|w")

    // verses & chapters can also be separate start & end elements
    return xml.replace(/<(verse|chapter)\b(?=[^>]*\bsID=)([^>]*)\/>/gi, "<$1$2>").replace(/<(verse|chapter)\b(?=[^>]*\beID=)[^>]*\/>/gi, "</$1>")
}

/** takes the markers out of the verse text */
export function extractStrongs(markedText: string, bookNumber: number): { text: string } & StrongsVerse {
    if (!/[\uE000-\uE004]/.test(markedText)) return { text: markedText }

    const prefix = getLanguagePrefix(bookNumber)
    const strongs: StrongsTag[] = []
    const starts: number[] = []
    let text = ""
    let jesusOpen = false

    const setJesus = (open: boolean) => {
        if (open === jesusOpen) return
        jesusOpen = open
        text += open ? '<span class="wj">' : "</span>"
    }

    const parts = markedText.replace(/\s+/g, " ").split(/([\uE000\uE002-\uE004]|\uE001[^\uE002]*)/)
    parts.forEach((part) => {
        if (part === WORD_START) starts.push(text.length)
        else if (part[0] === WORD_CODES) {
            const start = starts.pop()
            if (start === undefined) return

            const words = getPlainText(text.slice(start)).trim()
            const codes = part
                .slice(1)
                .split(" ")
                .map((code) => normalizeStrongs(code, prefix))
                .filter(Boolean)
            if (!words || !codes.length) return

            const before = getPlainText(text.slice(0, start))
            const startsNewWord = !before || /\s$/.test(before) || /^\s/.test(getPlainText(text.slice(start)))
            const index = countWords(before) - (startsNewWord ? 0 : 1)
            strongs.push([index, countWords(words), [...new Set(codes)].join(" ")])
        } else if (part === JESUS_START) setJesus(true)
        else if (part === JESUS_END) setJesus(false)
        else if (part !== WORD_END) text += part
    })
    // the quote can continue in the next verse
    setJesus(false)

    // keep word indexes correct
    const leadingSpace = text.length - text.trimStart().length
    text = text.slice(leadingSpace).trimEnd()

    return strongs.length ? { text, strongs } : { text }
}

const getPlainText = (html: string) => html.replace(/<[^>]*>/g, "")
export const countWords = (html: string) => getPlainText(html).split(/\s+/).filter(Boolean).length

/** adds an element around each tagged word */
export function markStrongsWords(html: string, strongs: StrongsTag[] | undefined, firstWordIndex = 0) {
    if (!strongs?.length) return html

    const codes = new Map<number, string>()
    strongs.forEach(([start, count, value]) => {
        for (let i = start; i < start + count; i++) codes.set(i, codes.has(i) ? `${codes.get(i)} ${value}` : value)
    })

    let index = firstWordIndex - 1
    let insideWord = false
    return html
        .split(/(<[^>]*>|\s+)/)
        .map((part) => {
            if (!part || part[0] === "<") return part
            if (!part.trim()) {
                insideWord = false
                return part
            }

            if (!insideWord) index++
            insideWord = true
            const value = codes.get(index)
            return value ? `<span class="strongs" data-strongs="${value}">${part}</span>` : part
        })
        .join("")
}
