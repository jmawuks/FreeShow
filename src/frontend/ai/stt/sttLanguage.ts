// languages the speech model can be locked to
export const STT_LANGUAGES = "ar bg cs da de el en es et fi fr he hi hr hu it ja ko lt lv nb nl nn pl pt ro ru sk sl sv th tr uk vi zh".split(" ")

const APP_LANGUAGES: { [key: string]: string } = { no: "nb", ua: "uk" }

/**
 * The spoken language, or undefined to detect it automatically.
 * Follows the app language until it is changed, as detecting can lock on to the wrong language after a quiet start.
 */
export function getSttLanguage(selected: string | undefined, appLanguage: string | undefined): string | undefined {
    if (selected === "auto") return undefined
    if (selected) return selected

    const code = (appLanguage || "en").split(/[_-]/)[0].toLowerCase()
    const language = APP_LANGUAGES[code] || code
    return STT_LANGUAGES.includes(language) ? language : undefined
}
