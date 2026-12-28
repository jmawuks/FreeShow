import type { Show, Shows } from "../../types/Show"

// Shows are mutated in place, so changes can only be found by comparing against a stored signature.
// "timestamps" is ignored: it changes when a show is used, but nothing is drawn from it.

/** content signature of a show, equal for as long as nothing that can be drawn has changed */
export function getShowSignature(show: Show | undefined | null): string {
    if (!show) return ""
    const { timestamps: _timestamps, ...content } = show
    return JSON.stringify(content)
}

export type ShowsUpdate = { changed: Shows; removed: string[] }

/** finds the shows that changed since the last call */
export class ShowsDiff {
    private signatures = new Map<string, string>()

    /** returns null if nothing changed */
    update(shows: Shows): ShowsUpdate | null {
        const changed: Shows = {}
        const removed: string[] = []

        for (const [id, show] of Object.entries(shows)) {
            const signature = getShowSignature(show)
            if (this.signatures.get(id) === signature) continue
            this.signatures.set(id, signature)
            changed[id] = show
        }

        for (const id of [...this.signatures.keys()]) {
            if (id in shows) continue
            this.signatures.delete(id)
            removed.push(id)
        }

        return Object.keys(changed).length || removed.length ? { changed, removed } : null
    }
}

export function applyShowsUpdate(shows: Shows, { changed, removed }: ShowsUpdate): Shows {
    const updated = { ...shows, ...changed }
    removed.forEach((id) => delete updated[id])
    return updated
}
