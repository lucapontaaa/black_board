import { IDBFactory } from 'fake-indexeddb'
import { describe, expect, it } from 'vitest'
import { FORMAT_VERSION, SAMPLE_LESSON } from '../format/index.ts'
import { SAMPLE_REVIEW } from '../review/index.ts'
import { attachmentBytes, exportLesson, fileName, importLesson, importLessons, LessonFileError, sameLesson } from './file.ts'
import type { LessonRecord } from './record.ts'
import { IndexedDbStore, MemoryStore } from './store.ts'

const record = (fields: Partial<LessonRecord> = {}): LessonRecord => ({
  id: 'a',
  savedAt: 1000,
  language: 'it-IT',
  question: 'Come funziona il potenziale d’azione?',
  lesson: structuredClone(SAMPLE_LESSON),
  provider: 'claude',
  model: 'claude-opus-5-5',
  attachments: [{ mimeType: 'application/pdf', name: 'slide.pdf', data: 'UERGLTEuNA==' }],
  materialNotes: { parts: [{ label: 'slide.pdf, pagine 1–30 di 40', notes: 'Canali del sodio.' }] },
  review: null,
  ...fields,
})

describe('file di lezione', () => {
  it('esportata e reimportata, la lezione è identica', () => {
    const original = record()
    const back = importLesson(exportLesson(original, true), 5000)
    expect(back).toEqual({ ...original, id: back.id, savedAt: 5000 })
    expect(back.id).not.toBe(original.id)
  })

  it('il Tutor viaggia nel file; un Tutor sconosciuto si ignora', () => {
    expect(importLesson(exportLesson(record({ tutor: 'leo' }), false)).tutor).toBe('leo')
    const file = JSON.parse(exportLesson(record(), false)) as Record<string, unknown>
    expect(file.tutor).toBeUndefined()
    expect(importLesson(JSON.stringify({ ...file, tutor: 'gandalf' })).tutor).toBeUndefined()
  })

  it('il ripasso viaggia nel file, con l’ultimo punteggio', () => {
    const review = { ...SAMPLE_REVIEW, progress: { score: { correct: 3, total: 4, at: 99 }, unknownCards: [1, 4] } }
    const back = importLesson(exportLesson(record({ review }), false))
    expect(back.review).toEqual(review)
  })

  it('un ripasso rovinato nel file non impedisce di importare la lezione', () => {
    const file = JSON.parse(exportLesson(record({ review: SAMPLE_REVIEW }), false)) as Record<string, unknown>
    file.review = { notes: 'rotto' }
    const back = importLesson(JSON.stringify(file))
    expect(back.review).toBeNull()
    expect(back.lesson.steps).toHaveLength(SAMPLE_LESSON.steps.length)
  })

  it('l’allegato si include solo se richiesto', () => {
    const file = JSON.parse(exportLesson(record(), false)) as Record<string, unknown>
    expect(file.attachments).toBeUndefined()
    expect(file).toMatchObject({ kind: 'black_board.lesson', version: FORMAT_VERSION, title: SAMPLE_LESSON.title, model: 'claude-opus-5-5' })
    const back = importLesson(exportLesson(record(), false))
    expect(back.attachments).toEqual([])
    // gli appunti viaggiano sempre: chi importa può rispiegare senza i file
    expect(back.materialNotes).toEqual(record().materialNotes)
  })

  it('legge i file di prima, con un solo allegato', () => {
    const old = JSON.parse(exportLesson(record(), true)) as Record<string, unknown>
    old.attachment = (old.attachments as unknown[])[0]
    delete old.attachments
    delete old.materialNotes
    const back = importLesson(JSON.stringify(old))
    expect(back.attachments).toEqual([{ mimeType: 'application/pdf', name: 'slide.pdf', data: 'UERGLTEuNA==' }])
    expect(back.materialNotes).toBeUndefined()
  })

  it('rifiuta file che non sono lezioni, con un messaggio chiaro', () => {
    expect(() => importLesson('ciao')).toThrow(LessonFileError)
    expect(() => importLesson('{"kind":"altro"}')).toThrow(/non è un file di lezione/)
    expect(() => importLesson(JSON.stringify({ kind: 'black_board.lesson', version: 99 }))).toThrow(/versione più nuova/)
    expect(() => importLesson(JSON.stringify({ kind: 'black_board.lesson', version: 1, title: 'x', steps: [] }))).toThrow(
      /non è valida/,
    )
  })

  it('nome del file leggibile e senza caratteri strani', () => {
    expect(fileName("Il potenziale d'azione: perché?")).toBe('il-potenziale-d-azione-perche.blackboard.json')
    expect(fileName('???')).toBe('lezione.blackboard.json')
  })

  it('calcola la dimensione dell’allegato dal base64', () => {
    expect(attachmentBytes(record())).toBe(7) // "PDF-1.4"
    expect(attachmentBytes(record({ attachments: [] }))).toBe(0)
    expect(attachmentBytes(record({ attachments: [record().attachments[0], record().attachments[0]] }))).toBe(14)
  })
})

