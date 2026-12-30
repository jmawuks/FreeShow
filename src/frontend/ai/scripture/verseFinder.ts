import { normalizeNumbers } from "./numbers"

// Finds a verse from a description, e.g. "find that scripture where the woman touched the hem of his garment".
// Many translations are combined into one index, so a verse can be found by the wording of any of them.

export interface FinderBible {
    books: { name: string; number?: number | string; chapters: { number: number | string; verses: { number: number | string; text: string }[] }[] }[]
}

export interface FoundVerse {
    book: number // starts at 1
    chapter: number
    verse: number
    score: number // relative to the best result, 0-1
    coverage: number // how much of what was said is there
}

/** everything needed to search, can be stored */
export interface FinderIndex {
    bookNames: string[]
    verseBook: Uint8Array
    verseChapter: Uint8Array
    verseNumber: Uint8Array
    bibleCount: number
    words: string[]
    offsets: Uint32Array // where the verses of each word start
    verses: Uint16Array
    counts: Uint8Array
    idf: Float32Array
}

interface Hints {
    books: Set<number>
    chapter: number
    verse: number
}

const BOOK_COUNT = 66
// how much the verses around count, a story is told over several verses
const NEIGHBOUR_WEIGHT = [1, 0.55, 0.4, 0.25]
const MAX_RESULTS = 3
const RARE_WORD = 6

const STOP_WORDS = new Set("a an and are as at be been but by did do does for from had has have he her him his i if in into is it its me my no not of on or our she so that the their them then there they this to up us was we were what when where which who will with would you your am can could just im ive s t ll re ve d m unto thee thou thy thine ye hath shall upon also about after before because over out".split(" "))

// the request itself, and words used to talk about a verse
const REQUEST_WORDS = new Set("find look looking get show give want need please bible scripture scriptures verse verses chapter chapters book passage place part story somewhere something someone somebody says say said talks talk talking tells tell told speaks speak saying written mentions mention mentioned remember think thing things like one ones kind sort okay yes uh um erm eh well right now lets let start here goes going".split(" "))

const IRREGULAR: { [word: string]: string } = Object.fromEntries(
    "ate:eat eaten:eat began:begin begun:begin bore:bear born:bear borne:bear bought:buy broke:break broken:break brake:break brought:bring built:build came:come caught:catch chose:choose chosen:choose died:die dead:die death:die drank:drink drunk:drink drove:drive driven:drive fallen:fall fell:fall fed:feed feet:foot fought:fight flew:fly forgave:forgive forgiven:forgive forgot:forget forgotten:forget fought:fight found:find gave:give given:give gone:go went:go grew:grow grown:grow held:hold hid:hide hidden:hide kept:keep knew:know known:know laid:lay led:lead left:leave lost:lose loaves:loaf made:make men:man met:meet paid:pay parted:part ran:run rose:rise risen:rise sang:sing sung:sing sat:sit saw:see seen:see sent:send slept:sleep slew:slay slain:slay smote:smite sold:sell sought:seek sowed:sow sown:sow spoke:speak spake:speak spoken:speak stood:stand swam:swim taught:teach thieves:thief threw:throw thrown:throw took:take taken:take wept:weep wives:wife woke:wake women:woman wrote:write written:write children:child lives:life living:live peoples:people ghost:spirit"
        .split(" ")
        .map((a) => a.split(":"))
)

/** a word without its ending, the same for "walk", "walks", "walked", "walking" & "walketh" */
export function stem(word: string): string {
    if (Object.prototype.hasOwnProperty.call(IRREGULAR, word)) return IRREGULAR[word]
    if (word.length < 4) return word

    let base = word
    if (/ies$|ied$/.test(base) && base.length > 4) base = base.slice(0, -3) + "y"
    else if (/ss$|us$|is$/.test(base)) return base
    else if (/(?:ing|eth|est)$/.test(base) && base.length > 5) base = base.slice(0, -3)
    else if (/ed$/.test(base) && base.length > 4) base = base.slice(0, -2)
    else if (/(?:ches|shes|sses|xes)$/.test(base)) base = base.slice(0, -2)
    else if (/s$/.test(base)) base = base.slice(0, -1)

    if (/ness$/.test(base) && base.length > 6) base = base.slice(0, -4)
    if (/ly$/.test(base) && base.length > 5) base = base.slice(0, -2)
    // "stopp" -> "stop"
    if (base !== word && /([bdgmnprt])\1$/.test(base)) base = base.slice(0, -1)
    if (base.length > 3) base = base.replace(/e$/, "").replace(/i$/, "y")
    return base
}

