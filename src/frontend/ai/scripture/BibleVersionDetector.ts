import { get } from "svelte/store"
import type { MatchResult } from "../../../types/ai/Ai"
import { keysToID } from "../../components/helpers/array"
import { drawerTabsData, scriptures } from "../../stores"
import { getShortBibleName } from "../../components/drawer/bible/scripture"
import { similarity } from "../../converters/txt"

interface Candidate {
    id: string
    name: string
    alias: string
    normalized: string
    isShort: boolean
    isWord: boolean
    regex: RegExp
}

// names that are also said without meaning a Bible: "it is easy", "net worth"
const ORDINARY_WORDS = ["easy", "message", "net", "web", "voice", "living", "amp", "word", "new", "good news", "bible", "literal", "clear", "basic", "simple", "standard"]
const BIBLE_WORDS = "(?:version|bible|translation)"

export async function detectBibleVersion(textChunk: string, isCancelled?: () => boolean): Promise<MatchResult | null> {
    if (!textChunk || isCancelled?.()) return null

    const scripturesList = keysToID(get(scriptures)).filter((a) => !a.api && !a.collection)
    if (!scripturesList.length) return null

    // 1. Build and sort candidate match list
    const candidates = getCandidates(scripturesList)

    const chunkWords = textChunk.split(/\s+/).map(normalizeAlphaNum).filter(Boolean)
    const activeSubTab = get(drawerTabsData)?.scripture?.activeSubTab
    const activeBibleId = (activeSubTab && get(scriptures)[activeSubTab]?.collection?.versions?.[0]) || activeSubTab

    // 2. Evaluate candidates against input chunk
    for (const candidate of candidates) {
        if (isCancelled?.()) return null

        // Check exact regex first, then fall back to fuzzy matching
        const isMatch = candidate.regex.test(textChunk) || (!candidate.isWord && isFuzzyMatch(chunkWords, candidate.normalized))

        if (isMatch) {
            if (candidate.id === activeBibleId) return null

            const scriptureData = get(scriptures)[candidate.id]
            const displayName = scriptureData?.customName || scriptureData?.name || candidate.name

            return {
                type: "scripture_version",
                content: displayName,
                confidence: candidate.isShort ? 85 : 95,
                scriptureTranslation: candidate.id,
                scriptureIsNewTranslation: true
            }
        }
    }

    return null
}

/// HELPERS ///

const normalizeAlphaNum = (str: string) => str.toLowerCase().replace(/[^a-z0-9]/g, "")

const splitCompound = (str: string): string =>
    str
        .replace(/([a-z])([A-Z])|([A-Z]+)([A-Z][a-z])|([a-zA-Z])(\d)|(\d)([a-zA-Z])/g, "$1$3$5$7 $2$4$6$8")
        .replace(/[_\-.]+/g, " ")
        .replace(/\s+/g, " ")
        .trim()

let cachedFor = ""
let cachedCandidates: Candidate[] = []
function getCandidates(scripturesList: any[]): Candidate[] {
    const key = scripturesList.map((a) => `${a.id}${a.name}${a.customName || ""}`).join()
    if (key !== cachedFor) {
        cachedFor = key
        cachedCandidates = scripturesList.flatMap(buildCandidates).sort((a, b) => b.alias.length - a.alias.length)
    }
    return cachedCandidates
}

function buildCandidates(scripture: any): Candidate[] {
    const candidates: Candidate[] = []
    const addedAliases = new Set<string>()

    const addAlias = (alias?: string, isShort = false) => {
        if (!alias) return
        const clean = alias.trim()
        const key = clean.toLowerCase()
        if (clean.length < 2 || addedAliases.has(key)) return

        addedAliases.add(key)
        // two letters are easily heard in something else
        const isWord = clean.length < 3 || ORDINARY_WORDS.includes(key)
        const pattern = clean
            .split(/\s+/)
            .map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
            .join("\\s*")
        candidates.push({
            id: scripture.id,
            name: scripture.customName || scripture.name,
            alias: clean,
            normalized: normalizeAlphaNum(clean),
            isShort,
            isWord,
            regex: new RegExp(`\\b${pattern}${isWord ? `\\s+${BIBLE_WORDS}` : ""}\\b`, "i")
        })
    }

    // a generated ID can contain words: "91bad4f7d01"
    const id = /\d/.test(scripture.id) ? "" : scripture.id
    const rawNames = [scripture.name, scripture.customName, id].filter(Boolean) as string[]

    for (const raw of rawNames) {
        addAlias(raw)

        const spaced = splitCompound(raw)
        if (spaced !== raw) addAlias(spaced)

        for (const name of [raw, spaced]) {
            const shortName = getShortBibleName(name)
            if (shortName && shortName.length >= 2) addAlias(shortName, true)
        }

        const parenMatch = raw.match(/\(([^)]+)\)/)?.[1]?.trim()
        if (parenMatch && parenMatch.length >= 2) {
            addAlias(parenMatch, parenMatch.length <= 5)
            const shortInside = getShortBibleName(parenMatch)
            if (shortInside && shortInside.length >= 2) addAlias(shortInside, true)
        }
    }

    return candidates
}

function isFuzzyMatch(words: string[], candidate: string, threshold = 0.82): boolean {
    if (candidate.length < 4) return false

    // only whole words, "see as your" is not "EASY"
    const maxDifference = Math.ceil(candidate.length * (1 - threshold))
    for (let i = 0; i < words.length; i++) {
        let joined = ""
        for (let j = i; j < words.length && joined.length <= candidate.length + maxDifference; j++) {
            joined += words[j]
            if (Math.abs(joined.length - candidate.length) > maxDifference) continue
            if (joined === candidate || similarity(joined, candidate) >= threshold) return true
        }
    }

    return false
}
