// Notices when a speaker asks for a verse without knowing where it is,
// e.g. "find that scripture where Peter walked on the water".

export interface VerseRequest {
    start: number // index of the first word of the request
    description: string
    focus: string // the first part, before the speaker moves on to something else
    needsBook?: boolean // only a request if a book is mentioned
    before?: string // "...able to keep you from falling, find that verse for me"
    isUnsure?: boolean // might be about something else, only a request if it is clearly a verse
}

const VERSE = "(?:bible )?(?:scriptures?|verses?|passages?)"
const PLACE = "(?:place|part|story|portion|account)"
// not "I find that..."
const FIND = "(?<!\\b(?:i|we|they|will|you'll|we'll) )(?:find|finding|look for|looking for|search for|searching for|locate)"
const SAYS = "(?:says?|said|saying|talks?|talked|talking|speaks?|spoke|tells?|told|mentions?)"

const PATTERNS: { regex: string; after?: "book" | "before" | "unsure" }[] = [
    // "find that verse", "get me the scripture", but not "give me the next verse" or "find verse 12"
    { regex: `(?:${FIND}|(?<!(?<!\\b(?:can|could|will|would) )you )get|give|giving|show|pull up|bring up)(?: for)?(?: me| us)?(?: (?!next|previous|last|same|first|whole|in|from)[a-z']+){0,3}? ${VERSE}(?! \\d| (?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|[a-z]+teen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)\\b)` },
    // "find the place", "find me where"
    { regex: `${FIND}(?: for)?(?: me| us)?(?:(?: the| that)? (?:${PLACE}|one (?:about|where|that|with))| where| when)` },
    // "find for me in Genesis 1"
    { regex: `${FIND}(?: it| something)?(?: for)?(?: me| us)?(?= (?:in|from) )`, after: "book" },
    // "find for me the steps of a righteous man", but not "find me a chair"
    { regex: `(?:please |can you |now |and )?${FIND}(?: it)?(?: for)? (?:me|us)(?! (?:a|an|some|somebody|someone|something|anybody|anyone|my|your|his|her|in|from|faithful|worthy)\\b)(?= )`, after: "unsure" },
    // "you know that verse, God who sits upon the circle of the earth", "have you seen that verse before?"
    { regex: `(?:you know|you remember|remember|you seen|you read|you've seen|you've read) (?:that|the|this) ${VERSE}(?! \\d)`, after: "unsure" },
    { regex: `(?:there is|there's|theres|there was) (?:a|another|this|that|one) (?:${VERSE}|${PLACE})(?= (?:that|where|about|in|which|it|when|of|talking|says))` },
    { regex: `where(?: in)?(?: does| did)? (?:the )?(?:bible|scriptures?)(?: ${SAYS})?` },
    { regex: `where (?:is|was) (?:it|that)(?: ${VERSE})?(?= (?:that|where|the|in|jesus|god|he|she|they|it))` },
    { regex: `(?:the|that) ${VERSE} (?:that |which )?(?:${SAYS}|about|where|when)` },
    { regex: `(?:the )?bible ${SAYS}(?: us)? somewhere|somewhere in (?:the )?(?:bible|scriptures?)` },
    { regex: `somewhere(?= in )`, after: "book" },
    // "the three Hebrew boys in the fire, what scripture is that?"
    { regex: `(?:what|which|where)(?:'s| is| was)? (?:(?:that|the|this) )?${VERSE}(?: is| was)?(?: that| it| this)?(?! \\d)`, after: "before" }
]
const RANK = { sure: 0, before: 0, book: 1, unsure: 2 }
const COMPILED = PATTERNS.map((a) => ({ ...a, regex: new RegExp(`\\b(?:${a.regex})\\b`, "g") }))

const MAX_DESCRIPTION_WORDS = 45
const MIN_FOCUS_WORDS = 5
const MAX_FOCUS_WORDS = 18
const WORDS_BEFORE = 22
const WORDS_JUST_BEFORE = 12
// "find that verse for me, the verse that says..." is one request
const SAME_REQUEST_WORDS = 12

