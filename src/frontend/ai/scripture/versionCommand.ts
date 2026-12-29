// Finds spoken requests to change translation, e.g. "read that in the NIV" or "switch to the King James Version".
// Only mentioning a translation is not a request.

interface NamedBible {
    id: string
    name?: string
    customName?: string
}

// local Bibles are often only named by their abbreviation
const SPOKEN_NAMES: { [abbreviation: string]: string[] } = {
    amp: ["amplified"],
    ampc: ["amplified classic", "classic amplified"],
    asv: ["american standard"],
    bbe: ["bible in basic english", "basic english"],
    bsb: ["berean standard", "berean"],
    cev: ["contemporary english"],
    csb: ["christian standard"],
    easy: ["easy english"],
    erv: ["easy to read"],
    esv: ["english standard"],
    gnt: ["good news"],
    hcsb: ["holman christian standard", "holman"],
    kjv: ["king james"],
    msg: ["message"],
    nasb: ["new american standard"],
    net: ["new english translation"],
    niv: ["new international"],
    nkjv: ["new king james"],
    nlt: ["new living"],
    nrsv: ["new revised standard"],
    rsv: ["revised standard"],
    tlv: ["tree of life"],
    tpt: ["passion"],
    wb: ["webster"],
    web: ["world english"],
    ylt: ["young's literal", "youngs literal"]
}

// also normal words, so these need "version"/"translation"/"Bible" after, or to end the sentence
const AMBIGUOUS_NAMES = new Set(["message", "easy", "net", "passion", "pig", "web", "amp", "amplified", "good news", "basic english"])

const REQUEST = "(?:read|reading|show|see|hear|look|give|put|have|get|take|try|switch|change|go|move|display|bring|pull|open|do|use)"
const VERSION_WORD = "(?:version|translation|bible)"

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")

/** "N.I.V." & "n i v" -> "NIV" */
function joinInitials(text: string) {
    return text.replace(/\b[a-z](?:\.\s?|\s)(?:[a-z](?:\.\s?|\s))*[a-z]\b\.?/gi, (match) => {
        const letters = match.replace(/[^a-z]/gi, "")
        if (letters.length < 3) return match
        // keep the end of the sentence
        return letters.toUpperCase() + (/\.$/.test(match) ? "." : "")
    })
}

function getSpokenNames(bible: NamedBible) {
    const names = new Set<string>()
    for (const rawName of [bible.name, bible.customName]) {
        const name = (rawName || "").toLowerCase().replace(/\s+/g, " ").trim()
        if (name.length < 2) continue

        names.add(name)
        // "NIV1984" -> "NIV 1984"
        names.add(name.replace(/([a-z])(\d)/g, "$1 $2"))
        // "New International Version" -> "New International"
        const withoutVersion = name.replace(new RegExp(`\\s${VERSION_WORD}$`), "")
        if (withoutVersion.length > 2) names.add(withoutVersion)
        // "New International Version (NIV)" -> "NIV"
        const inside = name.match(/\(([^)]{2,})\)/)?.[1].trim()
        if (inside) names.add(inside)
        ;(SPOKEN_NAMES[name] || []).forEach((spoken) => names.add(spoken))
    }
    return [...names]
}

/** returns the id of the last requested translation, or null if there is no request */
export function findVersionRequest(text: string, bibles: NamedBible[]): string | null {
    const spoken = joinInitials(text).toLowerCase().replace(/[’`]/g, "'").replace(/\s+/g, " ")

    let found: { id: string; index: number; length: number } | null = null
    for (const bible of bibles) {
        for (const name of getSpokenNames(bible)) {
            const isAmbiguous = AMBIGUOUS_NAMES.has(name)
            const ending = isAmbiguous ? `(?:\\s${VERSION_WORD}\\b|\\s?[.?!]|,?\\splease\\b)` : "(?![a-z0-9])"
            // up to five words between, e.g. "read (that same verse for me) in the NIV"
            const pattern = new RegExp(`\\b${REQUEST}\\b(?:\\s(?!remember\\b|says?\\b|said\\b)[a-z0-9':-]+){0,5}?\\s(?:in|to|from|with|use|using|try)\\s(?:the\\s)?(${escapeRegExp(name)})${ending}`, "g")

            for (const match of spoken.matchAll(pattern)) {
                const index = (match.index ?? 0) + match[0].lastIndexOf(match[1])
                // the last request counts, and "NIV 1984" over "NIV"
                if (found && (found.index > index || (found.index === index && found.length >= name.length))) continue
                found = { id: bible.id, index, length: name.length }
            }
        }
    }

    if (found) return found.id

    // "NIV please", "give me NIV" or "can I have the New King James"
    for (const bible of bibles) {
        for (const name of getSpokenNames(bible)) {
            if (AMBIGUOUS_NAMES.has(name)) continue
            const escaped = escapeRegExp(name)
            const pattern = new RegExp(`(?:\\b(?:give (?:me|us)|can (?:i|we) (?:have|get|see)|let's (?:have|see|try)|show (?:me|us)|try|switch to) (?:it in )?(?:the )?|(?:^|[.?!,]\\s*)(?:the )?(?=\\S[^.?!,]*\\bplease\\b))(${escaped})(?:\\s${VERSION_WORD})?(?:,?\\splease\\b|\\s?[.?!,]|\\s?$)`, "g")
            for (const match of spoken.matchAll(pattern)) {
                if (found && (found.index > (match.index ?? 0) || (found.index === (match.index ?? 0) && found.length >= name.length))) continue
                found = { id: bible.id, index: match.index ?? 0, length: name.length }
            }
        }
    }

    if (found) return found.id

    // "give this to me in the message", "back to King James", "message Bible"
    for (const bible of bibles) {
        for (const name of getSpokenNames(bible)) {
            const escaped = escapeRegExp(name)
            const isAmbiguous = AMBIGUOUS_NAMES.has(name)
            const patterns = [`\\b(?:give|read|show|see|get)(?: me| us)? (?:this|that|it)(?: verse| scripture)?(?: to| for)?(?: me| us)? (?:in|from) the (${escaped})(?![a-z0-9])`, `\\b(?:back to|come to|over to) (?:the )?(${escaped})(?![a-z0-9])`, `\\b(${escaped}) ${VERSION_WORD}\\b(?! (?:says?|said|is|was|has|puts?|calls?|and|because|that|which|of (?!the same)))`, ...(isAmbiguous ? [] : [`\\b(?:all right|alright|okay|ok) (?:the )?(${escaped})(?![a-z0-9])(?! (?:says?|said|is|was))`])]
            for (const pattern of patterns) {
                for (const match of spoken.matchAll(new RegExp(pattern, "g"))) {
                    const index = (match.index ?? 0) + match[0].lastIndexOf(match[1])
                    if (found && (found.index > index || (found.index === index && found.length >= name.length))) continue
                    found = { id: bible.id, index, length: name.length }
                }
            }
        }
    }

    return found?.id ?? null
}
