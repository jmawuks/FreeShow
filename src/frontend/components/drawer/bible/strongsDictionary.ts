import { get } from "svelte/store"
import { uid } from "uid"
import type { Output } from "../../../../types/Output"
import type { Show, Template } from "../../../../types/Show"
import { ShowObj } from "../../../classes/Show"
import { activeProject, outLocked, scriptureSettings, styles, templates } from "../../../stores"
import { translateText } from "../../../utils/language"
import { clone } from "../../helpers/array"
import { history } from "../../helpers/history"
import { getAllNormalOutputs, setOutput } from "../../helpers/output"
import { checkName } from "../../helpers/show"
import { fillStrongsItems, getRootIds, getStrongsTemplate, getStrongsTemplateId, isLowerThird, type StrongsValues } from "./strongsTemplates"

export interface StrongsEntry {
    id: string
    word: string
    transliteration: string
    pronunciation: string
    definition: string
    usage: string
    derivation: string
    root: string // the words it comes from, with their meaning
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

// remove markers from the printed dictionary: "[idiom] break, + wrestle, {father};"
const cleanText = (text: string) =>
    text
        .replace(/\[(?:idiom|phrase|round)\]|[{}]/g, "")
        .replace(/(^|\s)[+×]\s/g, "$1")
        .replace(/\s+/g, " ")
        .replace(/[;:\s]+$/, "")
        .trim()

/** "H853 H1254" -> entries, numbers with no definition are included with just the ID */
export async function getStrongsEntries(ids: string): Promise<StrongsEntry[]> {
    const uniqueIds = [...new Set(ids.split(" ").filter(Boolean))]
    return Promise.all(
        uniqueIds.map(async (id) => {
            const entry = await getEntry(id)
            const roots = await Promise.all(getRootIds(id, entry.derivation).map(getEntry))
            const root = roots
                .filter((a) => a.word && a.definition)
                .map((a) => `${a.word} ${a.transliteration}: ${a.definition}`)
                .join(" + ")
            return { ...entry, root }
        })
    )
}

async function getEntry(id: string) {
    const dictionary = await loadDictionary(id[0] === "G" ? "greek" : "hebrew")
    const [word = "", transliteration = "", pronunciation = "", definition = "", usage = "", derivation = ""] = dictionary[id] || []
    return { id, word, transliteration, pronunciation, definition: cleanText(definition), usage: cleanText(usage), derivation: cleanText(derivation) }
}

export interface StrongsContext {
    word?: string
    reference?: string
    version?: string
    verse?: { before: string; word: string; after: string } | null
}

export function getStrongsValues(entry: StrongsEntry, { word = "", reference = "", version = "", verse }: StrongsContext, definition = entry.definition || entry.usage): StrongsValues {
    return {
        strongs_word: entry.word || entry.id,
        strongs_transliteration: entry.transliteration,
        strongs_pronunciation: entry.pronunciation,
        strongs_definition: definition,
        strongs_usage: entry.usage,
        strongs_origin: entry.derivation,
        strongs_root: entry.root,
        strongs_number: entry.id,
        strongs_language: translateText(entry.id[0] === "G" ? "scripture.strongs_greek" : "scripture.strongs_hebrew"),
        strongs_translated: verse?.word || word,
        strongs_reference: reference,
        strongs_name: version,
        strongs_verse: verse ? verse.before + verse.word + verse.after : "",
        strongs_verse_before: verse?.before || "",
        strongs_verse_word: verse?.word || "",
        strongs_verse_after: verse?.after || ""
    }
}

/** the outputs can look different, those with the same style share the template (the order never depends on the template, as it is used to choose them) */
export function getStrongsTargets(outputs: Output[]) {
    const targets: { styleId: string; name: string }[] = []
    outputs.forEach(({ style, name }) => {
        const styleId = get(styles)[style || ""] ? style || "" : ""
        const existing = targets.find((a) => a.styleId === styleId)
        if (existing) existing.name += `, ${name}`
        else targets.push({ styleId, name })
    })
    return targets
}

export function getStyleStrongsTemplateId(styleId: string) {
    return getStrongsTemplateId(get(styles)[styleId], get(templates), get(scriptureSettings).strongsTemplate)
}

export function setStrongsTemplate(styleId: string, templateId: string) {
    if (get(styles)[styleId]) {
        styles.update((a) => {
            a[styleId] = { ...a[styleId], templateStrongs: templateId }
            return a
        })
    } else scriptureSettings.update((a) => ({ ...a, strongsTemplate: templateId }))
}

function getMainTemplateId() {
    const templateIds = getStrongsTargets(getAllNormalOutputs()).map((a) => getStyleStrongsTemplateId(a.styleId))
    // used for new shows, that should not be a lower third
    return templateIds.find((id) => !isLowerThird(getStrongsTemplate(id, get(templates)))) || templateIds[0] || getStyleStrongsTemplateId("")
}

export function presentStrongs(values: StrongsValues) {
    if (get(outLocked)) return

    // each output will use its own template, based on the values
    const tempItems = fillStrongsItems(getStrongsTemplate(getMainTemplateId(), get(templates)).items, values)
    setOutput("slide", { id: "tempText", tempItems, customDynamicValues: values, settings: { strongsTemplate: get(scriptureSettings).strongsTemplate } })
}

export function createStrongsShow(values: StrongsValues) {
    const { items, settings } = getStrongsTemplate(getMainTemplateId(), get(templates))
    const slideId = uid()
    const layoutId = uid()
    const name = [values.strongs_transliteration || values.strongs_word, values.strongs_number].filter(Boolean).join(" - ")

    const show: Show = new ShowObj(false, "presentation", layoutId, Date.now(), false)
    show.name = checkName(name)
    show.slides = {
        [slideId]: {
            group: name,
            color: null,
            settings: settings?.backgroundColor ? { color: settings.backgroundColor } : {},
            notes: values.strongs_usage,
            items: fillStrongsItems(items, values),
            customDynamicValues: values
        }
    }
    show.layouts = { [layoutId]: { name: "", notes: "", slides: [{ id: slideId }] } }

    if (settings?.backgroundPath) {
        const mediaId = uid(5)
        show.media = { [mediaId]: { path: settings.backgroundPath, loop: true, muted: true } }
        show.layouts[layoutId].slides[0].background = mediaId
    }

    history({ id: "UPDATE", newData: { data: show, remember: { project: get(activeProject) } }, location: { page: "show", id: "show" } })
}

/** make a copy that can be changed freely */
export function duplicateStrongsTemplate(templateId: string) {
    const template: Template = clone(getStrongsTemplate(templateId, get(templates)))
    delete template.isDefault
    template.name = `${translateText(template.name)} 2`
    template.modified = Date.now()

    const id = uid()
    templates.update((a) => ({ ...a, [id]: template }))
    return id
}