const clean = (word: string) =>
    word
        .toLowerCase()
        .replace(/[’`]/g, "'")
        .replace(/[^a-z0-9']/g, "")

/** the last request in the spoken words, or null */
export function findVerseRequest(words: string[], fromIndex = 0): VerseRequest | null {
    let text = ""
    const wordStarts: number[] = []
    for (const word of words) {
        wordStarts.push(text.length)
        text += clean(word) + " "
    }
    const wordAt = (position: number) => {
        let index = wordStarts.findIndex((a) => a > position)
        if (index < 0) index = wordStarts.length
        return index - 1
    }

    const found: { start: number; end: number; after?: keyof typeof RANK }[] = []
    for (const { regex, after } of COMPILED) {
        for (const match of text.matchAll(regex)) {
            const start = wordAt(match.index ?? 0)
            if (start >= fromIndex) found.push({ start, end: wordAt((match.index ?? 0) + match[0].length - 1) + 1, after })
        }
    }
    if (!found.length) return null
    found.sort((a, b) => a.start - b.start || RANK[a.after || "sure"] - RANK[b.after || "sure"] || b.end - a.end)

    let request = found[0]
    let latest = request.start
    for (const next of found) {
        // "find for me the verse that says..." is clearly about a verse
        if (next.start - latest > SAME_REQUEST_WORDS || (request.after === "unsure" && next.after !== "unsure")) request = next
        latest = next.start
    }

    let from = request.end
    // "find that verse (for me)"
    const isAboutBefore = /(?:that|this|the) (?:bible )?(?:scripture|verse|passage)$/.test(words.slice(request.start, request.end).map(clean).join(" "))
    if (
        /^for (?:me|us)\b/.test(
            words
                .slice(from, from + 2)
                .map(clean)
                .join(" ")
        )
    )
        from += 2
    const after = words.slice(from, from + MAX_DESCRIPTION_WORDS)
    const before = isAboutBefore ? words.slice(Math.max(0, request.start - WORDS_JUST_BEFORE), request.start).join(" ") : ""
    if (request.after === "before" && after.length < 4) {
        from = Math.max(fromIndex, request.start - WORDS_BEFORE)
        const textBefore = words.slice(from, request.start).join(" ")
        // the sentence just said is the best guess
        const sentences = textBefore.split(/(?<=[.?!])\s+/)
        return { start: request.start, description: `${textBefore} ${after.join(" ")}`.trim(), focus: sentences[sentences.length - 1] || textBefore }
    }

    let focusLength = after.findIndex((word, i) => i + 1 >= MIN_FOCUS_WORDS && /[.?!]$/.test(word)) + 1
    if (!focusLength || focusLength > MAX_FOCUS_WORDS) focusLength = MAX_FOCUS_WORDS

    return { start: request.start, description: after.join(" "), focus: after.slice(0, focusLength).join(" "), ...(before ? { before } : {}), ...(request.after === "book" ? { needsBook: true } : {}), ...(request.after === "unsure" ? { isUnsure: true } : {}) }
}

const MIN_QUOTE_WORDS = 8
const MAX_QUOTE_WORDS = 10
/** "the Bible says a good name is better than riches", the words after it, longest first */
export function findQuote(words: string[]): string[] {
    for (let i = words.length - MIN_QUOTE_WORDS; i >= Math.max(1, words.length - MAX_QUOTE_WORDS - 4); i--) {
        if (!/^(?:says?|said)$/.test(clean(words[i - 1])) || !/^(?:bible|scriptures?)$/.test(clean(words[i - 2] || ""))) continue
        // the end might be about something else
        return [MAX_QUOTE_WORDS, MIN_QUOTE_WORDS].map((count) => words.slice(i, i + count).join(" "))
    }
    return []
}
