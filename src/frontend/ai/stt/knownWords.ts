// the last recognised words can still change
const CHANGING_WORDS = 3
const MIN_WORDS = 3

/** how many of the first words were also received the last time, the oldest ones might have been dropped since */
export function getKnownWordsCount(previous: string[], current: string[]): number {
    const last = previous.map((w) => w.toLowerCase())
    const curr = current.map((w) => w.toLowerCase())

    for (let dropped = 0; dropped < last.length; dropped++) {
        const remaining = last.length - dropped

        let count = 0
        while (count < remaining && count < curr.length && last[dropped + count] === curr[count]) count++

        const isSame = dropped === 0 ? count > 0 : count >= MIN_WORDS
        if (isSame && count >= remaining - CHANGING_WORDS) return count
    }

    return 0
}

const REFERENCE_WORD = /^(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|[a-z]+teen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|and|chapter|verses?)[.,:]*$/i
const MAX_EXTRA_WORDS = 8

/** moves the start back so that a reference is not cut: "Isaiah fifty | four verse two" */
export function getUncutStart(words: string[], start: number): number {
    let index = start
    while (index > 0 && start - index < MAX_EXTRA_WORDS && REFERENCE_WORD.test(words[index])) index--
    return index
}
