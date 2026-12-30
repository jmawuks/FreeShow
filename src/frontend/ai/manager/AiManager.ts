import { get, type Unsubscriber } from "svelte/store"
import { uid } from "uid"
import type { AiSuggestion, FinderState, MatchResult } from "../../../types/ai/Ai"
import type { ConfidenceLevels } from "../../../types/ai/AiSettings"
import { startScripture } from "../../components/actions/apiHelper"
import { loadJsonBible } from "../../components/drawer/bible/scripture"
import { presentStrongs } from "../../components/drawer/bible/strongsDictionary"
import { clone, keysToID } from "../../components/helpers/array"
import { getFirstActiveOutput, setOutput } from "../../components/helpers/output"
import { clearSlide } from "../../components/output/clear"
import { setActiveScripture } from "../../converters/bible"
import { ai, aiFinder, aiSmartAction, aiSuggestions, drawerTabsData, outLocked, outputs, scriptureHistory, scriptures } from "../../stores"
import { newToast } from "../../utils/common"
import { getLLMManager } from "../llm/llmManager"
import { BibleCacheManager } from "../scripture/BibleCacheManager"
import { detectBibleVersion } from "../scripture/BibleVersionDetector"
import { findBackToBook, findMoveCommand } from "../scripture/moveCommand"
import { normalizeNumbers } from "../scripture/numbers"
import { getReading, isAlmostRead, toReadingWords } from "../scripture/reading"
import { isReferenceWithin } from "../scripture/references"
import type { FoundVerse } from "../scripture/verseFinder"
import { getFinderBibleIds, getVerseFinder } from "../scripture/verseFinderIndex"
import { getAiScriptureSettings } from "../scripture/scriptureSettings"
import { findQuote, findVerseRequest } from "../scripture/verseRequest"
import { findVersionRequest } from "../scripture/versionCommand"
import { lookUpWord, type LookedUpWord } from "../scripture/wordLookup"
import { findWordRequest, isBackToVerse } from "../scripture/wordRequest"

// the last entry in the scripture history
type LiveScripture = { tabId: string; book: number | string; chapter: number | string; verse: (number | string)[]; reference: string }

type SpokenChunk = { chunkWithOverlap: string; newWordsCount: number; confidence?: number; words?: string[]; position?: number }

const cleanVerseText = (text: string) =>
    text
        .replace(/<[^>]*>|\[[HG]\d+\]|\{[^}]*\}/g, "")
        .replace(/\s+/g, " ")
        .trim()

export class AiManager {
    private static lastMatch: number = 0
    private static MAX_LLM_REQUEST_AFTER_MATCH = 5000
    private static latestSearchId: number = 0
    private static UNFINISHED = /\b(?:twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|[2-9]0|\d00|and|to|through|verses?|read (?:(?:this|that|the|it) )?(?:verse )?one(?: (?:two|to))?)[\s.,]*$/i
    private static UNFINISHED_TIME = 1300 // a bit more than the time between recognised words

    static async processSTTChunk(chunk: SpokenChunk) {
        this.triggerBackgroundPreload()

        const searchId = ++this.latestSearchId
        const isCancelled = () => searchId !== this.latestSearchId

        this.position = chunk.position || 0
        this.isQuoting = this.QUOTING.test(chunk.chunkWithOverlap)
        if (this.detectClear(chunk)) return
        if (await this.detectWord(chunk)) return
        if (isCancelled()) return
        if (this.detectBackToVerse(chunk)) return
        this.detectBackToBook(chunk)
        this.updateFinder(chunk)
        if (await this.detectMove(chunk)) return
        if (isCancelled()) return
        this.detectQuote(chunk)
        await this.followReading(chunk)
        if (isCancelled()) return

        this.spokenVerse = Number(normalizeNumbers(chunk.chunkWithOverlap, []).match(/\bverse (\d+)/i)?.[1]) || 0
        const stringMatch = await this.stringDetection(chunk.chunkWithOverlap, isCancelled)
        if (isCancelled()) return

        if (get(aiFinder)) {
            // a guess belongs in the list, only show it right away if the verse was named
            if (stringMatch?.type === "scripture" && this.addToFinder(stringMatch)) return
            if (!stringMatch?.explicit) return
        }

        // "verse twenty" might become "verse twenty eight"
        if (stringMatch?.type === "scripture" && stringMatch.scriptureMatchType !== "content" && this.UNFINISHED.test(chunk.chunkWithOverlap)) {
            await new Promise((resolve) => setTimeout(resolve, this.UNFINISHED_TIME))
            if (isCancelled()) return
        }

        if (stringMatch) {
            this.newMatch(stringMatch)
            this.lastMatch = Date.now()
            return
        }

        if (this.lastMatch && Date.now() - this.lastMatch < this.MAX_LLM_REQUEST_AFTER_MATCH) return

        const llmManager = getLLMManager()
        if (!llmManager) return

        // only report to LLM if nothing is auto detected
        const llmMatch = await llmManager.detectMatch(chunk)
        if (llmMatch) {
            this.newMatch(llmMatch)
            this.lastMatch = Date.now()
        }
    }

