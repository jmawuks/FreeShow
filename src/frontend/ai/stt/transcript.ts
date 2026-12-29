import { get } from "svelte/store"
import { ai, sttTranscript } from "../../stores"
import { newToast } from "../../utils/common"
import { AiManager } from "../manager/AiManager"
import { getKnownWordsCount, getUncutStart } from "./knownWords"

type TranscriptPart = {
    text: string
    interim?: boolean

    startMs?: number
    endMs?: number

    language?: string
    music?: boolean
    utteranceEnd?: boolean
    confidence?: number
    glue?: boolean
}

interface PushedWord {
    words: number
    confidence?: number
}

export class Transcript {
    private static readonly MAX_TRANSCRIPT_CHARS = 10000
    private static readonly INTERIM_DEBOUNCE_MS = 350

    static push(part: TranscriptPart) {
        if (!get(ai).enabled) return

        const textPart = part.text.trim()

        sttTranscript.update((t) => {
            if (part.interim) return { ...t, unprocessed: textPart }

            const wordCount = part.glue ? 0 : textPart.split(/\s+/).filter(Boolean).length
            this.finalizedWords += wordCount
            this.pushed = [...this.pushed, { words: wordCount, confidence: part.confidence }].slice(-40)

            const separator = t.finalized && !part.glue ? " " : ""
            const finalized = (t.finalized + separator + textPart).slice(-this.MAX_TRANSCRIPT_CHARS)

            return { finalized, unprocessed: "" }
        })

        if (this.interimTimeout) clearTimeout(this.interimTimeout)

        if (part.interim) {
            this.interimTimeout = setTimeout(() => {
                this.interimTimeout = null
                this.processPendingChunk()
            }, this.INTERIM_DEBOUNCE_MS)
        } else {
            this.interimTimeout = null
            this.processPendingChunk()
        }
    }

    static copy() {
        const text = get(sttTranscript).finalized
        if (!text) return

        navigator.clipboard.writeText(text)
        newToast("actions.copied")
    }

    private static processPendingChunk() {
        const chunk = this.getTranscriptChunk()
        if (chunk.newWordsCount === 0) return

        AiManager.processSTTChunk(chunk)
    }

    private static readonly OVERLAP_WORDS = 8
    private static readonly MAX_CHUNK_WORDS = 120

    private static interimTimeout: ReturnType<typeof setTimeout> | null = null
    private static lastSentWords: string[] = []
    private static pushed: PushedWord[] = []
    // never reset, used to know if the same words are received again
    private static finalizedWords = 0

    private static confidenceOfLast(wordCount: number): number | undefined {
        let sum = 0
        let words = 0
        let covered = 0

        for (let i = this.pushed.length - 1; i >= 0 && covered < wordCount; i--) {
            const push = this.pushed[i]
            if (push.confidence !== undefined && push.words) {
                sum += push.confidence * push.words
                words += push.words
            }
            covered += push.words
        }

        return words ? Math.round(sum / words) : undefined
    }

    private static getTranscriptChunk() {
        const { finalized = "", unprocessed = "" } = get(sttTranscript)
        const combined = `${finalized} ${unprocessed}`.trim()
        if (!combined) return this.resetState()

        let words = combined.split(/\s+/).filter(Boolean)
        if (!words.length) return this.resetState()

        if (words.length > this.MAX_CHUNK_WORDS) words = words.slice(-this.MAX_CHUNK_WORDS)

        const startIdx = this.calculateStartIndex(words)
        const newWordsCount = words.length - startIdx
        const chunkStartIdx = getUncutStart(words, Math.max(0, startIdx - this.OVERLAP_WORDS))

        this.lastSentWords = words

        return {
            chunkWithOverlap: words.slice(chunkStartIdx).join(" "),
            newWordsCount,
            confidence: this.confidenceOfLast(newWordsCount),
            words,
            position: this.finalizedWords + unprocessed.split(/\s+/).filter(Boolean).length
        }
    }

    private static resetState() {
        this.lastSentWords = []
        this.pushed = []
        return { chunkWithOverlap: "", newWordsCount: 0, words: [] as string[], position: this.finalizedWords }
    }

    private static calculateStartIndex(words: string[]): number {
        return getKnownWordsCount(this.lastSentWords, words)
    }
}
