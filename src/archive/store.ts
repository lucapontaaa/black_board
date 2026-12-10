// Archivio delle lezioni nel browser (IndexedDB), con una versione in memoria per i test.
import { normalizeRecord, type LessonRecord } from './record.ts'

export interface LessonStore {
  /** Dalla più recente. */
  list(): Promise<LessonRecord[]>
  get(id: string): Promise<LessonRecord | undefined>
  put(record: LessonRecord): Promise<void>
  remove(id: string): Promise<void>
}

const DB_NAME = 'black_board'
const DB_VERSION = 1
const STORE = 'lessons'

const newestFirst = (a: LessonRecord, b: LessonRecord) => b.savedAt - a.savedAt

const done = <T>(request: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('Errore dell’archivio del browser.'))
  })

export class IndexedDbStore implements LessonStore {
  private db: Promise<IDBDatabase> | null = null
  private readonly factory: IDBFactory

  constructor(factory: IDBFactory = globalThis.indexedDB) {
    this.factory = factory
  }

  private open(): Promise<IDBDatabase> {
    this.db ??= new Promise((resolve, reject) => {
      if (!this.factory) return reject(new Error('Questo browser non può salvare le lezioni (IndexedDB assente).'))
      const request = this.factory.open(DB_NAME, DB_VERSION)
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE, { keyPath: 'id' })
      }
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error ?? new Error('Non riesco ad aprire l’archivio del browser.'))
    })
    return this.db
  }

  private async store(mode: IDBTransactionMode): Promise<IDBObjectStore> {
    return (await this.open()).transaction(STORE, mode).objectStore(STORE)
  }

  async list(): Promise<LessonRecord[]> {
    const all = await done((await this.store('readonly')).getAll() as IDBRequest<LessonRecord[]>)
    return all.map(normalizeRecord).sort(newestFirst)
  }

  async get(id: string): Promise<LessonRecord | undefined> {
    const record = await done((await this.store('readonly')).get(id) as IDBRequest<LessonRecord | undefined>)
    return record && normalizeRecord(record)
  }

  async put(record: LessonRecord): Promise<void> {
    await done((await this.store('readwrite')).put(record))
  }

  async remove(id: string): Promise<void> {
    await done((await this.store('readwrite')).delete(id))
  }
}

export class MemoryStore implements LessonStore {
  private readonly records = new Map<string, LessonRecord>()

  async list() {
    return [...this.records.values()].sort(newestFirst)
  }
  async get(id: string) {
    return this.records.get(id)
  }
  async put(record: LessonRecord) {
    this.records.set(record.id, structuredClone(record))
  }
  async remove(id: string) {
    this.records.delete(id)
  }
}
