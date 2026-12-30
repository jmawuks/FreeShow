// Notices when a speaker asks what a word means in the original language,
// e.g. "take the meaning of Havilah" or "what is the Hebrew word for grace".

import { countWords, type StrongsTag } from "../../converters/strongs"

export interface WordRequest {
    start: number // index of the first word of the request
    words: string[] // what is said after it, the first one is most likely the word
    language?: "H" | "G"
    isNamed?: boolean // clearly about a word in the original language
    isUnsure?: boolean // might only be mentioned
}

export type TaggedVerse = { text: string; strongs?: StrongsTag[] }
export interface FoundWord {
    word: string
    ids: string // "H853 H1254"
    start: number // index of the first word in the verse
    count: number
    score: number
    isName: boolean
}

const LANGUAGE = "(?:hebrew|hebraic|greek|aramaic|original(?: language| text)?)"
const DICTIONARY = "(?:strong's|strongs|strong's concordance|strongs concordance|concordance|lexicon|interlinear)"
const ASK = "(?:give|show|tell|get|read|bring up|pull up|put up|take|check|see|find|look at|look up|look for|search|search for|open|go to|let's have|want|need)(?: for)?(?: me| us)?(?: up)?"
const MEANING = "(?:meanings?|definitions?|translation|understanding|root(?: word)?|roots)"
const WORD = "(?:(?:the|that|this) )?(?:(?:word|name|term) )?"

// all of them end with a space
const PATTERNS: { regex: string; isUnsure?: boolean }[] = [
    // "take the meaning of Havilah", "give me the Hebrew meaning of the word grace"
    { regex: `${ASK} (?:what is )?(?:the |its )?(?:${LANGUAGE} )?${MEANING} (?:of|for|behind) ${WORD}` },
    { regex: `what(?:'s| is| was) (?:the )?(?:${LANGUAGE} )?${MEANING} (?:of|for|behind) ${WORD}` },
    // "what is the Greek word for love", "give me the Hebrew for peace"
    { regex: `(?:${ASK}|what(?:'s| is| was)) (?:the )?${LANGUAGE} (?:(?:word|name|term) )?(?:for|of|behind) ${WORD}` },
    // "what does Havilah mean", the end is checked below
    { regex: `what (?:does|do|did) ${WORD}(?=(?:[a-z']+ ){1,4}(?:means?|stands? for)\\b)` },
    // "what is grace in Hebrew", "look up grace in the Strong's"
    { regex: `(?:what(?:'s| is| was)|${ASK}) ${WORD}(?=(?:[a-z']+ ){1,4}(?:in|from) (?:the )?(?:${LANGUAGE}|${DICTIONARY})\\b)` },
    // "the word grace in the Greek"
    { regex: `the (?:word|name) (?=(?:[a-z']+ ){1,3}(?:in|from) (?:the )?(?:${LANGUAGE}|${DICTIONARY})\\b)`, isUnsure: true },
    // "before I show you the Hebraic understanding of the earth", "in Hebrew the word earth means"
    { regex: `(?:${LANGUAGE}|the) ${MEANING} (?:of|for|behind) ${WORD}`, isUnsure: true },
    { regex: `(?:the )?${LANGUAGE} (?:word|name|term) (?:for|of|behind) ${WORD}`, isUnsure: true },
    { regex: `in (?:the )?${LANGUAGE}(?: language)? the (?:word|name) `, isUnsure: true }
]
const COMPILED = PATTERNS.map((a) => ({ ...a, regex: new RegExp(`\\b(?:${a.regex})`, "g") }))

const END_REGEX = /^(?:means?|stands?|in|from|is|was|and|so|because|for|to|according)$/
// "what does it mean", "the meaning of this"
const NOT_A_WORD = /^(?:it|its|this|that|these|those|they|them|he|she|him|her|his|you|your|yours|we|our|us|i|me|my|all|everything|something|anything|what|which|who|there|here|verse|verses|chapter|scripture|scriptures|passage|bible|one|a|an|the|of|be|being|am|are|were|been|do|does|did|not|no|so|then|now|okay|please|will|shall|have|has|had|with|on|at|by|as|if|but|or|when|where|also|very|just)$/
const FILLER = /^(?:a|an|the|of|word|name|term|please|this|that)$/
const MAX_WORDS = 4