    private static async stringDetection(textChunk: string, isCancelled?: () => boolean) {
        const requestedVersion = findVersionRequest(
            textChunk,
            keysToID(get(scriptures)).filter((a) => !a.collection)
        )

        const scriptureMatch = await this.globalBibleDetection(textChunk, isCancelled)
        if (isCancelled?.()) return null

        // "read that in the NIV" is about the live verse, unless another one is mentioned
        if (requestedVersion) {
            const live = this.getLiveScripture()
            const isLive = live && (!scriptureMatch || scriptureMatch.scriptureMatchType === "content" || isReferenceWithin(scriptureMatch.content, live.reference))
            if (isLive) {
                if (this.switchLiveVersion(live, requestedVersion)) return null
            } else if (scriptureMatch) {
                return { ...scriptureMatch, scriptureTranslation: requestedVersion, scriptureIsRequestedTranslation: true }
            }
        }

        if (scriptureMatch) return scriptureMatch

        const scriptureVersionMatch = await detectBibleVersion(textChunk, isCancelled)
        if (scriptureVersionMatch) return scriptureVersionMatch

        return null
    }

    private static getLiveScripture(): LiveScripture | null {
        if (getFirstActiveOutput()?.out?.slide?.id !== "temp") return null
        return get(scriptureHistory).at(-1) || null
    }

    private static VERSION_REQUEST_REPEAT = 10000
    private static lastVersionRequest = { id: "", time: 0 }
    /** shows the live verse in another translation, returns false if nothing should be done */
    private static switchLiveVersion(live: LiveScripture, scriptureId: string): boolean {
        if (get(outLocked) || live.tabId === scriptureId) return false

        // the same words are received multiple times, don't switch again if changed back manually
        const now = Date.now()
        if (this.lastVersionRequest.id === scriptureId && now - this.lastVersionRequest.time < this.VERSION_REQUEST_REPEAT) return false
        this.lastVersionRequest = { id: scriptureId, time: now }

        const scriptureData = get(scriptures)[scriptureId]
        const name = scriptureData?.customName || scriptureData?.name || ""
        console.info("Changing live scripture translation:", name)

        this.storePrevious(live.reference)
        startScripture({ id: scriptureId, reference: `${live.book}.${live.chapter}.${live.verse.join(",")}` })
        this.outputUpdate(live.reference)
        this.lastMatch = now
        this.addSuggestion({ id: uid(5), timestamp: now, action: "presented", content: `${live.reference} (${name})`, confidence: 100 })
        return true
    }

    private static isPreloadStarted: boolean = false
    /** loads what is needed before anything is said */
    static prepare() {
        this.triggerBackgroundPreload()
    }

    private static triggerBackgroundPreload() {
        if (this.isPreloadStarted) return
        this.isPreloadStarted = true

        BibleCacheManager.preloadAllInBackground(this.getSearchedScriptureIds())
        getVerseFinder()
    }

    private static getLocalScriptureIds() {
        return keysToID(get(scriptures))
            .filter((a) => !a.api && !a.collection)
            .map((a) => a.id)
    }

    // searching every installed Bible takes seconds for each sentence, a few well known ones are enough
    private static MAX_OTHER_BIBLES = 3
    private static getSearchedScriptureIds() {
        const wellKnown = getFinderBibleIds()
        return (wellKnown.length ? wellKnown : this.getLocalScriptureIds()).slice(0, this.MAX_OTHER_BIBLES)
    }

    private static scriptureAlerted: boolean = false
    private static async globalBibleDetection(textChunk: string, isCancelled?: () => boolean) {
        let activeBibleId = get(drawerTabsData)?.scripture?.activeSubTab
        if (!activeBibleId) return null

        let scriptureData = get(scriptures)[activeBibleId]
        // if it's a collection, use the first version only for detection
        if (scriptureData?.collection?.versions?.length) {
            activeBibleId = scriptureData.collection.versions[0]
            scriptureData = get(scriptures)[activeBibleId]
        }
        if (!scriptureData || scriptureData.collection) return null

        if (scriptureData.api) {
            if (!this.scriptureAlerted) newToast("Please use a local Bible instead of an API Bible for the auto detection!")
            this.scriptureAlerted = true
            return null
        }

        const match = await this.bibleDetection(activeBibleId, textChunk, isCancelled)
        if (!match) return null

        // reference type matches stays on the active scripture
        if (match.scriptureMatchType !== "content") return match

        // a real quote in another translation is better than everyday words in this one
        let highestConfidence = match.isWeak ? 0 : match.confidence || 0

        // Non-blocking concurrent scan
        Promise.all(
            this.getSearchedScriptureIds().map(async (id) => {
                // already checked
                if (id === activeBibleId) return

                const otherMatch = await this.bibleDetection(id, textChunk, isCancelled)
                if (otherMatch?.confidence && otherMatch.confidence > highestConfidence) {
                    highestConfidence = otherMatch.confidence
                    this.newMatch({ ...otherMatch, scriptureIsNewTranslation: true })
                }
            })
        )

        return match
    }

    private static async bibleDetection(id: string, textChunk: string, isCancelled?: () => boolean) {
        const bibleCache = await BibleCacheManager.getCache(id)
        if (!bibleCache || isCancelled?.()) return null

        const match = await bibleCache.search(textChunk, this.getContext(), isCancelled, !!get(aiFinder))
        if (!match) return null

        match.scriptureTranslation = id
        return match
    }

    /////