describe.each([
  ['IndexedDB', () => new IndexedDbStore(new IDBFactory())],
  ['memoria', () => new MemoryStore()],
])('archivio (%s)', (_, make) => {
  it('salva, elenca dalla più recente, rilegge ed elimina', async () => {
    const store = make()
    await store.put(record({ id: 'vecchia', savedAt: 1 }))
    await store.put(record({ id: 'nuova', savedAt: 2 }))
    expect((await store.list()).map((r) => r.id)).toEqual(['nuova', 'vecchia'])
    expect(await store.get('vecchia')).toEqual(record({ id: 'vecchia', savedAt: 1 }))
    await store.remove('vecchia')
    expect((await store.list()).map((r) => r.id)).toEqual(['nuova'])
    expect(await store.get('vecchia')).toBeUndefined()
  })

  it('salvare di nuovo con lo stesso id aggiorna', async () => {
    const store = make()
    await store.put(record())
    await store.put(record({ question: 'cambiata' }))
    expect(await store.list()).toHaveLength(1)
    expect((await store.get('a'))?.question).toBe('cambiata')
  })
})

describe('stessa lezione', () => {
  it('riconosce un file già importato, non una lezione diversa', () => {
    const original = record()
    expect(sameLesson(original, importLesson(exportLesson(original, false)))).toBe(true)
    expect(sameLesson(original, { ...original, question: 'Un’altra domanda?' })).toBe(false)
  })
})

describe('importare più file insieme', () => {
  const other = () => record({ question: 'Che cos’è la sinapsi?' })
  it('importa tutti i file validi', () => {
    const files = [record(), other()].map((r, i) => ({ name: `f${i}.blackboard.json`, content: exportLesson(r, false) }))
    const { imported, alreadyThere, failed } = importLessons(files, [], 7000)
    expect(imported.map((r) => r.question)).toEqual([record().question, other().question])
    expect(imported.every((r) => r.savedAt === 7000)).toBe(true)
    expect(alreadyThere).toEqual([])
    expect(failed).toEqual([])
  })
  it('salta le lezioni già presenti e i doppioni tra i file scelti', () => {
    const content = exportLesson(record(), false)
    const files = [
      { name: 'a.blackboard.json', content },
      { name: 'b.blackboard.json', content },
      { name: 'c.blackboard.json', content: exportLesson(other(), false) },
    ]
    const result = importLessons(files, [other()])
    expect(result.imported.map((r) => r.question)).toEqual([record().question])
    expect(result.alreadyThere).toHaveLength(2)
  })
  it('un file non valido non ferma gli altri', () => {
    const files = [
      { name: 'rotto.json', content: 'ciao' },
      { name: 'buono.blackboard.json', content: exportLesson(record(), false) },
    ]
    const { imported, failed } = importLessons(files, [])
    expect(imported).toHaveLength(1)
    expect(failed).toEqual([{ name: 'rotto.json', error: expect.stringMatching(/JSON/) }])
  })
})
