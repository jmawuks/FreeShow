// Finds how far someone has come when reading a verse out loud

const MIN_SCORE = 7 // four words in a row
const MATCH = 2
const MISS = -1

export const toReadingWords = (text: string) =>
    text
        .toLowerCase()
        .replace(/['’]/g, "")
        .split(/[^\p{L}\p{N}]+/u)
        .filter(Boolean)

/** words are often heard with another ending: "walketh" and "walks" */
function isSameWord(a: string, b: string) {
    return a === b || (a.length > 4 && b.length > 4 && a.slice(0, 4) === b.slice(0, 4))
}

/** words is the number of words read, if the last words heard are from this text */
export function getReading(heard: string[], text: string[]): { words: number; score: number } {
    if (!text.length || !heard.length) return { words: 0, score: 0 }
    const minScore = Math.min(MIN_SCORE, text.length * MATCH)

    // best score of what was heard until now, ending at each word in the text
    let scores: number[] = new Array(text.length + 1).fill(0)
    for (const word of heard.slice(-(text.length + 10))) {
        const next = [0]
        for (let i = 1; i <= text.length; i++) {
            next[i] = Math.max(0, scores[i - 1] + (isSameWord(word, text[i - 1]) ? MATCH : MISS), scores[i] + MISS, next[i - 1] + MISS)
        }
        scores = next
    }

    const best = Math.max(...scores)
    return best < minScore ? { words: 0, score: 0 } : { words: scores.indexOf(best), score: best }
}

/** the next verse is needed right before this one is finished */
export function isAlmostRead(wordsRead: number, wordCount: number) {
    return wordsRead > 0 && wordCount - wordsRead <= Math.max(3, Math.min(8, wordCount * 0.35))
}
