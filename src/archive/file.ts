// File di lezione (.blackboard.json): esportazione e importazione di una Lezione.
import { FORMAT_VERSION, LessonFormatError, parseLesson } from '../format/index.ts'
import { parseStoredReview, type Review } from '../review/index.ts'
import { parseMaterialNotes, type MaterialNotes } from '../material/notes.ts'
import { isTutorId, type TutorId } from '../tutors/index.ts'
import { newId, type LessonRecord } from './record.ts'

export const FILE_KIND = 'black_board.lesson'
export const FILE_EXTENSION = '.blackboard.json'
/** Allegato incluso nel file al massimo di questa dimensione (in base64 diventa circa 27 MB). */
export const MAX_FILE_ATTACHMENT_BYTES = 20 * 1024 * 1024

export interface LessonFile {
  kind: typeof FILE_KIND
  version: number
  title: string
  language: string
  question: string
  provider: string
  model: string
  steps: LessonRecord['lesson']['steps']
  /** Il Tutor della lezione. Facoltativo: i file di prima dei Tutor restano validi. */
  tutor?: TutorId
  /** Gli Allegati, solo se lo Studente li include. I file di prima avevano un solo `attachment`. */
  attachments?: { mimeType: string; name?: string; data: string }[]
  /** Gli Appunti del materiale (testo): viaggiano sempre, così chi importa può rispiegare senza i file. */
  materialNotes?: MaterialNotes
  /** Campo facoltativo: i file senza Ripasso restano validi. */
  review?: Review
  /** Quando è stato esportato (ms dal 1970): ordina il Catalogo. Facoltativo. */
  exportedAt?: number
}

export class LessonFileError extends Error {
  override name = 'LessonFileError'
}

/** Il file è pensato per essere letto anche da una persona: JSON indentato. */
export function exportLesson(record: LessonRecord, includeAttachment: boolean, now = Date.now()): string {
  const file: LessonFile = {
    kind: FILE_KIND,
    version: FORMAT_VERSION,
    title: record.lesson.title,
    language: record.language,
    question: record.question,
    provider: record.provider,
    model: record.model,
    steps: record.lesson.steps,
    exportedAt: now,
  }
  if (record.tutor) file.tutor = record.tutor
  if (record.review) file.review = record.review
  if (record.materialNotes) file.materialNotes = record.materialNotes
  if (includeAttachment && record.attachments.length > 0) {
    file.attachments = record.attachments.map((a) => ({ mimeType: a.mimeType, name: a.name, data: a.data }))
  }
  return JSON.stringify(file, null, 2)
}

export function fileName(title: string): string {
  const slug = title
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
  return `${slug || 'lezione'}${FILE_EXTENSION}`
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null
const text = (v: unknown) => (typeof v === 'string' ? v : '')

/** La stessa lezione: stessa Domanda e stessi passi (per non importare due volte lo stesso file). */
export function sameLesson(a: Pick<LessonRecord, 'question' | 'lesson'>, b: Pick<LessonRecord, 'question' | 'lesson'>): boolean {
  return a.question === b.question && canonical(a.lesson) === canonical(b.lesson)
}

/** JSON con le chiavi in ordine: due oggetti uguali danno lo stesso testo anche se costruiti in modo diverso. */
const canonical = (v: unknown): string =>
  JSON.stringify(v, (_, x: unknown) =>
    isRecord(x) && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x,
  )

/** Legge un file di lezione e ne fa un nuovo elemento dell'Archivio. */
export function importLesson(content: string, now = Date.now()): LessonRecord {
  let data: unknown
  try {
    data = JSON.parse(content)
  } catch {
    throw new LessonFileError('Il file non è un file di lezione: non è JSON valido.')
  }
  if (!isRecord(data) || data.kind !== FILE_KIND) throw new LessonFileError('Il file non è un file di lezione di black_board.')
  if (typeof data.version !== 'number' || data.version > FORMAT_VERSION) {
    throw new LessonFileError('Questa lezione è stata salvata con una versione più nuova del sito: ricarica la pagina e riprova.')
  }
  let lesson
  try {
    lesson = parseLesson({ title: data.title, steps: data.steps })
  } catch (error) {
    if (error instanceof LessonFormatError) throw new LessonFileError(`La lezione nel file non è valida: ${error.message}`)
    throw error
  }
  const readAttachment = (a: unknown) =>
    isRecord(a) && typeof a.mimeType === 'string' && typeof a.data === 'string'
      ? [{ mimeType: a.mimeType, data: a.data, ...(typeof a.name === 'string' ? { name: a.name } : {}) }]
      : []
  const attachments = Array.isArray(data.attachments) ? data.attachments.flatMap(readAttachment) : readAttachment(data.attachment)
  const materialNotes = parseMaterialNotes(data.materialNotes)
  return {
    id: newId(),
    savedAt: now,
    language: text(data.language) || 'it-IT',
    question: text(data.question),
    lesson,
    provider: text(data.provider),
    model: text(data.model),
    attachments,
    ...(materialNotes ? { materialNotes } : {}),
    ...(isTutorId(data.tutor) ? { tutor: data.tutor } : {}),
    review: parseStoredReview(data.review, lesson.steps.length),
  }
}

/** Esito dell'importazione di più file insieme. */
export interface ImportResult {
  imported: LessonRecord[]
  /** Lezioni che erano già in "Le mie lezioni" o ripetute tra i file scelti. */
  alreadyThere: LessonRecord[]
  failed: { name: string; error: string }[]
}

/** Legge più file di lezione; salta quelle già presenti e i doppioni tra i file stessi. */
export function importLessons(
  files: readonly { name: string; content: string }[],
  existing: readonly Pick<LessonRecord, 'question' | 'lesson'>[],
  now = Date.now(),
): ImportResult {
  const result: ImportResult = { imported: [], alreadyThere: [], failed: [] }
  for (const file of files) {
    let record: LessonRecord
    try {
      record = importLesson(file.content, now)
    } catch (error) {
      result.failed.push({ name: file.name, error: error instanceof Error ? error.message : String(error) })
      continue
    }
    if ([...existing, ...result.imported].some((r) => sameLesson(r, record))) result.alreadyThere.push(record)
    else result.imported.push(record)
  }
  return result
}

/** Dimensione degli Allegati in byte, dal base64. */
export function attachmentBytes(record: Pick<LessonRecord, 'attachments'>): number {
  return record.attachments.reduce((n, a) => n + Math.floor((a.data.length * 3) / 4) - (a.data.endsWith('==') ? 2 : a.data.endsWith('=') ? 1 : 0), 0)
}
