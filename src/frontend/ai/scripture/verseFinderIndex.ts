import { get } from "svelte/store"
import { Main } from "../../../types/IPC/Main"
import { keysToID } from "../../components/helpers/array"
import { requestMain } from "../../IPC/main"
import { scriptures } from "../../stores"
import { VerseFinder, type FinderBible } from "./verseFinder"
import { getIndexKey, loadStoredIndex, storeIndex } from "./verseFinderStorage"

// different kinds of wording first, more than these does not find more
const ENGLISH_BIBLES = ["KJV", "NIV", "NLT", "EASY", "MSG", "NKJV", "AMP", "GNT", "ESV", "CSB", "NET", "NASB", "BBE", "BSB", "WEB", "HCSB", "ASV", "NRSV", "RSV", "TPT"]
const MAX_BIBLES = 8

export function getFinderBibleIds(): string[] {
    const local = keysToID(get(scriptures)).filter((a) => !a.api && !a.collection)
    const ids = ENGLISH_BIBLES.map((name) => local.find((a) => [a.name, a.customName].some((b) => b?.toUpperCase().trim() === name || b?.includes(`(${name})`)))?.id)
    return ids.filter((a): a is string => !!a).slice(0, MAX_BIBLES)
}

let finder: VerseFinder | null = null
let isLoading = false

/** returns null until it is ready */
export function getVerseFinder(): VerseFinder | null {
    if (!finder && !isLoading) load()
    return finder
}

const nextFrame = () => new Promise((resolve) => setTimeout(resolve, 0))

async function load() {
    const ids = getFinderBibleIds()
    if (!ids.length) return
    isLoading = true

    try {
        const startTime = performance.now()
        const key = getIndexKey(ids.map((id) => ({ id, name: get(scriptures)[id]?.name || "" })))
        const stored = await loadStoredIndex(key)
        if (stored) {
            finder = VerseFinder.fromIndex(stored)
            console.info(`Verse finder ready: stored, in ${Math.round(performance.now() - startTime)}ms`)
            return
        }

        const newFinder = new VerseFinder()
        let count = 0
        for (const id of ids) {
            // not kept in memory, only the words are needed
            const response = await requestMain(Main.BIBLE, { name: get(scriptures)[id]?.name || "", id })
            const books = (response?.content?.[1] as FinderBible | undefined)?.books
            // the first one decides the book names and verses
            if (!books?.length || (count === 0 && books.length < 66)) continue

            let lastPause = performance.now()
            for (let i = 0; i < books.length; i++) {
                for (const chapter of books[i].chapters) {
                    newFinder.addBook({ name: books[i].name, chapters: [chapter] }, Number(books[i].number) || i + 1, count === 0)
                    // slides should not wait for this
                    if (performance.now() - lastPause > 8) {
                        await nextFrame()
                        lastPause = performance.now()
                    }
                }
            }
            count++
        }
        if (!count) return

        const index = newFinder.finish(count)
        finder = newFinder
        // try again the next time if a Bible could not be read
        if (index && count === ids.length) storeIndex(key, index)
        console.info(`Verse finder ready: ${count} Bibles in ${Math.round(performance.now() - startTime)}ms`)
    } catch (err) {
        console.error("Could not load the verse finder:", err)
    } finally {
        isLoading = false
    }
}
