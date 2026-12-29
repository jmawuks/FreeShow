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
    usia: "hosea",
    choronomy: "deuteronomy",
    deutronomy: "deuteronomy",
    duteronomy: "deuteronomy",
    osea: "hosea",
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
const NUMBER = "(?:\\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|[a-z]+teen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)"
// "John for verse two" is a number, "find that verse for me" and "a key of revelation for tonight" is not
const NOT_FOUR = `for(?!\\s*,?\\s*(?:chapter|verses?|and|to|through|${NUMBER})(?!\\p{L}))`
const MISHEARING_REGEX = new RegExp(`(?<!\\p{L})(?!${NOT_FOUR})(${KEYS.join("|")})(?!\\p{L})`, "giu")
// "Philippians four sex"
const SIX_REGEX = new RegExp(`(?<!\\p{L})((?:chapter|verses?|${NUMBER})[\\s,]+)(?:sex|sicks|sick)(?!\\p{L})`, "giu")

export function normalizeMishearings(text: string): string {
    return text
        .toLowerCase()
        .replace(SIX_REGEX, "$1six")
        .replace(MISHEARING_REGEX, (match) => COMMON_MISHEARINGS[match.toLowerCase()] || match)
}
