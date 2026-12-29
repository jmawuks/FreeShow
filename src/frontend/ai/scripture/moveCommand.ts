// Finds spoken requests to move from the verse on screen, e.g. "next verse" or "go back one verse"

export interface MoveCommand {
    type: "verse" | "chapter" | "clear"
    amount: number // negative is backwards
    count: number // number of verses to show
    end: number // index of the word after
    isSoft?: boolean // "read on", might be about something else
}

const NUMBERS: { [word: string]: number } = { a: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6 }
const COUNT = "(a|one|two|three|four|five|six|[1-6])"
const GO = "(?:go|going|move|take us|take me|step|come|let's go|jump)"
// words that can be said before or after without it being about something else
const LEAD = "(?:(?:okay|ok|so|now|and|then|please|amen|alright|yes|give me|give us|show me|show us|show|read|let's read|let us read|let's see|let's go to|let us go to|go to|go on to|move to|move on to|continue to|the|in the|to the|can we have|can i have|i want|look at|let's look at) )*"

const PATTERNS: { regex: RegExp; get: (match: RegExpMatchArray) => Omit<MoveCommand, "end"> }[] = [
    { regex: new RegExp(`^${LEAD}next ${COUNT} verses\\b`), get: (a) => ({ type: "verse", amount: 1, count: toNumber(a[1]) }) },
    { regex: new RegExp(`^${LEAD}(?:next|following) verse\\b`), get: () => ({ type: "verse", amount: 1, count: 1 }) },
    { regex: new RegExp(`^${LEAD}(?:next|following) chapter\\b(?! (?:of|in) (?:your|my|our|his|her|their|the|this|life))`), get: () => ({ type: "chapter", amount: 1, count: 1 }) },
    { regex: new RegExp(`^(?:okay |so |now |and |please |let's |let us )*(?:read on|continue reading|keep reading|carry on reading)\\b`), get: () => ({ type: "verse", amount: 1, count: 1, isSoft: true }) },
    { regex: new RegExp(`^${LEAD}(?:${GO} )?(?:back )?(?:to )?(?:the )?previous verse\\b`), get: () => ({ type: "verse", amount: -1, count: 1 }) },
    { regex: new RegExp(`^${LEAD}(?:${GO} )?(?:back )?(?:to )?the verse before\\b(?! that he| you)`), get: () => ({ type: "verse", amount: -1, count: 1 }) },
    { regex: new RegExp(`^(?:okay |so |now |and |please |let's |let us )*(?:${GO} )?back ${COUNT} verses?\\b`), get: (a) => ({ type: "verse", amount: -toNumber(a[1]), count: 1 }) },
    { regex: new RegExp(`^${LEAD}(?:${GO} )?(?:back )?(?:to )?(?:the )?previous chapter\\b`), get: () => ({ type: "chapter", amount: -1, count: 1 }) },
    { regex: /^(?:okay |so |now |and |please |you can )*take (?:it|that|this|the (?:scripture|verse|screen)) (?:off|down)(?: from)?(?: the)? screen\b/, get: () => ({ type: "clear", amount: 0, count: 0 }) }
]

const toNumber = (word: string) => NUMBERS[word] || Number(word) || 1
const clean = (word: string) =>
    word
        .toLowerCase()
        .replace(/[’`]/g, "'")
        .replace(/[^a-z0-9']/g, "")

/** "back to Genesis", returns the name of the book if no chapter is mentioned */
export function findBackToBook(words: string[], bookNames: string[]): string | null {
    const text = words.map(clean).join(" ")
    const books = bookNames.map((a) => a.toLowerCase()).filter(Boolean)
    if (!books.length) return null

    const regex = new RegExp(`\\b(?:back to|return to|returning to) (?:the book of |our verse in |our scripture in )?(${books.join("|")})\\b(?!'|(?: chapter| verse)? (?:\\d|(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|[a-z]+teen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)\\b))`, "g")
    const match = [...text.matchAll(regex)].at(-1)
    return match ? bookNames.find((a) => a.toLowerCase() === match[1]) || null : null
}

/** the last command in the words, it has to start a sentence or be on its own */
export function findMoveCommand(words: string[], fromIndex = 0): MoveCommand | null {
    const cleaned = words.map(clean)

    for (let start = words.length - 1; start >= fromIndex; start--) {
        const startsSentence = start === 0 || /[.?!,;:]$/.test(words[start - 1])
        // speech is not always given punctuation, a clear instruction can be anywhere
        const isInstruction = /^(?:give|show|go|read|let's|move|please|continue|keep|take)$/.test(cleaned[start])
        // "next verse" followed by a pause, but not "about the next verse"
        const canEnd = cleaned[start] === "next" && !/^(?:the|this|that|a|in|his|her|my|your|every)$/.test(cleaned[start - 1])
        if (!startsSentence && !isInstruction && !canEnd) continue

        const text = cleaned.slice(start, start + 14).join(" ")
        for (const { regex, get } of PATTERNS) {
            const match = text.match(regex)
            if (!match) continue
            const command = { ...get(match), end: start + match[0].split(" ").length }
            if (startsSentence || isInstruction || (command.type === "verse" && command.end === words.length)) return command
        }
    }
    return null
}