    static newMatch(match: MatchResult) {
        if (match.type === "empty" || !match.content) return
        if (match.type === "scripture" && this.getLiveReference() === match.content) return
        if (match.type === "scripture" && this.isRepeated(match)) return
        if (this.isMisheardBook(match)) match = { ...match, explicit: true }
        if (this.isChapterMention(match)) {
            // "I am in Psalm 46" when that is on screen
            if (this.getLiveReference().split(":")[0] === match.content.split(":")[0]) return
            this.returnedTo = match.content
            this.mentionedPosition = this.position
        }
        if (this.isWeakGuess(match) || this.isEverydaySpeech(match) || this.isIgnored(match) || this.isReadingOther(match)) return
        if (match.type === "scripture") this.passages.set(match.content.split(":")[0], Date.now())

        if (match.type !== "scripture" && match.type !== "scripture_version") return // WIP only scripture is implemented

        let suggestionDraft: any = {
            id: uid(5),
            timestamp: Date.now(),
            content: match.content,
            confidence: match.confidence
        }
        if (match.scriptureIsNewTranslation || match.scriptureIsRequestedTranslation) suggestionDraft.scriptureTranslation = match.scriptureTranslation

        const trigger = () => this.triggerMatchAction(match)

        if (this.shouldAutoPlay(match)) {
            const suggestion = { ...suggestionDraft, action: "presented" }
            this.addSuggestion(suggestion)

            console.info(`Auto-playing ${match.type}:`, match.content)
            trigger()
            return
        }

        if (match.type === "scripture_version") {
            const suggestion = { ...suggestionDraft, action: "open_scripture", trigger }
            this.addSuggestion(suggestion)
            return
        }

        const suggestion = { ...suggestionDraft, action: "present", trigger }
        this.addSuggestion(suggestion)
    }

    // "Isaiah 4:6" was heard, but what is read is Hosea 4:6
    private static MISHEARD_BOOK_CONFIDENCE = 88
    private static MISHEARD_BOOK_WORDS = 60
    private static isMisheardBook(match: MatchResult): boolean {
        const live = this.getLiveReference()
        const presentedAt = this.presented.get(live)
        if (match.scriptureMatchType !== "content" || match.confidence < this.MISHEARD_BOOK_CONFIDENCE || presentedAt === undefined) return false
        if (this.position - presentedAt > this.MISHEARD_BOOK_WORDS || this.readVerses.last === live) return false

        const split = (reference: string) => reference.match(/^(.+) (\d+:\d+)/) || []
        const [, book, verse] = split(match.content)
        const [, liveBook, liveVerse] = split(live)
        return !!verse && verse === liveVerse && book !== liveBook
    }

    // "Psalm 46 has a secret, look at verse 2" is about that chapter and not the one on screen
    private static MENTIONED_WORDS = 80
    private static mentionedPosition = 0
    private static isChapterMention(match: MatchResult): boolean {
        return match.type === "scripture" && !match.explicit && !match.scriptureMatchType && match.confidence === 75 && match.content.endsWith(":1")
    }

    // a few words that are similar, only useful if it is close to the verse on screen or the verse number was said
    private static GUESS_CONFIDENCE = 80
    private static spokenVerse = 0
    private static isWeakGuess(match: MatchResult): boolean {
        if (match.scriptureMatchType !== "content" || match.confidence >= this.GUESS_CONFIDENCE) return false
        const [chapter, verse] = match.content.split(":")
        return parseInt(verse) !== this.spokenVerse && this.getLiveReference().split(":")[0] !== chapter
    }

