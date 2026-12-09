// Catalogo delle Lezioni di classe: materie, ricerca e ordinamento.

export interface Subject {
  /** Nome della cartella in `lezioni/`. */
  id: string
  name: string
}

export interface CatalogEntry {
  /** Percorso dentro `lezioni/`, per esempio "segnali/filtro-di-wiener.blackboard.json". */
  path: string
  subject: string
  title: string
  question: string
  language: string
  steps: number
  hasReview: boolean
  /** 0 se il file non lo dice. */
  exportedAt: number
}

export interface RawCatalog {
  subjects: Subject[]
  lessons: CatalogEntry[]
}

/** Minuscole e senza accenti: "Potenziale d'azione" si trova anche scrivendo "potenziale d azione". */
export function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

/** Lezioni della materia scelta (null: tutte) che contengono tutte le parole cercate; le più recenti in alto. */
export function searchCatalog(lessons: readonly CatalogEntry[], subject: string | null, query: string): CatalogEntry[] {
  const words = normalize(query).split(' ').filter(Boolean)
  return lessons
    .filter((l) => subject === null || l.subject === subject)
    .filter((l) => {
      const text = normalize(`${l.title} ${l.question}`)
      return words.every((w) => text.includes(w))
    })
    .sort((a, b) => b.exportedAt - a.exportedAt || a.title.localeCompare(b.title))
}

/** Identificativo della copia in "Le mie lezioni": sempre lo stesso per la stessa Lezione di classe. */
export const classRecordId = (path: string) => `class:${path}`
export const isClassRecord = (id: string) => id.startsWith('class:')
