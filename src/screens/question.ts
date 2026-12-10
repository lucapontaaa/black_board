// Domanda iniziale dello Studente.
import { ACCEPTED_TYPES } from '../ai/attachment.ts'
import { parseRange } from '../material/plan.ts'
import type { TutorId } from '../tutors/index.ts'

/** Un Allegato scelto: il file e, per i PDF, le pagine da leggere ("" = tutte). */
export interface ChosenFile {
  file: File
  pages: string
}

export interface QuestionInput {
  question: string
  files: ChosenFile[]
  /** Codice della lingua della lezione, per esempio "it-IT". */
  languageCode: string
  /** Il Tutor che spiegherà la lezione. */
  tutor: TutorId
}

/** Limiti degli Allegati (decisi in "PDF e foto lunghi"). */
export const FILE_LIMITS = { count: 10, fileBytes: 50 * 1024 * 1024, totalBytes: 100 * 1024 * 1024 } as const

export type FileProblem =
  | { kind: 'type'; name: string }
  | { kind: 'fileSize'; name: string; mb: number }
  | { kind: 'totalSize'; mb: number }
  | { kind: 'count' }
  | { kind: 'pages'; name: string }

const mb = (bytes: number) => Math.round(bytes / 1048576)

/** Il primo problema degli Allegati, oppure null. */
export function fileProblem(files: readonly ChosenFile[]): FileProblem | null {
  if (files.length > FILE_LIMITS.count) return { kind: 'count' }
  for (const { file, pages } of files) {
    if (!ACCEPTED_TYPES.includes(file.type as (typeof ACCEPTED_TYPES)[number])) return { kind: 'type', name: file.name }
    if (file.size > FILE_LIMITS.fileBytes) return { kind: 'fileSize', name: file.name, mb: mb(file.size) }
    if (file.type === 'application/pdf' && pages.trim() && !parseRange(pages)) return { kind: 'pages', name: file.name }
  }
  const total = files.reduce((n, f) => n + f.file.size, 0)
  if (total > FILE_LIMITS.totalBytes) return { kind: 'totalSize', mb: mb(total) }
  return null
}

/** Serve una domanda scritta oppure almeno un Allegato, e Allegati validi. */
export function canSubmit(input: Pick<QuestionInput, 'question' | 'files'>): boolean {
  return (input.question.trim() !== '' || input.files.length > 0) && fileProblem(input.files) === null
}
