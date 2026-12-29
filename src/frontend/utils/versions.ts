// this app is a fork: it updates from FORK_REPO, and tells when OFFICIAL_REPO has something newer
export const FORK_REPO = "jmawuks/FreeShow"
export const OFFICIAL_REPO = "ChurchApps/FreeShow"

// the official version this fork is based on, change it when merging a newer one
// (the version in package.json is the fork's own: "1.6.9-fork.1", "1.6.9-fork.2", ...)
export const OFFICIAL_VERSION = "1.6.9-beta.1"

export function isNewerVersion(version: string, than: string) {
    return compareVersions(version, than) > 0
}

// "1.6.9-beta.1" < "1.6.9-beta.2" < "1.6.9" < "1.7.0"
export function compareVersions(a: string, b: string) {
    const [mainA, preA] = splitVersion(a)
    const [mainB, preB] = splitVersion(b)

    const main = compareParts(mainA, mainB)
    if (main) return main

    // a finished version is newer than its betas
    if (!preA.length || !preB.length) return preB.length - preA.length
    return compareParts(preA, preB)
}

function splitVersion(version: string) {
    const [main, ...pre] = version.replace(/^v/, "").split("-")
    return [main.split("."), pre.length ? pre.join("-").split(".") : []]
}

function compareParts(a: string[], b: string[]) {
    for (let i = 0; i < Math.max(a.length, b.length); i++) {
        if (a[i] === b[i]) continue
        if (a[i] === undefined) return -1
        if (b[i] === undefined) return 1

        const difference = Number(a[i]) - Number(b[i])
        if (difference) return isNaN(difference) ? (a[i] > b[i] ? 1 : -1) : difference
    }

    return 0
}
