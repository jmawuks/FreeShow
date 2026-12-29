import { get } from "svelte/store"
import { uid } from "uid"
import type { Item, Line, Show } from "../../../../types/Show"
import { ShowObj } from "../../../classes/Show"
import { activeProject, outLocked } from "../../../stores"
import { DEFAULT_ITEM_STYLE } from "../../edit/scripts/itemHelpers"
import { history } from "../../helpers/history"
import { setOutput } from "../../helpers/output"
import { checkName } from "../../helpers/show"

export interface StrongsEntry {
    id: string
    word: string
    transliteration: string
    pronunciation: string
    definition: string
    usage: string
    derivation: string
}

type Dictionary = { [id: string]: string[] }
const dictionaries: { [language: string]: Promise<Dictionary> } = {}

// only loaded when needed, as they are quite large
function loadDictionary(language: "hebrew" | "greek") {
    if (!dictionaries[language]) {
        dictionaries[language] = fetch(`./assets/strongs/${language}.json`).then((response) => response.json())
        // allow trying again
        dictionaries[language].catch(() => delete dictionaries[language])
    }
    return dictionaries[language]
}

/** "H853 H1254" -> entries, numbers with no definition are included with just the ID */
export async function getStrongsEntries(ids: string): Promise<StrongsEntry[]> {
    const uniqueIds = [...new Set(ids.split(" ").filter(Boolean))]
    return Promise.all(
        uniqueIds.map(async (id) => {
            const dictionary = await loadDictionary(id[0] === "G" ? "greek" : "hebrew")
            const [word = "", transliteration = "", pronunciation = "", definition = "", usage = "", derivation = ""] = dictionary[id] || []
            return { id, word, transliteration, pronunciation, definition, usage, derivation }
        })
    )
}

export function getStrongsSlideItem(entry: StrongsEntry): Item {
    const line = (value: string, size: number, style = ""): Line => ({ align: "", text: [{ value, style: `font-size:${size}px;${style}` }] })

    const lines = [line([entry.word, entry.transliteration].filter(Boolean).join("  ·  ") || entry.id, 120, "font-weight:bold;")]
    if (entry.definition || entry.usage) lines.push(line(entry.definition || entry.usage, 70))
    lines.push(line(`Strong's ${entry.id}`, 40, "opacity:0.7;"))

    return { type: "text", style: DEFAULT_ITEM_STYLE, align: "", auto: true, textFit: "shrinkToFit", lines } as Item
}

export function presentStrongs(entry: StrongsEntry) {
    if (get(outLocked)) return
    setOutput("slide", { id: "tempText", tempItems: [getStrongsSlideItem(entry)] })
}

export function createStrongsShow(entry: StrongsEntry) {
    const slideId = uid()
    const layoutId = uid()
    const name = [entry.transliteration || entry.word, entry.id].filter(Boolean).join(" - ")

    const show: Show = new ShowObj(false, "presentation", layoutId, Date.now(), false)
    show.name = checkName(name)
    show.slides = { [slideId]: { group: name, color: null, settings: {}, notes: entry.usage, items: [getStrongsSlideItem(entry)] } }
    show.layouts = { [layoutId]: { name: "", notes: "", slides: [{ id: slideId }] } }

    history({ id: "UPDATE", newData: { data: show, remember: { project: get(activeProject) } }, location: { page: "show", id: "show" } })
}
