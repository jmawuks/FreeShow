import type { Item, Line, Template } from "../../../../types/Show"
import type { Styles } from "../../../../types/Settings"

// Templates for presenting a word definition. Any template with a {strongs_} value can be used.

export type StrongsValues = { [key: string]: string }

// example values are displayed when choosing a value in the template editor
export const strongsExampleValues: StrongsValues = {
    strongs_word: "ἀγάπη",
    strongs_transliteration: "agápē",
    strongs_pronunciation: "ag-ah'-pay",
    strongs_definition: "love, i.e. affection or benevolence",
    strongs_usage: "charity, dear, love",
    strongs_origin: "from G25 (ἀγαπάω)",
    strongs_root: "ἀγαπάω agapáō: to love (in a social or moral sense)",
    strongs_number: "G26",
    strongs_language: "Greek",
    strongs_translated: "love", // the word in the verse
    strongs_reference: "1 John 4:8",
    strongs_name: "King James Version",
    strongs_verse: "God is love.",
    // the verse in three parts, so the word can have another style
    strongs_verse_before: "God is ",
    strongs_verse_word: "love",
    strongs_verse_after: "."
}

const VALUE_REGEX = /\{(strongs_[a-z_]+)\}/g

export function hasStrongsValues(values: { [key: string]: any } | undefined | null): values is StrongsValues {
    return !!values && Object.keys(values).some((key) => key.startsWith("strongs_"))
}

export function isStrongsTemplate(template: { items?: Item[] } | undefined | null) {
    return !!template?.items?.some((item) => item?.lines?.some((line) => line?.text?.some((text) => text?.value?.includes("{strongs_"))))
}

/** replace the values, parts where all the values are empty are removed (including any label in the same line) */
export function fillStrongsItems(items: Item[], values: StrongsValues): Item[] {
    const filled: Item[] = []

    items.forEach((templateItem) => {
        if (!templateItem) return
        const item: Item = JSON.parse(JSON.stringify(templateItem))
        delete item.autoFontSize

        let hadValues = false
        if (item.lines) item.lines = item.lines.map(fillLine).filter((line): line is Line => !!line)
        if (!hadValues || item.lines?.length) filled.push(item)

        function fillLine(line: Line) {
            let lineHasValues = false
            let lineHasContent = false

            const text = (line.text || []).filter((part) => {
                const ids = [...(part.value || "").matchAll(VALUE_REGEX)].map((match) => match[1])
                if (!ids.length) return true

                lineHasValues = hadValues = true
                if (!ids.some((id) => values[id])) return false

                lineHasContent = true
                part.value = part.value.replace(VALUE_REGEX, (_, id: string) => values[id] || "")
                return true
            })

            return lineHasValues && !lineHasContent ? null : { ...line, text }
        }
    })

    return filled
}

/** keep spaces and punctuation around the word out of it, so only the word is highlighted */
export function splitStrongsVerse(before: string, word: string, after: string) {
    const clean = (value: string) => value.replace(/\s+/g, " ")
    const [, start, middle, end] = word.match(/^([^\p{L}\p{N}]*)(.*?)([^\p{L}\p{N}]*)$/su) || ["", "", word, ""]
    // "~" is displayed when the verse is split
    return { before: clean(before + start).replace(/^[\s~]+/, ""), word: clean(middle), after: clean(end + after).trimEnd() }
}

const MAX_ROOTS = 2
// a primitive word has no root, and what is mentioned after these is only a similar word
const NO_ROOT_REGEX = /\b(?:compare|primitive|distin\w+|akin|identical|in the sense)\b/i
// "from the same as H24" shares the root, it is not from that word
const SHARED_ROOT_REGEX = /\b(?:same(?: \w+)? as|corresponding to(?: that of)?|(?:base|root|alternate) of)(?: the)? [HG]\d+/gi
const NEGATIVE_PARTICLE = "G1"
/** "probably from H2342 (חוּל); circular" -> H2342 */
export function getRootIds(id: string, derivation: string): string[] {
    const text = derivation.split(NO_ROOT_REGEX)[0].replace(SHARED_ROOT_REGEX, "")
    const ids = [...text.matchAll(/\b([HG])0*(\d+)\b/g)].map((a) => a[1] + a[2])
    return [...new Set(ids)].filter((a) => a !== id && a !== NEGATIVE_PARTICLE).slice(0, MAX_ROOTS)
}

