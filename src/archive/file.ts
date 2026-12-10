// File di lezione (.blackboard.json): esportazione e importazione di una Lezione.
import { FORMAT_VERSION, LessonFormatError, parseLesson } from '../format/index.ts'
import { parseStoredReview, type Review } from '../review/index.ts'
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
  attachment?: { mimeType: string; name?: string; data: string }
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
  if (includeAttachment && record.attachment) {
    file.attachment = { mimeType: record.attachment.mimeType, name: record.attachment.name, data: record.attachment.data }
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
  const a = data.attachment
  const attachment =
    isRecord(a) && typeof a.mimeType === 'string' && typeof a.data === 'string'
      ? { mimeType: a.mimeType, data: a.data, ...(typeof a.name === 'string' ? { name: a.name } : {}) }
      : null
  return {
    id: newId(),
    savedAt: now,
    language: text(data.language) || 'it-IT',
    question: text(data.question),
    lesson,
    provider: text(data.provider),
    model: text(data.model),
    attachment,
    ...(isTutorId(data.tutor) ? { tutor: data.tutor } : {}),
    review: parseStoredReview(data.review, lesson.steps.length),
  }
}

/** Dimensione dell'Allegato in byte, dal base64. */
export function attachmentBytes(record: Pick<LessonRecord, 'attachment'>): number {
  const data = record.attachment?.data ?? ''
  return Math.floor((data.length * 3) / 4) - (data.endsWith('==') ? 2 : data.endsWith('=') ? 1 : 0)
}
