export const COMMON_MISHEARINGS: Record<string, string> = {
    // Phonetic & ASR Mishearings
    palm: "psalm",
    palms: "psalms",
    genes: "genesis",
    joan: "jonah",
    ask: "exodus",
    genius: "genesis",
    exit: "exodus",
    josh: "joshua",
    ester: "esther",
    proverb: "proverbs",
    jeremy: "jeremiah",
    lamentation: "lamentations",
    jose: "joseph",
    hose: "hosea",
    jewel: "joel",
    mica: "micah",
    johny: "john",
    romance: "romans",
    corinthian: "corinthians",
    galatian: "galatians",
    ephesian: "ephesians",
    colossian: "colossians",
    collisions: "colossians",
    philman: "philemon",
    philamon: "philemon",
    filman: "philemon",
    hebrew: "hebrews",
    revelations: "revelation",
    revolution: "revelation",
    revolutions: "revelation",

    // Common Book Abbreviations
    mat: "matthew",
    matt: "matthew",
    gen: "genesis",
    ex: "exodus",
    lev: "leviticus",
    num: "numbers",
    deut: "deuteronomy",
    sam: "samuel",
    ps: "psalms",
    psa: "psalms",
    prov: "proverbs",
    eccl: "ecclesiastes",
    isa: "isaiah",
    jer: "jeremiah",
    dan: "daniel",
    hos: "hosea",
    hab: "habakkuk",
    zeph: "zephaniah",
    hag: "haggai",
    zech: "zechariah",
    mal: "malachi",
    rom: "romans",
    cor: "corinthians",
    gal: "galatians",
    eph: "ephesians",
    phil: "philippians",
    col: "colossians",
    thess: "thessalonians",
    tim: "timothy",
    heb: "hebrews",
    rev: "revelation",

    // Ordinal Number Mishearings
    thirst: "first",
    sec: "second",
    turd: "third",
    ford: "fourth",
    for: "four",

    // Other Mishearings
    cha: "chapter"
}

const KEYS = Object.keys(COMMON_MISHEARINGS).sort((a, b) => b.length - a.length)
// "find that verse for me" is not verse four
const NOT_FOUR = "for(?=\\s+(?:me|us|you|him|her|them|it|the|a|an|my|your|his|our|their|this|that|these|those|all|everyone|everybody|god|so|in)(?!\\p{L}))"
const MISHEARING_REGEX = new RegExp(`(?<!\\p{L})(?!${NOT_FOUR})(${KEYS.join("|")})(?!\\p{L})`, "giu")

export function normalizeMishearings(text: string): string {
    return text.toLowerCase().replace(MISHEARING_REGEX, (match) => COMMON_MISHEARINGS[match.toLowerCase()] || match)
}