    // the same words are enough if a verse is expected: it is in the passage being taught, or "the Bible says" was said
    private static QUOTING = /\b(?:(?:bible|scriptures?|word of god|jesus|psalmist|apostle|paul) (?:says?|said|declares?|tells us)|(?:it is|it's) written|written that)\b/i
    private static isQuoting = false
    private static PASSAGE_TIME = 5 * 60 * 1000
    private static passages = new Map<string, number>()
    private static isEverydaySpeech(match: MatchResult): boolean {
        if (!match.isWeak || match.explicit || this.isQuoting) return false
        const chapter = match.content.split(":")[0]
        const isInPassage = Date.now() - (this.passages.get(chapter) ?? -Infinity) < this.PASSAGE_TIME
        return !isInPassage && this.getLiveReference().split(":")[0] !== chapter
    }

    // a phrase used again and again should not keep suggesting the same verse
    private static MAX_IGNORED = 2
    private static IGNORED_TIME = 10 * 60 * 1000
    private static SAME_SUGGESTION_TIME = 20000
    private static guesses = new Map<string, { count: number; first: number; last: number }>()
    private static isIgnored(match: MatchResult): boolean {
        if (match.scriptureMatchType !== "content" || this.getLiveReference().split(":")[0] === match.content.split(":")[0]) return false

        const now = Date.now()
        const guess = this.guesses.get(match.content)
        if (!guess || now - guess.first > this.IGNORED_TIME) {
            this.guesses.set(match.content, { count: 1, first: now, last: now })
            return false
        }
        if (now - guess.last > this.SAME_SUGGESTION_TIME) guess.count++
        guess.last = now
        return guess.count > this.MAX_IGNORED
    }

    private static alreadySuggested(match: MatchResult): boolean {
        // get suggested, but remove any suggestions that have lower confidence than the current match
        const suggested = get(aiSuggestions)
            .filter((a) => a.content !== match.content || a.confidence >= match.confidence)
            .filter((a) => !isReferenceWithin(match.content, a.content))
            .map((item) => item.content)

        return suggested.includes(match.content)
    }

    private static MAX_AUTO_PLAY_INTERVAL = 30000
    private static shouldAutoPlay(match: MatchResult): boolean {
        const setting = getAiScriptureSettings(get(ai)).confidence
        if (match.type === "scripture" && match.explicit && !match.scriptureIsNewTranslation && setting !== "ask") {
            this.listenToOutput()
            return true
        }
        // everything else is a guess
        if (setting === "named") return false

        if (match.confidence <= 95 && this.alreadySuggested(match)) return false

        if (match.type === "scripture_version") return false
        if (match.type !== "scripture") return false // WIP currently only auto-plays scripture matches

        if (match.type === "scripture" && match.scriptureIsNewTranslation) return false

        // never auto-play low confidence matches
        if (match.confidence <= 50) return false

        const now = Date.now()
        // skip if the output was manually updated recently
        if (this.lastOutputUpdate && now - this.lastOutputUpdate < this.MAX_AUTO_PLAY_INTERVAL) return false

        const confidence = getAiScriptureSettings(get(ai)).confidence
        if (confidence === "ask") return false

        const autoPlay = match.confidence > this.getConfidenceScore(confidence)
        if (autoPlay) this.listenToOutput()
        return autoPlay
    }

    private static getConfidenceScore(confidence: ConfidenceLevels): number {
        if (confidence === "highest") return 95
        if (confidence === "high") return 75
        if (confidence === "medium") return 50
        return 100
    }

    // a verse is not in the history until it has been loaded
    private static PENDING_TIME = 2000
    private static pending = { content: "", time: 0 }
    /** the verse on screen, also when it was not shown by this */
    private static getLiveReference(): string {
        if (Date.now() - this.pending.time < this.PENDING_TIME) return this.pending.content
        return this.getLiveScripture()?.reference || ""
    }

    /** what "verse 5" is about */
    private static getContext(): string {
        if (this.mentionedPosition && this.position - this.mentionedPosition > this.MENTIONED_WORDS) {
            this.returnedTo = ""
            this.mentionedPosition = 0
        }
        return get(aiFinder)?.results[0]?.reference || this.returnedTo || this.getLiveReference()
    }

    // the same words are received several times, and undone verses should stay away
    private static REPEAT_WORDS = 25
    private static UNDONE_TIME = 60000
    private static presented = new Map<string, number>()
    private static undone = new Map<string, number>()
    private static isRepeated(match: MatchResult) {
        if (Date.now() - (this.undone.get(match.content) || 0) < this.UNDONE_TIME) return true
        const position = this.presented.get(match.content)
        return position !== undefined && this.position - position < this.REPEAT_WORDS
    }

    private static triggerMatchAction(match: MatchResult) {
        if (match.type === "scripture_version") {
            if (match.scriptureTranslation) setActiveScripture(match.scriptureTranslation)
        } else if (match.type === "scripture") {
            this.storePrevious(match.content)
            aiFinder.set(null)
            startScripture({ id: match.scriptureIsRequestedTranslation ? match.scriptureTranslation : undefined, reference: match.content })
            this.outputUpdate(match.content)
        }
    }

    private static outputUpdate(content: string) {
        this.pending = { content, time: Date.now() }
        this.presented.set(content, this.position)
        this.returnedTo = ""
        this.mentionedPosition = 0

        setTimeout(() => {
            // reset output updates when not "manually" played
            this.lastOutputUpdate = 0
        }, 500)
    }

    /////

    // number of words heard
    private static position = 0

    // FIND A VERSE FROM A DESCRIPTION

    private static FINDER_TIME = 30000
    private static MAX_REQUEST_WORDS = 70
    private static CLEAR_COVERAGE = 0.78
    private static MIN_COVERAGE = 0.4
    private static FEW_WORDS = 6
    private static FEW_WORDS_TIME = 1500 // a bit more than the time between recognised words
    private static waitingRequest: NodeJS.Timeout | null = null
    private static MIN_BEFORE_COVERAGE = 0.6
    private static finderHandledAt = 0
    private static finderRequest = { position: -100, start: 0, last: "" }
    private static finderTimer: NodeJS.Timeout | null = null

    private static updateFinder(chunk: SpokenChunk, isWaiting = false) {
        if (this.waitingRequest) clearTimeout(this.waitingRequest)
        this.waitingRequest = null

        const words = chunk.words || []
        const firstPosition = this.position - words.length
        const fromIndex = Math.max(0, words.length - this.MAX_REQUEST_WORDS, this.finderHandledAt - firstPosition)

        const request = findVerseRequest(words, fromIndex)
        if (!request) return

        // recognised words can still change a bit
        const position = firstPosition + request.start
        const isNew = Math.abs(position - this.finderRequest.position) > 6
        if (isNew) this.finderRequest = { position, start: Date.now(), last: "" }
        else if (Date.now() - this.finderRequest.start > this.FINDER_TIME) return

        const finder = getVerseFinder()
        if (!finder) return
        if (request.needsBook && !finder.getHints(request.description).books.size) return
        // nothing new
        if (this.finderRequest.last === request.description) return
        // a few words fit many verses, but there might not be more: "find that verse, Jesus wept"
        if (!isWaiting && request.description.split(" ").length < this.FEW_WORDS) {
            this.waitingRequest = setTimeout(() => this.updateFinder(chunk, true), this.FEW_WORDS_TIME)
            return
        }
        this.finderRequest.last = request.description

        // what is said first is most important, it might be about something else after
        const all = finder.search(request.description, 5)
        const first = request.focus === request.description ? all : finder.search(request.focus, 5)
        let results: FoundVerse[] = this.mergeResults(first, all).slice(0, 3)
        // it might have been quoted before asking for it
        const before = request.before ? finder.search(request.before) : []
        if (before[0]?.coverage >= this.MIN_BEFORE_COVERAGE && before[0].coverage > (results[0]?.coverage || 0) + 0.1) results = before
        if (!results.length || results[0].coverage < this.MIN_COVERAGE) return
        // "that verse, this guy this guy"
        if (results[0].coverage < this.CLEAR_COVERAGE && new Set(request.description.toLowerCase().split(" ")).size < this.FEW_WORDS) return
        const isUnsure = request.isUnsure && !finder.getHints(request.description).books.size
        if (isUnsure && results[0].coverage < this.CLEAR_COVERAGE) return

        // keep the verse if it was named: "it's verse 10"
        const pinned = isNew ? null : this.pinned
        this.pinned = pinned
        const list = results.map((a) => ({ reference: this.toReference(a), text: "" }))
        this.setFinder({ description: request.description, results: pinned ? [pinned, ...list.filter((a) => a.reference !== pinned.reference)].slice(0, 3) : list })

        const second = results[1]
        const isSure = results[0].coverage >= (isUnsure ? 0.9 : 0.8) && (!second || second.score / results[0].score < 0.75) && request.description.split(" ").length >= 5
        this.presentWhenSettled(isSure && !pinned ? list[0].reference : this.settling?.reference === pinned?.reference ? pinned?.reference || "" : "")
    }

    // wait for more words, the first ones might fit several verses
    private static SETTLED_TIME = 1500
    private static settling: { reference: string; timer: NodeJS.Timeout } | null = null
    private static presentWhenSettled(reference: string) {
        if (this.settling?.reference === reference) return
        if (this.settling) clearTimeout(this.settling.timer)
        this.settling = null
        if (!reference || getAiScriptureSettings(get(ai)).described !== "auto") return

        const timer = setTimeout(() => {
            this.settling = null
            this.chooseFound(0)
        }, this.SETTLED_TIME)
        this.settling = { reference, timer }
    }

    private static mergeResults(first: FoundVerse[], all: FoundVerse[]) {
        const merged: (FoundVerse & { points: number })[] = []
        for (const list of [first, all]) {
            list.forEach((result, i) => {
                const points = result.score / (i + 2)
                const same = merged.find((a) => a.book === result.book && a.chapter === result.chapter && Math.abs(a.verse - result.verse) <= 5)
                if (same) same.points += points
                else merged.push({ ...result, points })
            })
        }
        return merged.sort((a, b) => b.points - a.points)
    }

    private static toReference(found: FoundVerse) {
        return `${this.getBookName(found.book)} ${found.chapter}:${found.verse}`
    }
    private static getBookName(book: number) {
        return this.bookNames[book - 1] || getVerseFinder()?.getBookName(book) || ""
    }

    private static pinned: FinderState["results"][0] | null = null
    /** returns true if the match is in the list */
    private static addToFinder(match: MatchResult): boolean {
        const finder = get(aiFinder)
        if (!finder) return false
        // "John 3:16" was said, use that one
        if (match.explicit && match.confidence >= 98) return false
        if (!match.explicit && match.confidence < 75) return true

        if (this.isChapterMention(match)) {
            this.returnedTo = match.content
            this.mentionedPosition = this.position
        }
        this.pinned = { reference: match.content, text: "" }
        const others = finder.results.filter((a) => a.reference !== match.content && !(match.explicit && a === finder.results[0]))
        this.setFinder({ ...finder, results: [this.pinned, ...others].slice(0, 3) })
        this.presentWhenSettled(match.explicit ? match.content : "")
        return true
    }

    private static bookNames: string[] = []
    // the list can change right when a key is pressed, that should not show another verse
    private static CHANGED_TIME = 700
    private static changedAt: number[] = []
    static chooseFoundByKey(index: number) {
        if (Date.now() - (this.changedAt[index] || 0) < this.CHANGED_TIME) return
        this.chooseFound(index)
    }

    private static async setFinder(state: FinderState) {
        const previous = get(aiFinder)?.results || []
        state.results.forEach((a, i) => {
            if (a.reference !== previous[i]?.reference) this.changedAt[i] = Date.now()
        })
        aiFinder.set(state)
        aiSmartAction.set(null)

        if (this.finderTimer) clearTimeout(this.finderTimer)
        this.finderTimer = setTimeout(() => this.closeFinder(), this.FINDER_TIME)

        // names and text from the active Bible
        const bible = await this.getActiveBible()
        if (get(aiFinder) !== state || !bible) return
        this.bookNames = bible.books.map((a) => a.name)

        const results = state.results.map(({ reference }) => {
            const [, book = "", chapter, verse] = reference.match(/^(.+) (\d+):(\d+)/) || []
            const index = Array.from({ length: 66 }, (_, i) => i).find((i) => [bible.books[i]?.name, getVerseFinder()?.getBookName(i + 1)].includes(book))
            const bookData = index === undefined ? null : bible.books[index]
            const text = bookData?.chapters.find((a) => Number(a.number) === Number(chapter))?.verses.find((a) => Number(a.number) === Number(verse))?.text || ""
            return {
                reference: bookData ? reference.replace(book, bookData.name) : reference,
                text: cleanVerseText(text)
            }
        })
        aiFinder.set({ ...state, results })
    }

    private static getActiveBibleId() {
        const id = get(drawerTabsData)?.scripture?.activeSubTab || ""
        return get(scriptures)[id]?.collection?.versions?.[0] || id
    }
    private static async getActiveBible() {
        const id = this.getActiveBibleId()
        if (!get(scriptures)[id] || get(scriptures)[id].api) return null
        return (await loadJsonBible(id))?.data || null
    }

    static chooseFound(index: number) {
        const result = get(aiFinder)?.results[index]
        if (!result || get(outLocked)) return
        this.closeFinder()

        this.addSuggestion({ id: uid(5), timestamp: Date.now(), action: "presented", content: result.reference, confidence: 100 })
        this.triggerMatchAction({ type: "scripture", content: result.reference, confidence: 100 })
        this.lastMatch = Date.now()
    }

    static closeFinder() {
        if (this.finderTimer) clearTimeout(this.finderTimer)
        this.finderTimer = null
        this.presentWhenSettled("")
        this.pinned = null
        this.finderHandledAt = this.position
        if (this.waitingRequest) clearTimeout(this.waitingRequest)
        this.waitingRequest = null
        aiFinder.set(null)
    }

    // MEANING OF A WORD

    private static WORD_REQUEST_WORDS = 20
    private static wordRequest = { position: -100, words: "", key: "" }
    /** "take the meaning of Havilah", returns true if it was found now */
    private static async detectWord(chunk: SpokenChunk) {
        const words = chunk.words || []
        const request = findWordRequest(words, Math.max(0, words.length - this.WORD_REQUEST_WORDS))
        if (!request) return false

        // the same words are received several times, and the last ones can still change
        const history = get(scriptureHistory) as LiveScripture[]
        const position = this.position - words.length + request.start
        const isSame = Math.abs(position - this.wordRequest.position) <= 3
        const spoken = `${request.words.join(" ")} ${request.language || ""} ${history.at(-1)?.reference || ""}`
        if (isSame && this.wordRequest.words === spoken) return false
        const isRecent = position - this.wordRequest.position < this.REPEAT_WORDS
        this.wordRequest = { position, words: spoken, key: isRecent ? this.wordRequest.key : "" }

        const found = await lookUpWord(request, [...history].reverse(), this.getActiveBibleId())
        if (!found || this.wordRequest.words !== spoken || this.wordRequest.key === found.key) return false
        this.wordRequest.key = found.key

        // "find me the meaning of..." is not about finding a verse
        if (get(aiFinder)) {
            if (request.isUnsure) return false
            this.closeFinder()
        }
        this.finderHandledAt = this.position

        const isAuto = getAiScriptureSettings(get(ai)).words === "auto" && found.isOnScreen && (!request.isUnsure || found.isName) && !get(outLocked)
        this.addSuggestion({ id: uid(5), timestamp: Date.now(), action: isAuto ? "presented" : "word", content: found.name, confidence: 0, ...(isAuto ? {} : { trigger: () => this.presentWord(found) }) })
        if (isAuto) this.presentWord(found)
        this.lastMatch = Date.now()
        return true
    }

    private static presentWord(found: LookedUpWord) {
        if (get(outLocked)) return
        // "next verse" is still about the verse that was on screen
        const reference = this.getLiveReference() || this.returnedTo
        this.storePrevious("")
        aiFinder.set(null)
        presentStrongs(found.values)
        this.outputUpdate("")
        this.returnedTo = reference
    }

    private static detectBackToVerse(chunk: SpokenChunk) {
        if (!this.returnedTo || getFirstActiveOutput()?.out?.slide?.id !== "tempText" || !isBackToVerse(chunk.words || [])) return false
        if (this.position - this.commandPosition < 10) return false
        this.commandPosition = this.position

        this.presented.delete(this.returnedTo)
        this.newMatch({ type: "scripture", content: this.returnedTo, confidence: 97, explicit: true })
        return true
    }

    // MOVE

    private static MIN_COMMAND_WORDS = 4
    private static commandPosition = -100
    private static getCommand(chunk: SpokenChunk) {
        const words = chunk.words || []
        const command = findMoveCommand(words, Math.max(0, words.length - 14))
        if (!command) return null

        // the same words are received several times
        const position = this.position - words.length + command.end
        if (position - this.commandPosition < this.MIN_COMMAND_WORDS) return null
        return { ...command, position }
    }

    private static detectClear(chunk: SpokenChunk) {
        const command = this.getCommand(chunk)
        if (command?.type !== "clear" || !this.getLiveScripture() || get(outLocked)) return false
        this.commandPosition = command.position

        const setting = getAiScriptureSettings(get(ai)).confidence
        const trigger = () => {
            this.storePrevious("")
            this.pending = { content: "", time: 0 }
            clearSlide()
        }
        if (setting === "ask") this.addSuggestion({ id: uid(5), timestamp: Date.now(), action: "clear", content: "", confidence: 100, trigger })
        else trigger()
        return true
    }

    // "back to Genesis", then "verse 11" is about that chapter and not the one on screen
    private static returnedTo = ""
    private static returnedPosition = -100
    private static detectBackToBook(chunk: SpokenChunk) {
        const words = (chunk.words || []).slice(-12)
        if (!words.some((a) => /^(?:back|return|returning)$/i.test(a))) return
        const history = get(scriptureHistory) as LiveScripture[]
        const getBook = (reference: string) => reference.replace(/\s+\d+(?::.*)?$/, "")
        const book = findBackToBook(words, [...new Set(history.map((a) => getBook(a.reference || "")))])
        if (!book || this.position - this.returnedPosition < 14) return

        const reference = history.filter((a) => getBook(a.reference || "") === book).at(-1)?.reference
        this.returnedPosition = this.position
        if (!reference || reference === this.getLiveReference()) return
        this.returnedTo = reference
        this.mentionedPosition = 0
        this.presented.delete(reference)
        this.newMatch({ type: "scripture", content: reference, confidence: 90 })
    }

    private static QUOTE_COVERAGE = 0.8
    private static QUOTE_LEAD = 0.14
    /** "the Bible says...", only if one verse clearly is the best */
    private static detectQuote(chunk: SpokenChunk) {
        if (get(aiFinder)) return
        for (const quote of findQuote(chunk.words || [])) {
            const [best, second] = getVerseFinder()?.search(quote, 2) || []
            if (!best || best.coverage < this.QUOTE_COVERAGE || best.coverage - (second?.coverage || 0) < this.QUOTE_LEAD) continue
            this.newMatch({ type: "scripture", content: this.toReference(best), confidence: 85, scriptureMatchType: "content" })
            return
        }
    }

    private static SOFT_COMMAND_WORDS = 120
    private static async detectMove(chunk: SpokenChunk) {
        const command = this.getCommand(chunk)
        const live = this.returnedTo || this.getLiveReference()
        if (!command || command.type === "clear" || !live) return false
        if (command.isSoft && this.position - Math.max(this.readingPosition, this.presented.get(live) ?? -100) > this.SOFT_COMMAND_WORDS) return false

        const bibleCache = await BibleCacheManager.getCache(this.getActiveBibleId())
        const reference = bibleCache?.move(live, command)
        if (!reference) return false
        // another chunk was received while loading
        if (command.position - this.commandPosition < this.MIN_COMMAND_WORDS) return true
        this.commandPosition = command.position

        this.presented.delete(reference)
        this.undone.delete(reference)
        this.newMatch({ type: "scripture", content: reference, confidence: 97, explicit: true })
        this.lastMatch = Date.now()
        return true
    }

    // READ ALONG

    private static READING_WORDS = 15
    private static WORDS_BEFORE_SHOWN = 8
    private static finishedAt = -1
    private static readingPosition = -100
    private static readVerses = { last: "", count: 0 }
    private static nextVerse = { from: "", reference: "", words: [] as string[] }
    private static verseWords = { key: "", words: [] as string[] }

    /** has the next verse ready when the one on screen is almost read */
    private static async followReading(chunk: SpokenChunk) {
        const live = this.getLiveReference()
        if (!live || get(aiFinder) || get(outLocked)) return

        const tabId = this.getLiveScripture()?.tabId || ""
        const key = tabId + live
        if (this.verseWords.key !== key) {
            const words = await this.getVerseWords(live, tabId)
            this.verseWords = { key, words }
        }

        // two verses in a row can end with the same words
        const presentedAt = this.presented.get(live)
        const sinceShown = presentedAt === undefined ? 120 : Math.max(1, this.position - presentedAt + (this.finishedAt === presentedAt ? 0 : this.WORDS_BEFORE_SHOWN))
        const heard = (chunk.words || []).slice(-sinceShown).flatMap(toReadingWords)
        const count = this.verseWords.words.length
        const { words: wordsRead, score } = getReading(heard, this.verseWords.words)
        if (wordsRead) {
            this.readingPosition = this.position
            if (this.readVerses.last !== live) this.readVerses = { last: live, count: this.isNextVerse(live) ? this.readVerses.count + 1 : 1 }
        }

        const isDone = isAlmostRead(wordsRead, count)
        if (isDone && this.nextVerse.from !== live) {
            const bibleCache = await BibleCacheManager.getCache(tabId)
            const reference = bibleCache?.move(live, { type: "verse", amount: 1, count: 1 }) || ""
            // only within the chapter
            const isSameChapter = reference.split(":")[0] === live.split(":")[0]
            this.nextVerse = { from: live, reference: isSameChapter ? reference : "", words: isSameChapter ? await this.getVerseWords(reference, tabId) : [] }
            if (this.nextVerse.reference && this.getLiveReference() === live) this.suggestNext(this.nextVerse.reference)
        }
        if (getAiScriptureSettings(get(ai)).reading !== "auto" || this.nextVerse.from !== live || !this.nextVerse.reference || this.getLiveReference() !== live) return

        // has continued to the next verse, or is reading many verses in a row
        const hasContinued = getReading(heard, this.nextVerse.words).score > score && this.position - this.readingPosition < this.READING_WORDS
        const heardSinceShown = this.position - (presentedAt ?? -120)
        const hasFinished = !hasContinued && heardSinceShown >= count * 0.6 && wordsRead > 0 && count - wordsRead <= 1 && this.readVerses.count > 1
        if (hasFinished) this.finishedAt = this.position
        if (hasContinued || hasFinished) this.presentNext(this.nextVerse.reference)
    }

    private static isNextVerse(reference: string) {
        return this.nextVerse.reference === reference && this.nextVerse.from === this.readVerses.last
    }

    private static suggestNext(reference: string) {
        this.addSuggestion({ id: uid(5), timestamp: Date.now(), action: "next", content: reference, confidence: 0, trigger: () => this.triggerMatchAction({ type: "scripture", content: reference, confidence: 100 }) })
    }

    private static presentNext(reference: string) {
        if (this.isRepeated({ type: "scripture", content: reference, confidence: 100 })) return
        this.addSuggestion({ id: uid(5), timestamp: Date.now(), action: "presented", content: reference, confidence: 0 })
        this.triggerMatchAction({ type: "scripture", content: reference, confidence: 100 })
    }

    /** many verses are similar to the one being read */
    private static isReadingOther(match: MatchResult) {
        if (match.scriptureMatchType !== "content" || this.position - this.readingPosition > this.READING_WORDS) return false
        // the last words of the previous verse
        const live = this.getLiveReference()
        if (live === this.nextVerse.reference && match.content === this.nextVerse.from && this.position - (this.presented.get(live) ?? -100) < this.READING_WORDS) return true
        // the next verse is already suggested
        return match.content === this.nextVerse.reference || match.content.split(":")[0] !== live.split(":")[0]
    }

    private static async getVerseWords(reference: string, tabId: string): Promise<string[]> {
        const id = get(scriptures)[tabId]?.collection?.versions?.[0] || tabId
        if (!get(scriptures)[id] || get(scriptures)[id].api) return []
        const bible = (await loadJsonBible(id))?.data
        const [, book = "", chapter, start, end] = reference.match(/^(.+) (\d+):(\d+)(?:-(\d+))?/) || []
        const verses = bible?.books.find((a) => a.name === book)?.chapters.find((a) => Number(a.number) === Number(chapter))?.verses || []
        const text = verses.filter((a) => Number(a.number) >= Number(start) && Number(a.number) <= Number(end || start)).map((a) => cleanVerseText(a.text))
        return toReadingWords(text.join(" "))
    }

    // OPERATOR

    /** shows the first suggestion */
    static accept(): boolean {
        if (get(aiFinder)) {
            this.chooseFoundByKey(0)
            return true
        }

        const action = get(aiSmartAction)
        if (!action?.trigger || get(outLocked)) return false
        action.trigger()
        aiSmartAction.set(null)
        return true
    }

    private static previous: { slide: any; scripture: LiveScripture | null; content: string } | null = null
    private static storePrevious(content: string) {
        this.previous = { slide: clone(getFirstActiveOutput()?.out?.slide || null), scripture: clone(this.getLiveScripture()), content }
    }

    /** back to what was on screen before the last change made here */
    static undo(): boolean {
        if (!this.previous || get(outLocked)) return false
        const { slide, scripture, content } = this.previous

        // something else has been shown since
        if (this.getLiveReference() !== content) {
            this.previous = null
            return false
        }
        this.previous = null
        if (content) this.undone.set(content, Date.now())
        aiSmartAction.set(null)

        if (scripture) {
            startScripture({ id: scripture.tabId, reference: `${scripture.book}.${scripture.chapter}.${scripture.verse.join(",")}` })
            this.outputUpdate(scripture.reference)
        } else {
            this.pending = { content: "", time: 0 }
            if (slide) setOutput("slide", slide)
            else clearSlide()
        }
        return true
    }

    /////

    private static smartActionTimer: NodeJS.Timeout | null = null
    private static SMART_ACTION_DURATION = 30 * 1000 // 30 seconds
    private static setSmartAction(content: AiSuggestion) {
        aiSmartAction.set(content)

        const TIMEOUT = content.action === "presented" ? 4000 : this.SMART_ACTION_DURATION

        if (this.smartActionTimer) {
            clearTimeout(this.smartActionTimer)
            this.smartActionTimer = null
        }
        this.smartActionTimer = setTimeout(() => {
            this.smartActionTimer = null
            aiSmartAction.update((a) => (a?.id === content.id ? null : a))
        }, TIMEOUT)
    }

    private static SUGGESTION_MAX_AGE = 5 * 60 * 1000 // 5 minutes
    private static SUGGESTION_LIMIT = 15
    private static WORD_DURATION = 12000
    private static addSuggestion(content: AiSuggestion) {
        // what was asked for is more important than a guess
        const current = get(aiSmartAction)
        const isAskedFor = current?.action === "word" && Date.now() - current.timestamp < this.WORD_DURATION
        const isGuess = content.action === "next" || (content.action === "present" && content.confidence < 97)
        if (!isAskedFor || !isGuess) this.setSmartAction(content)

        aiSuggestions.update((list) => {
            const now = Date.now()

            // remove timed out suggestions
            let active = list.filter((a) => now - a.timestamp < this.SUGGESTION_MAX_AGE)

            // remove duplicate suggestions
            active = active.filter((a) => a.id !== content.id && a.content !== content.content)

            return [content, ...active].slice(0, this.SUGGESTION_LIMIT)
        })
    }

    /////

    private static lastOutputUpdate = 0
    private static outputListener: Unsubscriber | null = null
    private static listenToOutput() {
        if (this.outputListener) return

        let initialized = false
        setTimeout(() => (initialized = true), 1000)

        let previousOutput = ""
        this.outputListener = outputs.subscribe(() => {
            const firstOutput = getFirstActiveOutput()
            const slide = firstOutput?.out?.slide || null

            const slideKey = JSON.stringify(slide)
            if (slideKey === JSON.stringify(previousOutput)) return
            previousOutput = slideKey

            if (initialized) this.lastOutputUpdate = Date.now()
        })
    }
}
