import type { AiSettings } from "../../../types/ai/AiSettings"

type ScriptureSettings = Required<NonNullable<AiSettings["scripture"]>>

// a verse that is named or read can show by itself, a word is something the operator chooses
export const DEFAULT_SCRIPTURE_SETTINGS: ScriptureSettings = { confidence: "named", described: "auto", reading: "auto", words: "ask" }

/** what is chosen in the settings, or the default for anything not changed */
export function getAiScriptureSettings(settings: AiSettings | undefined | null): ScriptureSettings {
    const chosen = Object.fromEntries(Object.entries(settings?.scripture || {}).filter(([, value]) => value))
    return { ...DEFAULT_SCRIPTURE_SETTINGS, ...chosen }
}
