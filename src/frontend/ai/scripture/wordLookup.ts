import { get } from "svelte/store"
import { loadJsonBible } from "../../components/drawer/bible/scripture"
import { getStrongsEntries, getStrongsValues, type StrongsEntry } from "../../components/drawer/bible/strongsDictionary"
import { getMainStrongsEntry, splitStrongsVerse, type StrongsValues } from "../../components/drawer/bible/strongsTemplates"
import { keysToID } from "../../components/helpers/array"
import { scriptures, scriptureSettings } from "../../stores"
import { findWordInVerse, getWordScore, isSameWord, splitAtWord, type FoundWord, type TaggedVerse, type WordRequest } from "./wordRequest"

type Verse = TaggedVerse & { number: number | string }
type Book = { number: number | string; name: string; chapters: { number: number | string; verses: Verse[] }[] }
type Place = { tabId: string; book: number | string; chapter: number | string; reference: string }
type Match = FoundWord & { book: Book; chapter: number | string; verse: Verse }

export interface LookedUpWord {
    key: string
    name: string // "Havilah (Chăvîylâh)"
    values: StrongsValues
    isOnScreen: boolean // in the last shown verse
    isName: boolean // "Havilah"
}

const FIRST_GREEK_BOOK = 40
const MAX_PLACES = 4

const hasNumbers = (books: Book[] | undefined) => !!books?.some((book) => book.chapters[0]?.verses.some((verse) => verse.strongs?.length))

let taggedId = ""
/** a Bible with Strong's numbers, preferably one that is used already */
async function getTaggedBible(usedIds: string[]): Promise<{ name: string; books: Book[] } | null> {
    const local = keysToID(get(scriptures)).filter((a) => !a.api && !a.collection)
    const named = local.filter((a) => /strong|interlinear/i.test(`${a.name} ${a.customName || ""}`)).map((a) => a.id)
    const used = usedIds.map((id) => get(scriptures)[id]?.collection?.versions?.[0] || id)

    for (const id of new Set([taggedId, ...named, ...used])) {
        const data = local.find((a) => a.id === id)
        if (!data) continue
        const books = (await loadJsonBible(id))?.data?.books as Book[] | undefined
        if (!books || !hasNumbers(books)) continue
        taggedId = id
        return { name: data.customName || data.name || "", books }
    }
    return null
}

const isLanguage = (ids: string, language: WordRequest["language"]) => !language || ids.split(" ").some((id) => id[0] === language)

function findInVerses(book: Book, chapter: Book["chapters"][0], verses: Verse[], request: WordRequest): Match | null {
    let best: Match | null = null
    for (const verse of verses) {
        const found = findWordInVerse(verse, request)
        if (found && isLanguage(found.ids, request.language) && found.score > (best?.score || 0)) best = { ...found, book, chapter: chapter.number, verse }
    }
    return best
}

/** where the word is used, with the original word that most often is behind it */
function findAnywhere(books: Book[], request: WordRequest): Match | null {
    const word = request.words[0]
    if (word.length < 3) return null

    const counts = new Map<string, { count: number; first: Match }>()
    for (const [i, book] of books.entries()) {
        const language = (Number(book.number) || i + 1) >= FIRST_GREEK_BOOK ? "G" : "H"
        if (request.language && request.language !== language) continue
        for (const chapter of book.chapters) {
            for (const verse of chapter.verses) {
                if (!verse.strongs || !verse.text.toLowerCase().includes(word)) continue
                const found = findWordInVerse(verse, { words: [word] })
                if (!found || found.score < 1) continue
                const existing = counts.get(found.ids)
                if (existing) existing.count++
                else counts.set(found.ids, { count: 1, first: { ...found, book, chapter: chapter.number, verse } })
            }
        }
    }
    return [...counts.values()].sort((a, b) => b.count - a.count)[0]?.first || null
}

/** finds the word in what was shown last, and what it means in the original language */
export async function lookUpWord(request: WordRequest, places: Place[], activeId: string): Promise<LookedUpWord | null> {
    const bible = await getTaggedBible([activeId, ...places.map((a) => a.tabId)])
    if (!bible) return null

    let match: Match | null = null
    let entry: StrongsEntry | null = null
    let isOnScreen = false

    for (const [i, place] of places.slice(0, MAX_PLACES).entries()) {
        const name = place.reference.replace(/\s+\d+(?::.*)?$/, "")
        const book = bible.books.find((a) => a.name === name) || bible.books.find((a) => Number(a.number) === Number(place.book))
        const chapter = book?.chapters.find((a) => Number(a.number) === Number(place.chapter))
        if (!book || !chapter) continue

        const [, start, end] = place.reference.match(/:(\d+)(?:\D+(\d+))?/) || []
        const isShown = (verse: Verse) => Number(verse.number) >= Number(start) && Number(verse.number) <= Number(end || start)
        const shown = chapter.verses.filter(isShown)

        match = findInVerses(book, chapter, shown, request)
        isOnScreen = !!match && i === 0
        if (!match && i === 0 && !request.isUnsure) {
            // "love" is "charity" in this Bible
            const translated = await findByUsage(shown, request)
            if (translated) {
                entry = translated.entry
                match = { ...translated.found, book, chapter: chapter.number, verse: translated.verse }
                isOnScreen = true
            }
        }
        // the closest verse
        const others = chapter.verses.filter((a) => !isShown(a)).sort((a, b) => Math.abs(Number(a.number) - Number(start)) - Math.abs(Number(b.number) - Number(start)))
        match = match || findInVerses(book, chapter, others, request)
        if (match) break
    }
    if (!match && (request.language || (request.isNamed && !request.isUnsure))) match = findAnywhere(bible.books, request)
    if (!match) return null

    entry = entry || getMainStrongsEntry(await getStrongsEntries(match.ids), match.word)
    if (!entry || !(entry.definition || entry.usage)) return null

    const reference = `${match.book.name} ${match.chapter}${get(scriptureSettings).referenceDivider || ":"}${match.verse.number}`
    const verse = splitStrongsVerse(...splitAtWord(match.verse, match))
    return {
        key: `${entry.id} ${reference}`,
        name: `${match.word}${entry.transliteration ? ` (${entry.transliteration})` : ""}`,
        values: getStrongsValues(entry, { word: match.word, reference, version: bible.name, verse }),
        isOnScreen,
        isName: match.isName
    }
}

async function findByUsage(verses: Verse[], request: WordRequest) {
    const word = request.words[0]
    if (word.length < 3) return null
    for (const verse of verses) {
        for (const [start, count, ids] of verse.strongs || []) {
            if (!isLanguage(ids, request.language)) continue
            const entries = await getStrongsEntries(ids)
            const entry = entries.find((a) =>
                a.usage
                    .toLowerCase()
                    .split(/[^a-z]+/)
                    .some((b) => isSameWord(word, b))
            )
            if (!entry) continue
            return { verse, entry, found: { word, ids, start, count, score: getWordScore([word], word, false), isName: false } }
        }
    }
    return null
}
