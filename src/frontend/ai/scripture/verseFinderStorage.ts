import type { FinderIndex } from "./verseFinder"

// Reading many Bibles takes a while, so the finished index is kept for the next time

const DATABASE = "verseFinder"
const STORE = "index"
// change this when words are indexed in another way
const VERSION = 1
// a Bible might have been edited
const MAX_AGE = 30 * 24 * 60 * 60 * 1000

interface StoredIndex {
    key: string
    created: number
    index: FinderIndex
}

export const getIndexKey = (bibles: { id: string; name: string }[]) => JSON.stringify([VERSION, bibles.map((a) => [a.id, a.name])])
export const isUsable = (stored: StoredIndex | undefined, key: string, now = Date.now()) => !!stored?.index && stored.key === key && now - stored.created < MAX_AGE

function open(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open(DATABASE, 1)
        request.onupgradeneeded = () => request.result.createObjectStore(STORE)
        request.onsuccess = () => resolve(request.result)
        request.onerror = () => reject(request.error)
    })
}

async function run<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
    const database = await open()
    try {
        return await new Promise<T>((resolve, reject) => {
            const transaction = database.transaction(STORE, mode)
            const request = action(transaction.objectStore(STORE))
            transaction.oncomplete = () => resolve(request.result)
            transaction.onerror = transaction.onabort = () => reject(transaction.error)
        })
    } finally {
        database.close()
    }
}

export async function loadStoredIndex(key: string): Promise<FinderIndex | null> {
    try {
        const stored = await run<StoredIndex | undefined>("readonly", (store) => store.get("latest"))
        return stored && isUsable(stored, key) ? stored.index : null
    } catch (err) {
        console.warn("Could not read the stored verse finder:", err)
        return null
    }
}

export async function storeIndex(key: string, index: FinderIndex) {
    try {
        await run("readwrite", (store) => store.put({ key, created: Date.now(), index }, "latest"))
    } catch (err) {
        console.warn("Could not store the verse finder:", err)
    }
}
