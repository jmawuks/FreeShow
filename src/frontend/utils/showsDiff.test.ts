import { describe, expect, it } from "vitest"
import type { Shows } from "../../types/Show"
import { applyShowsUpdate, getShowsToSave, ShowsDiff } from "./showsDiff"

const show = (name: string) => ({ name, timestamps: { created: 1, modified: 1, used: null }, slides: { a: { items: [] } } }) as any

describe("ShowsDiff", () => {
    it("reports everything first, then nothing while unchanged", () => {
        const diff = new ShowsDiff()
        const shows: Shows = { x: show("X"), y: show("Y") }
        expect(Object.keys(diff.update(shows)!.changed)).toEqual(["x", "y"])
        expect(diff.update(shows)).toBeNull()
    })

    it("finds a show that was mutated in place", () => {
        const diff = new ShowsDiff()
        const shows: Shows = { x: show("X"), y: show("Y") }
        diff.update(shows)
        shows.y.slides.a.items.push({ style: "" } as any)
        expect(diff.update(shows)).toEqual({ changed: { y: shows.y }, removed: [] })
    })

    it("ignores usage timestamps", () => {
        const diff = new ShowsDiff()
        const shows: Shows = { x: show("X") }
        diff.update(shows)
        shows.x.timestamps.used = 5
        expect(diff.update(shows)).toBeNull()
    })

    it("removes and re-adds shows", () => {
        const diff = new ShowsDiff()
        const shows: Shows = { x: show("X"), y: show("Y") }
        diff.update(shows)
        const y = shows.y
        delete shows.y
        expect(diff.update(shows)).toEqual({ changed: {}, removed: ["y"] })
        shows.y = y
        expect(diff.update(shows)).toEqual({ changed: { y }, removed: [] })
    })

    it("applies an update without touching other shows", () => {
        const shows: Shows = { x: show("X"), y: show("Y") }
        const updated = applyShowsUpdate(shows, { changed: { z: show("Z") }, removed: ["y"] })
        expect(Object.keys(updated)).toEqual(["x", "z"])
        expect(updated.x).toBe(shows.x)
    })
})

describe("getShowsToSave", () => {
    const loaded = () => ({ x: { ...show("X"), settings: { activeLayout: "1" }, slides: { a: { id: "a", group: "Verse", items: [] } } }, empty: {} }) as any
    const saved = (shows: Shows) => JSON.stringify(getShowsToSave(shows))

    it("ignores timestamps, settings and slide ids", () => {
        const shows = loaded()
        const before = saved(shows)
        shows.x.timestamps.used = 5
        shows.x.settings.activeLayout = "2"
        delete shows.x.slides.a.id
        expect(saved(shows)).toBe(before)
    })

    it("finds changed content", () => {
        const shows = loaded()
        const before = saved(shows)
        shows.x.slides.a.group = "Chorus"
        expect(saved(shows)).not.toBe(before)
    })

    it("does not change the shows", () => {
        const shows = loaded()
        getShowsToSave(shows)
        expect(shows).toEqual(loaded())
    })
})