// the article "the", and a word that only marks the object of a verb
const MINOR_WORDS = ["G3588", "H853"]

/** many original words can be behind a word, find the one it most likely is about */
export function getMainStrongsEntry<T extends { id: string; definition: string; usage: string }>(entries: T[], word: string): T | null {
    const available = entries.filter((a) => a.definition || a.usage)
    const major = available.filter((a) => !MINOR_WORDS.includes(a.id))

    // "loved" is found in "(be-)love(-ed)"
    const start = word.toLowerCase().slice(0, Math.max(3, word.length - 2))
    const translated = start ? major.find((a) => a.usage.toLowerCase().includes(start)) : null
    return translated || major[0] || available[0] || null
}

/** all text is in the lower half, like when it's placed over a camera */
export function isLowerThird(template: { items?: Item[] } | undefined | null) {
    const textItems = template?.items?.filter((item) => (item?.type || "text") === "text") || []
    return !!textItems.length && textItems.every((item) => Number(item.style?.match(/(?:^|;)\s*top:\s*(-?[\d.]+)px/)?.[1] || 0) >= 540)
}

/** the template to use in an output with this style */
export function getStrongsTemplateId(style: Styles | undefined | null, templates: { [id: string]: Template }, defaultId = "") {
    const exists = (id: string | undefined): id is string => !!id && isStrongsTemplate(templates[id] || defaultStrongsTemplates[id])
    if (exists(style?.templateStrongs)) return style!.templateStrongs!

    // don't cover the output if everything else is a lower third
    const styleTemplate = templates[style?.templateScripture || ""] || templates[style?.template || ""]
    if (isLowerThird(styleTemplate)) return "strongsLT"

    return exists(defaultId) ? defaultId : "strongs"
}

export const getStrongsTemplate = (id: string, templates: { [id: string]: Template }) => templates[id] || defaultStrongsTemplates[id]

// DEFAULT TEMPLATES

const ACCENT = "#ffd27a"
const FADED = "rgb(255 255 255 / 0.7)"
const BOX = "background-color: rgb(255 255 255 / 0.08);border-radius: 20px;"
// readable on top of any background, can be removed to only see the background
const BACKDROP = "background-color: rgb(16 17 24 / 0.92);"
const DARK_BOX = "background-color: rgb(0 0 0 / 0.8);border-radius: 20px;"
// has all the letters and accents of both Greek and Hebrew
const ORIGINAL_FONT = "font-family: 'Times New Roman';"

const line = (align: "left" | "center" | "right", ...text: [string, string][]): Line => ({ align: `text-align: ${align};`, text: text.map(([value, style]) => ({ value, style })) })
const box = (top: number, left: number, width: number, height: number, style: string): Item => ({ type: "text", style: `top: ${top}px;left: ${left}px;width: ${width}px;height: ${height}px;${style}`, align: "", lines: [{ align: "", text: [{ value: "\u00a0", style: "" }] }] })
// auto size gives all text in an item the same size, so each size has its own item
const text = (top: number, left: number, width: number, height: number, content: Line, align = "center"): Item => ({ type: "text", style: `top: ${top}px;left: ${left}px;width: ${width}px;height: ${height}px;`, align: `align-items: ${align};`, lines: [content], auto: true, textFit: "shrinkToFit" })

const original = (size: number) => line("center", ["{strongs_word}", `font-size: ${size}px;color: ${ACCENT};${ORIGINAL_FONT}`])
const transliteration = (size: number) => line("center", ["{strongs_transliteration}", `font-size: ${size}px;font-style: italic;`])
const number = (size: number) => line("center", ["{strongs_language} ", `font-size: ${size}px;color: ${FADED};`], ["{strongs_number}", `font-size: ${size}px;color: ${FADED};`])
const definition = (size: number, align: "left" | "center" = "left") => line(align, ["{strongs_definition}", `font-size: ${size}px;`])

