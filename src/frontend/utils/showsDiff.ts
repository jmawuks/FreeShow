import type { Show, Shows } from "../../types/Show"

// Shows are mutated in place, so changes can only be found by comparing against a stored signature.
// "timestamps" is ignored: it changes when a show is used, but nothing is drawn from it.

/** content signature of a show, equal for as long as nothing that can be drawn has changed */
export function getShowSignature(show: Show | undefined | null): string {
    if (!show) return ""
    const { timestamps: _timestamps, ...content } = show
    return JSON.stringify(content)
}

/** the parts of the shows that count as unsaved changes, without copying their content */
export function getShowsToSave(shows: Shows): Shows {
    const content: Shows = {}
    for (const [id, show] of Object.entries(shows)) {
        if (!show?.slides) {
            content[id] = show
            continue
        }

        const slides: any = {}
        // undefined values are ignored by JSON.stringify
        for (const [slideId, slide] of Object.entries(show.slides)) slides[slideId] = slide ? { ...slide, id: undefined } : slide
        content[id] = { ...show, slides, timestamps: undefined, settings: undefined } as any
    }
    return content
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
