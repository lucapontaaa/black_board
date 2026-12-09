import type { LessonRecord } from '../archive/index.ts'
import { EMPTY_PROGRESS } from '../review/index.ts'

// La repo in cui vivono le Lezioni di classe.
export const REPO = 'lucapontaaa/black_board'
export const BRANCH = 'main'

/**
 * Pagina GitHub "crea un nuovo file" nella cartella della Materia, con il nome già scritto.
 * A chi non è collaboratore GitHub crea una copia della repo e apre una pull request.
 * (La pagina "carica file" invece è bloccata a chi non ha accesso in scrittura.)
 */
export const proposeUrl = (subject: string, fileName: string) =>
  `https://github.com/${REPO}/new/${BRANCH}/lezioni/${encodeURIComponent(subject)}?filename=${encodeURIComponent(fileName)}`

/** Una Lezione da proporre alla classe: niente Allegato e niente punteggi personali. */
export function forClass(record: LessonRecord): LessonRecord {
  return { ...record, attachment: null, review: record.review ? { ...record.review, progress: { ...EMPTY_PROGRESS } } : record.review }
}