// the names are translated when added
export const defaultStrongsTemplates: { [id: string]: Template } = {
    // the verse with the word highlighted, and what it means
    strongs: {
        isDefault: true,
        name: "scripture.strongs_template_verse",
        color: ACCENT,
        category: "scripture",
        items: [
            box(0, 0, 1920, 1080, BACKDROP),
            box(540, 100, 600, 460, BOX),
            box(540, 730, 1090, 460, BOX),
            text(60, 100, 1720, 360, line("center", ["{strongs_verse_before}", "font-size: 72px;"], ["{strongs_verse_word}", `font-size: 72px;font-weight: bold;color: ${ACCENT};`], ["{strongs_verse_after}", "font-size: 72px;"])),
            text(430, 100, 1720, 70, line("center", ["{strongs_reference}", `font-size: 42px;color: ${FADED};`])),
            text(560, 120, 560, 230, original(170)),
            text(800, 120, 560, 90, transliteration(64)),
            text(900, 120, 560, 60, number(36)),
            text(570, 780, 990, 400, definition(76))
        ]
    },
    // just the word and its definition
    strongs_word: {
        isDefault: true,
        name: "scripture.strongs_template_word",
        color: ACCENT,
        category: "scripture",
        items: [box(0, 0, 1920, 1080, BACKDROP), text(80, 100, 1720, 400, original(300)), text(490, 100, 1720, 110, line("center", ["{strongs_transliteration}", "font-size: 72px;font-style: italic;"], ["  ({strongs_pronunciation})", `font-size: 72px;color: ${FADED};`])), text(640, 200, 1520, 280, definition(80, "center")), text(960, 100, 1720, 65, line("center", ["{strongs_reference}  ·  ", `font-size: 38px;color: ${FADED};`], ["{strongs_number}", `font-size: 38px;color: ${FADED};`]))]
    },
    // everything about the word, to teach from
    strongs_study: {
        isDefault: true,
        name: "scripture.strongs_template_study",
        color: ACCENT,
        category: "scripture",
        items: [
            box(0, 0, 1920, 1080, BACKDROP),
            box(60, 60, 640, 960, BOX),
            text(210, 90, 580, 280, original(190)),
            text(510, 90, 580, 110, transliteration(76)),
            text(630, 90, 580, 70, line("center", ["{strongs_pronunciation}", `font-size: 48px;color: ${FADED};`])),
            text(900, 90, 580, 70, number(40)),
            text(60, 760, 1100, 100, line("left", ["“{strongs_translated}”", `font-size: 60px;font-weight: bold;color: ${ACCENT};`], ["  {strongs_reference}", `font-size: 60px;color: ${FADED};`])),
            text(180, 760, 1100, 470, definition(80), "flex-start"),
            text(680, 760, 1100, 220, line("left", ["KJV  ", `font-size: 48px;font-weight: bold;color: ${ACCENT};`], ["{strongs_usage}", "font-size: 48px;"]), "flex-end"),
            text(920, 760, 1100, 100, line("left", ["{strongs_origin}", `font-size: 40px;color: ${FADED};`]), "flex-end")
        ]
    },
    // over a camera
    strongsLT: {
        isDefault: true,
        name: "scripture.strongs_template_lower",
        color: ACCENT,
        category: "scripture",
        items: [box(780, 60, 520, 240, DARK_BOX), box(780, 600, 1260, 240, DARK_BOX), text(790, 80, 480, 140, original(110)), text(930, 80, 480, 70, transliteration(48)), text(790, 635, 1190, 60, line("left", ["{strongs_translated}", `font-size: 38px;font-weight: bold;color: ${ACCENT};`], ["  {strongs_reference}", `font-size: 38px;color: ${FADED};`])), text(855, 635, 1190, 150, definition(58))]
    }
}
