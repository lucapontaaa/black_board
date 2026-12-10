// Controllo delle Lezioni di classe: gira a ogni pull request (npm run check).
// Un file rotto, con un Allegato o fuori da una Materia fa fallire il controllo.
import { describe, expect, it } from 'vitest'
import { importLesson } from '../archive/index.ts'
import { CLASS_CATALOG, loadClassLesson, searchCatalog, type CatalogEntry } from './index.ts'

const files = import.meta.glob<string>('/lezioni/**/*.json', { query: '?raw', import: 'default', eager: true })
const lessonFiles = Object.entries(files).filter(([path]) => path.endsWith('.blackboard.json'))

describe('lezioni di classe nella repo', () => {
  it('ci sono le materie, ognuna con il suo nome', () => {
    expect(CLASS_CATALOG.subjects.map((s) => s.id)).toEqual(expect.arrayContaining(['neuroanatomia-scienze-cognitive', 'segnali']))
    for (const s of CLASS_CATALOG.subjects) expect(s.name.trim(), s.id).not.toBe('')
  })

  it.each(lessonFiles)('%s si legge, sta in una materia e non ha allegato', (path, content) => {
    const parts = path.split('/')
    expect(parts, 'il file va dentro lezioni/<materia>/').toHaveLength(4)
    expect(CLASS_CATALOG.subjects.some((s) => s.id === parts[2]), `la materia "${parts[2]}" non ha materia.json`).toBe(true)
    const record = importLesson(content)
    expect(record.attachments, 'le lezioni di classe non hanno allegato: esportala senza').toEqual([])
  })

  it('il catalogo elenca ogni file', () => {
    expect(CLASS_CATALOG.lessons.map((l) => `/lezioni/${l.path}`).sort()).toEqual(lessonFiles.map(([p]) => p).sort())
  })

  it('la prima lezione di classe è quella d’esempio, con il ripasso', async () => {
    const entry = CLASS_CATALOG.lessons.find((l) => l.subject === 'neuroanatomia-scienze-cognitive')!
    expect(entry).toMatchObject({ title: "Il potenziale d'azione", hasReview: true, steps: 5 })
    const content = files[`/lezioni/${entry.path}`]
    const record = await loadClassLesson(entry.path, (async () => new Response(content)) as unknown as typeof fetch)
    expect(record.id).toBe(`class:${entry.path}`)
    expect(record.review?.quiz.multipleChoice.length).toBeGreaterThan(0)
  })
})

describe('ricerca nel catalogo', () => {
  const entry = (fields: Partial<CatalogEntry>): CatalogEntry => ({
    path: 'a/x.blackboard.json',
    subject: 'a',
    title: 'T',
    question: '',
    language: 'it-IT',
    steps: 3,
    hasReview: false,
    exportedAt: 0,
    ...fields,
  })
  const lessons = [
    entry({ title: "Il potenziale d'azione", subject: 'neuro', exportedAt: 1 }),
    entry({ title: 'Filtro di Wiener', question: 'Come si stima un segnale nel rumore?', subject: 'segnali', exportedAt: 3 }),
    entry({ title: 'Trasformata di Fourier', subject: 'segnali', exportedAt: 2 }),
  ]

  it('per materia, dalla più recente', () => {
    expect(searchCatalog(lessons, 'segnali', '').map((l) => l.title)).toEqual(['Filtro di Wiener', 'Trasformata di Fourier'])
    expect(searchCatalog(lessons, null, '')).toHaveLength(3)
  })

  it('cerca nel titolo e nella domanda, senza badare ad accenti e maiuscole', () => {
    expect(searchCatalog(lessons, null, 'POTENZIALE d azione').map((l) => l.title)).toEqual(["Il potenziale d'azione"])
    expect(searchCatalog(lessons, null, 'rumore stima').map((l) => l.title)).toEqual(['Filtro di Wiener'])
    expect(searchCatalog(lessons, 'neuro', 'wiener')).toEqual([])
  })
})
