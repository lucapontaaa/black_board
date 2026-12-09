// Una Lezione salvata nell'Archivio del browser, con tutto ciò che serve per riaprirla ed esportarla.
import type { Attachment } from '../ai/index.ts'
import type { Lesson } from '../format/index.ts'
import type { Review } from '../review/index.ts'

export interface LessonRecord {
  id: string
  /** Millisecondi dal 1970, per ordinare le lezioni. */
  savedAt: number
  /** Codice della lingua della lezione, per esempio "it-IT". */
  language: string
  /** La Domanda iniziale dello Studente. */
  question: string
  lesson: Lesson
  /** Servizio e modello che hanno scritto la lezione (vuoti per le lezioni importate senza). */
  provider: string
  model: string
  /** L'Allegato usato per generarla, se c'era. */
  attachment: Attachment | null
  /** Appunti e Quiz, se lo Studente ha chiesto il Ripasso. */
  review?: Review | null
}

export function newId(): string {
  return globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}
