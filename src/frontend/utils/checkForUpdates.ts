import { get } from "svelte/store"
import { activePopup, alertUpdates, isDev, popupData, special } from "./../stores"
import { compareVersions, FORK_REPO, isNewerVersion, OFFICIAL_REPO, OFFICIAL_VERSION } from "./versions"

interface UpdateData {
    latestVersion: string
    changelog: string
    hasUpdate: boolean
}

// only tell once about each official version, as it can take a while until the fork has it
const OFFICIAL_SEEN_KEY = "official_version_seen"

// a new version of this fork
export function getUpdateData(currentVersion: string): Promise<UpdateData> {
    return getLatestRelease(FORK_REPO, currentVersion, true)
}

// a new official version this fork is not based on yet
export function getOfficialUpdateData(): Promise<UpdateData> {
    return getLatestRelease(OFFICIAL_REPO, OFFICIAL_VERSION, !!get(special).betaVersionAlert)
}

async function getLatestRelease(repo: string, currentVersion: string, includeBeta: boolean): Promise<UpdateData> {
    const response = await fetch(`https://api.github.com/repos/${repo}/releases`, { signal: AbortSignal.timeout(15_000) })
    if (!response.ok) throw new Error(`Could not get releases of ${repo}: ${response.status}`)
    const data = await response.json()

    const releases = data.filter((a: any) => a.draft === false && (includeBeta || a.prerelease === false))
    const latest = releases.sort((a: any, b: any) => compareVersions(b.tag_name, a.tag_name))[0]
    const latestVersion = latest?.tag_name?.replace(/^v/, "") || ""

    return {
        latestVersion,
        changelog: latest?.body || "",
        hasUpdate: !!latestVersion && isNewerVersion(latestVersion, currentVersion)
    }
}

export function getReleasePage(version: string, official: boolean) {
    return `https://github.com/${official ? OFFICIAL_REPO : FORK_REPO}/releases/tag/v${version}`
}

export async function checkForUpdates(currentVersion: string) {
    if (get(isDev) || get(alertUpdates) === false) return

    const update = await getUpdateData(currentVersion).catch(console.warn)
    if (update?.hasUpdate) {
        showUpdate(update, false)
        return
    }

    const official = await getOfficialUpdateData().catch(console.warn)
    if (!official?.hasUpdate || localStorage.getItem(OFFICIAL_SEEN_KEY) === official.latestVersion) return
    if (showUpdate(official, true)) localStorage.setItem(OFFICIAL_SEEN_KEY, official.latestVersion)
}

function showUpdate({ changelog, latestVersion }: UpdateData, official: boolean) {
    if (get(activePopup) !== null) return false

    popupData.set({ changelog, latestVersion, official })
    activePopup.set("new_update")
    return true
}
