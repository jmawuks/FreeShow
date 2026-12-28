import { describe, expect, it } from "vitest"
import type { Shows } from "../../types/Show"
import { applyShowsUpdate, ShowsDiff } from "./showsDiff"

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