function getWords(text: string): string[] {
    return text
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/['’`]s\b/g, "")
        .replace(/['’`]/g, "")
        .split(/[^a-z0-9]+/)
        .filter(Boolean)
}

export class VerseFinder {
    private bookNames: string[] = []
    private verseBook: number[] | Uint8Array = []
    private verseChapter: number[] | Uint8Array = []
    private verseNumber: number[] | Uint8Array = []
    private verseIds = new Map<number, number>()
    private bibleCount = 0

    // while adding: for each word, the number of translations using it in each verse
    private building: Map<string, Map<number, number>> | null = new Map()
    private words = new Map<string, { verses: Uint16Array; counts: Uint8Array; idf: number }>()

    private static key = (book: number, chapter: number, verse: number) => book * 1000000 + chapter * 1000 + verse

    /** the first Bible added decides which verses exist */
    addBook(book: FinderBible["books"][0], bookNumber: number, isFirst: boolean) {
        if (!this.building || bookNumber > BOOK_COUNT) return
        if (isFirst) this.bookNames[bookNumber] = book.name

        for (const chapter of book.chapters) {
            for (const verse of chapter.verses) {
                const key = VerseFinder.key(bookNumber, Number(chapter.number), Number(verse.number))
                let id = this.verseIds.get(key)
                if (id === undefined) {
                    if (!isFirst) continue
                    id = this.verseBook.length
                    this.verseIds.set(key, id)
                    ;(this.verseBook as number[]).push(bookNumber)
                    ;(this.verseChapter as number[]).push(Number(chapter.number))
                    ;(this.verseNumber as number[]).push(Number(verse.number))
                }

                const unique = new Set<string>()
                for (const word of getWords(verse.text || "")) if (!STOP_WORDS.has(word)) unique.add(stem(word))
                for (const word of unique) {
                    let verses = this.building.get(word)
                    if (!verses) this.building.set(word, (verses = new Map()))
                    verses.set(id, (verses.get(id) || 0) + 1)
                }
            }
        }
    }

    /** packs the index, nothing can be added after this */
    finish(bibleCount: number): FinderIndex | null {
        if (!this.building) return null

        const total = this.verseBook.length
        const size = [...this.building.values()].reduce((sum, a) => sum + a.size, 0)
        const wordCount = this.building.size
        const index: FinderIndex = {
            bookNames: Array.from(this.bookNames, (a) => a || ""),
            verseBook: Uint8Array.from(this.verseBook),
            verseChapter: Uint8Array.from(this.verseChapter),
            verseNumber: Uint8Array.from(this.verseNumber),
            bibleCount,
            words: [...this.building.keys()],
            offsets: new Uint32Array(wordCount + 1),
            verses: new Uint16Array(size),
            counts: new Uint8Array(size),
            idf: new Float32Array(wordCount)
        }

        let position = 0
        let wordIndex = 0
        for (const verses of this.building.values()) {
            // how common the word is, a rare translation choice should not make a common word look rare
            let frequency = 0
            for (const [id, count] of verses) {
                frequency += count / bibleCount
                index.verses[position] = id
                index.counts[position] = count
                position++
            }
            index.idf[wordIndex++] = Math.log(1 + total / (frequency + 1))
            index.offsets[wordIndex] = position
        }

        this.use(index)
        return index
    }

    static fromIndex(index: FinderIndex) {
        const finder = new VerseFinder()
        finder.use(index)
        return finder
    }

    private use(index: FinderIndex) {
        this.bookNames = index.bookNames
        this.verseBook = index.verseBook
        this.verseChapter = index.verseChapter
        this.verseNumber = index.verseNumber
        this.bibleCount = index.bibleCount
        index.words.forEach((word, i) => {
            const [start, end] = [index.offsets[i], index.offsets[i + 1]]
            this.words.set(word, { verses: index.verses.subarray(start, end), counts: index.counts.subarray(start, end), idf: index.idf[i] })
        })
        this.building = null
        this.verseIds.clear()
    }

    getBookName(book: number) {
        return this.bookNames[book] || ""
    }

    // "in Genesis 1", people often remember the book, but not always the chapter
    getHints(text: string): Hints {
        const hints: Hints = { books: new Set(), chapter: 0, verse: 0 }
        const spoken = ` ${getWords(normalizeNumbers(text, this.bookNames.filter(Boolean))).join(" ")} `
        this.bookNames.forEach((name, number) => {
            if (!name) return
            const plain = getWords(name).join(" ")
            // most book names are also names of people: "in Joshua" is the book, "told Joshua" is not
            const match = spoken.match(new RegExp(` (?:in|from|of|book) (?:the )?(?:book of )?${plain.replace(/^psalms$/, "psalms?")}(?: (?:chapter )?(\\d+))?(?: (?:verse )?(\\d+))?(?= )`)) || spoken.match(new RegExp(` ${plain.replace(/^psalms$/, "psalms?")} (?:chapter )?(\\d+)(?: (?:verse )?(\\d+))?(?= )`))
            if (!match) return
            hints.books.add(number)
            if (match[1]) hints.chapter = Number(match[1])
            if (match[2]) hints.verse = Number(match[2])
        })
        return hints
    }

    search(description: string, limit = MAX_RESULTS): FoundVerse[] {
        const hints = this.getHints(description)
        const total = this.verseBook.length
        const scores = new Float32Array(total)
        const own = new Float32Array(total)
        const near = new Float32Array(total)

        const words = new Set(
            getWords(description)
                .filter((a) => !STOP_WORDS.has(a) && !REQUEST_WORDS.has(a) && !/^\d+$/.test(a))
                .map(stem)
        )

        let totalWeight = 0
        let unknownWeight = 0
        let known = 0
        let rarest = 0
        for (const word of words) {
            const entry = this.words.get(word)
            if (!entry) {
                unknownWeight += RARE_WORD
                continue
            }
            totalWeight += entry.idf
            known++
            rarest = Math.max(rarest, entry.idf)

            near.fill(0)
            for (let i = 0; i < entry.verses.length; i++) {
                const id = entry.verses[i]
                // used by one translation is almost as good as used by all of them
                const strength = 0.6 + 0.4 * (entry.counts[i] / this.bibleCount)
                own[id] += strength * entry.idf
                for (let distance = 0; distance < NEIGHBOUR_WEIGHT.length; distance++) {
                    const value = strength * NEIGHBOUR_WEIGHT[distance]
                    if (id + distance < total && near[id + distance] < value) near[id + distance] = value
                    if (id - distance >= 0 && near[id - distance] < value) near[id - distance] = value
                }
            }
            for (let id = 0; id < total; id++) if (near[id]) scores[id] += near[id] * entry.idf
        }
        // one ordinary word fits too many verses
        if (known < 2 && rarest < RARE_WORD) return []

        const ranked: { id: number; score: number }[] = []
        for (let id = 0; id < total; id++) {
            if (!own[id]) continue
            let score = scores[id] + own[id] * 0.35
            if (hints.books.size) {
                if (!hints.books.has(this.verseBook[id])) score *= 0.55
                else if (hints.chapter) score *= Math.max(1, 1.25 - Math.abs(this.verseChapter[id] - hints.chapter) * 0.08)
            }
            ranked.push({ id, score })
        }
        ranked.sort((a, b) => b.score - a.score)

        // one result for each passage
        const results: FoundVerse[] = []
        const used: number[] = []
        for (const { id, score } of ranked) {
            // too little of what was said is there
            if (score < totalWeight * 0.45) break
            if (used.some((a) => Math.abs(a - id) <= 5)) continue
            used.push(id)
            results.push({ book: this.verseBook[id], chapter: this.verseChapter[id], verse: this.verseNumber[id], score: score / ranked[0].score, coverage: Math.min(1, score / ((totalWeight + unknownWeight) * 1.35)) })
            if (results.length >= limit) break
        }
        return results
    }
}