const clean = (word: string) =>
    word
        .toLowerCase()
        .replace(/[’`]/g, "'")
        .replace(/[^\p{L}\p{N}']/gu, "")

/** the last request in the spoken words, or null */
export function findWordRequest(words: string[], fromIndex = 0): WordRequest | null {
    const cleaned = words.map(clean)
    const text = cleaned.join(" ") + " "
    const wordAt = (position: number) => text.slice(0, position).split(" ").length - 1

    let found: { start: number; end: number; isUnsure: boolean; text: string } | null = null
    for (const { regex, isUnsure } of COMPILED) {
        for (const match of text.matchAll(regex)) {
            const start = wordAt(match.index ?? 0)
            const end = wordAt((match.index ?? 0) + match[0].trimEnd().length) + 1
            if (start < fromIndex) continue
            // "what is the Hebrew meaning of", is the same request as "the Hebrew meaning of"
            const isLater = !found || (start >= found.end && end > found.end)
            const isBetter = !!found && found.isUnsure && !isUnsure && end >= found.end
            if (isLater || isBetter) found = { start, end, isUnsure: !!isUnsure, text: match[0] }
        }
    }
    if (!found) return null

    let from = found.end
    while (FILLER.test(cleaned[from] || "")) from++
    const following: string[] = []
    for (let i = from; i < words.length && following.length < MAX_WORDS; i++) {
        if (END_REGEX.test(cleaned[i])) break
        if (cleaned[i]) following.push(cleaned[i])
        // the sentence has ended
        if (/[.?!,;:]$/.test(words[i])) break
    }
    if (!following.length || NOT_A_WORD.test(following[0])) return null

    // "...in the Greek" can come after the word
    const around = cleaned.slice(found.start, from + following.length + 4).join(" ")
    const language = /\bgreek\b/.test(around) ? "G" : /\b(?:hebrew|hebraic|aramaic)\b/.test(around) ? "H" : undefined
    const isNamed = !!language || new RegExp(`\\b(?:original|${DICTIONARY}|the (?:word|name|term))\\b`).test(around)

    return { start: found.start, words: following, ...(language ? { language } : {}), ...(isNamed ? { isNamed } : {}), ...(found.isUnsure ? { isUnsure: true } : {}) }
}

// FIND IN VERSE

const MIN_NAME_SIMILARITY = 0.72
// often mentioned without asking about the word
const DIVINE_NAME = /^(?:god|lord|jesus|christ|spirit|ghost|father|son|jehovah)(?:'s)?$/
const ENDINGS = /(?:'s|s'|eth|est|ing|ed|es|s|e)$/

const getStem = (word: string) => {
    const stem = word.replace(ENDINGS, "")
    return stem.length >= 3 ? stem.replace(/(.)\1$/, "$1") : word
}

/** names are rarely recognised with the right spelling: "Havilla", "Avila" */
const getSound = (name: string) =>
    name
        .replace(/ph/g, "f")
        .replace(/[ck]h?|q/g, "k")
        .replace(/y/g, "i")
        .replace(/z/g, "s")
        .replace(/h/g, "")
        .replace(/(.)\1+/g, "$1")

function getSimilarity(a: string, b: string) {
    let previous = Array.from({ length: b.length + 1 }, (_, i) => i)
    for (let i = 1; i <= a.length; i++) {
        const row = [i]
        for (let j = 1; j <= b.length; j++) row[j] = Math.min(previous[j] + 1, row[j - 1] + 1, previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
        previous = row
    }
    return 1 - previous[b.length] / Math.max(a.length, b.length, 1)
}

export const isSameWord = (a: string, b: string) => a === b || (a.length > 2 && b.length > 2 && getStem(a) === getStem(b))

/** 1 = same word, 0 = another word */
export function getWordScore(spoken: string[], word: string, isName: boolean): number {
    const target = clean(word)
    if (!target || !spoken.length) return 0
    if (spoken[0] === target) return 1
    if (isSameWord(spoken[0], target)) return 0.95
    if (!isName || target.length < 4) return 0

    // a name can be heard as several words: "have ila"
    const sounds = [1, 2, 3].filter((count) => count <= spoken.length).map((count) => getSound(spoken.slice(0, count).join("")))
    const best = Math.max(...sounds.map((sound) => (sound.length < 3 ? 0 : getSimilarity(sound, getSound(target)))))
    return best >= MIN_NAME_SIMILARITY ? best * 0.9 : 0
}

/** the word in a verse with Strong's numbers */
export function findWordInVerse(verse: TaggedVerse, request: Pick<WordRequest, "words">): FoundWord | null {
    const words = verse.text
        .replace(/<[^>]*>/g, "")
        .split(/\s+/)
        .filter(Boolean)
    let best: FoundWord | null = null
    verse.strongs?.forEach(([start, count, ids]) => {
        for (let i = start; i < start + count && i < words.length; i++) {
            const isName = /^[^\p{L}]*\p{Lu}/u.test(words[i]) && i > 0 && !/[.?!]["”']?$/.test(words[i - 1])
            const score = getWordScore(request.words, words[i], isName)
            if (score > (best?.score || 0)) best = { word: words[i].replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ""), ids, start, count, score, isName: isName && !DIVINE_NAME.test(clean(words[i])) }
        }
    })
    return best
}

/** the text before, at and after a word */
export function splitAtWord(verse: TaggedVerse, { start, count }: { start: number; count: number }): [string, string, string] {
    const words = verse.text
        .replace(/<[^>]*>/g, "")
        .split(/\s+/)
        .filter(Boolean)
    const length = Math.min(count, countWords(verse.text) - start)
    const end = start + length
    return [words.slice(0, start).join(" ") + (start ? " " : ""), words.slice(start, end).join(" "), (end < words.length ? " " : "") + words.slice(end).join(" ")]
}

/** "back to the verse", when a definition is shown */
export function isBackToVerse(words: string[]) {
    return /\b(?:back|return) to (?:the|our|that) (?:verse|scripture|passage|text)\b(?! \d)/.test(words.slice(-8).map(clean).join(" "))
}
