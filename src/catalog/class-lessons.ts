// Le Lezioni di classe della repo: il Catalogo e il file di ciascuna, scaricato quando si apre.
import catalog from 'virtual:class-catalog'
import { importLesson, type LessonRecord } from '../archive/index.ts'
import { classRecordId, type RawCatalog } from './catalog.ts'

/** Indirizzo pubblicato di ogni file (Vite lo copia nel sito con un nome che cambia a ogni modifica). */
const urls = import.meta.glob<string>('/lezioni/*/*.blackboard.json', { query: '?url', import: 'default', eager: true })

export const CLASS_CATALOG: RawCatalog = catalog

export async function loadClassLesson(path: string, fetchFn: typeof fetch = fetch): Promise<LessonRecord> {
  const url = urls[`/lezioni/${path}`]
  if (!url) throw new Error('Questa lezione non è più nel catalogo: ricarica la pagina.')
  const response = await fetchFn(url)
  if (!response.ok) throw new Error(`Non riesco a scaricare la lezione (errore ${response.status}).`)
  const record = importLesson(await response.text())
  return { ...record, id: classRecordId(path), attachment: null }
}
