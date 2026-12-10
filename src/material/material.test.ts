import { describe, expect, it } from 'vitest'
import { readTopics } from '../ai/client.ts'
import { PROVIDERS } from '../ai/providers.ts'
import { limitsFor } from './job.ts'
import { MAX_NOTES_CHARS, notesForLesson, parseMaterialNotes, type MaterialNotes } from './notes.ts'
import { DEFAULT_LIMITS, pageRange, parseRange, planBlocks, type SourceFile } from './plan.ts'
import { lessonNotes, newJob, readBlocks, shouldAskTopic, type MaterialAi } from './read.ts'

const MB = 1024 * 1024
const pdf = (name: string, pageCount: number, bytes = pageCount * 100_000, range?: [number, number]): SourceFile => ({
  name,
  mimeType: 'application/pdf',
  bytes,
  pageCount,
  range,
})
const photo = (name: string): SourceFile => ({ name, mimeType: 'image/jpeg', bytes: 500_000 })

describe('blocchi del materiale', () => {
  it('un PDF di 120 pagine diventa 4 blocchi da 30, con le pagine nell’etichetta', () => {
    const blocks = planBlocks([pdf('slide.pdf', 120)])
    expect(blocks.map((b) => b.kind === 'pdf' && [b.from, b.to])).toEqual([
      [1, 30],
      [31, 60],
      [61, 90],
      [91, 120],
    ])
    expect(blocks[1].label).toBe('slide.pdf, pagine 31–60 di 120')
  })

  it('pagine pesanti: blocchi più piccoli, così la richiesta resta nei limiti', () => {
    // 40 MB per 40 pagine = 1 MB a pagina: 14 pagine per blocco
    const blocks = planBlocks([pdf('scansione.pdf', 40, 40 * MB)])
    expect(blocks.map((b) => b.kind === 'pdf' && b.to - b.from + 1)).toEqual([14, 14, 12])
  })

  it('rispetta l’intervallo scelto dallo Studente, anche se sbagliato', () => {
    expect(planBlocks([pdf('a.pdf', 200, undefined, [45, 70])]).map((b) => b.label)).toEqual(['a.pdf, pagine 45–70 di 200'])
    expect(pageRange(pdf('a.pdf', 50, undefined, [40, 999]))).toEqual([40, 50])
    expect(pageRange(pdf('a.pdf', 50, undefined, [80, 90]))).toEqual([50, 50])
  })

  it('foto raggruppate fino al limite, nell’ordine dei file', () => {
    const files = [photo('1.jpg'), photo('2.jpg'), pdf('b.pdf', 3), photo('3.jpg')]
    const blocks = planBlocks(files, { ...DEFAULT_LIMITS, images: 1 })
    expect(blocks.map((b) => b.label)).toEqual(['foto: 1.jpg', 'foto: 2.jpg', 'b.pdf, pagine 1–3 di 3', 'foto: 3.jpg'])
  })

  it('senza servizi che leggono i PDF, le pagine diventano immagini in blocchi piccoli', () => {
    const limits = limitsFor([{ provider: 'groq', apiKey: 'k' }])
    expect(limits).toMatchObject({ pdfAsImages: true, images: PROVIDERS.groq.maxImages })
    const blocks = planBlocks([pdf('slide.pdf', 7)], limits)
    expect(blocks.map((b) => [b.kind, b.label])).toEqual([
      ['pdf-images', 'slide.pdf, pagine 1–3 di 7'],
      ['pdf-images', 'slide.pdf, pagine 4–6 di 7'],
      ['pdf-images', 'slide.pdf, pagina 7 di 7'],
    ])
    expect(limitsFor([{ provider: 'gemini', apiKey: 'k' }, { provider: 'groq', apiKey: 'k' }]).pdfAsImages).toBe(false)
  })

  it('legge gli intervalli scritti a mano', () => {
    expect(parseRange('31-60')).toEqual([31, 60])
    expect(parseRange(' 31 – 60 ')).toEqual([31, 60])
    expect(parseRange('45')).toEqual([45, 45])
    expect(parseRange('')).toBeNull()
    expect(parseRange('60-31')).toBeNull()
    expect(parseRange('0-3')).toBeNull()
  })
})

const fakeAi = (fail: number[] = []) => {
  const read: string[] = []
  let condensed = 0
  const ai: MaterialAi = {
    async readMaterial(input) {
      read.push(input.part ?? '(tutto)')
      if (fail.length && fail[0] === read.length) {
        fail.shift()
        throw new Error('servizio occupato')
      }
      return { value: `appunti di ${input.part ?? 'tutto'}` }
    },
    async condenseNotes() {
      condensed++
      return { value: 'condensati' }
    },
  }
  return { ai, read, condensed: () => condensed }
}

describe('lettura a blocchi', () => {
  const ctx = (ai: MaterialAi, progress: string[] = []) => ({
    question: 'q',
    language: 'it',
    ai,
    attachmentsFor: async () => [{ mimeType: 'application/pdf', data: 'x' }],
    onBlock: (i: number, total: number) => progress.push(`${i + 1}/${total}`),
  })

  it('legge in ordine, con l’avanzamento', async () => {
    const job = newJob(planBlocks([pdf('s.pdf', 90)]))
    const progress: string[] = []
    const parts = await readBlocks(job, ctx(fakeAi().ai, progress))
    expect(progress).toEqual(['1/3', '2/3', '3/3'])
    expect(parts.map((p) => p.notes)).toEqual([
      'appunti di s.pdf, pagine 1–30 di 90',
      'appunti di s.pdf, pagine 31–60 di 90',
      'appunti di s.pdf, pagine 61–90 di 90',
    ])
  })

  it('un blocco solo non dice "parte" al servizio', async () => {
    const fake = fakeAi()
    await readBlocks(newJob(planBlocks([pdf('s.pdf', 5)])), ctx(fake.ai))
    expect(fake.read).toEqual(['(tutto)'])
  })

  it('se un blocco fallisce, il nuovo tentativo riparte da quello', async () => {
    const job = newJob(planBlocks([pdf('s.pdf', 90)]))
    const fake = fakeAi([2])
    await expect(readBlocks(job, ctx(fake.ai))).rejects.toThrow('occupato')
    expect(job.parts.map((p) => p !== null)).toEqual([true, false, false])
    await readBlocks(job, ctx(fake.ai))
    expect(fake.read).toEqual([
      's.pdf, pagine 1–30 di 90',
      's.pdf, pagine 31–60 di 90',
      's.pdf, pagine 31–60 di 90',
      's.pdf, pagine 61–90 di 90',
    ])
  })

  it('annullare ferma la lettura', async () => {
    const controller = new AbortController()
    controller.abort()
    await expect(readBlocks(newJob(planBlocks([pdf('s.pdf', 5)])), { ...ctx(fakeAi().ai), signal: controller.signal })).rejects.toThrow()
  })
})

describe('appunti del materiale', () => {
  const notes = (n: number, size = 10): MaterialNotes => ({
    parts: Array.from({ length: n }, (_, i) => ({ label: `pagine ${i * 30 + 1}–${i * 30 + 30}`, notes: 'x'.repeat(size) })),
  })

  it('uniti in ordine, ognuno con le sue pagine', () => {
    expect(notesForLesson({ parts: [{ label: 'p. 1–30', notes: 'A' }, { label: 'p. 31–60', notes: 'B' }] })).toBe('[p. 1–30]\nA\n\n[p. 31–60]\nB')
  })

  it('con un Argomento scelto usa solo le sue parti', () => {
    const m: MaterialNotes = { parts: [{ label: 'a', notes: 'A' }, { label: 'b', notes: 'B' }, { label: 'c', notes: 'C' }], topic: { title: 'T', parts: [0, 2] } }
    expect(notesForLesson(m)).toBe('[a]\nA\n\n[c]\nC')
  })

  it('materiale lungo senza domanda: si chiedono gli Argomenti', () => {
    expect(shouldAskTopic(notes(3), '')).toBe(true)
    expect(shouldAskTopic(notes(3), 'canali del sodio')).toBe(false)
    expect(shouldAskTopic(notes(1), '')).toBe(false)
    expect(shouldAskTopic({ ...notes(3), topic: { title: 'T', parts: [0] } }, '')).toBe(false)
  })

  it('appunti troppo lunghi si condensano una volta sola, poi si riusano', async () => {
    const fake = fakeAi()
    const long = notes(3, MAX_NOTES_CHARS / 2)
    expect(await lessonNotes(long, { question: 'q', language: 'it', ai: fake.ai })).toBe('condensati')
    expect(await lessonNotes(long, { question: 'q', language: 'it', ai: fake.ai })).toBe('condensati')
    expect(fake.condensed()).toBe(1)
    const short = notes(3)
    expect(await lessonNotes(short, { question: 'q', language: 'it', ai: fake.ai })).toContain('[pagine 31–60]')
    expect(fake.condensed()).toBe(1)
  })

  it('appunti salvati letti con tolleranza', () => {
    expect(parseMaterialNotes(null)).toBeNull()
    expect(parseMaterialNotes({ parts: [] })).toBeNull()
    expect(parseMaterialNotes({ parts: [{ label: 'a', notes: 'A' }], topic: { title: 'T', parts: [0, 5] } })).toEqual({
      parts: [{ label: 'a', notes: 'A' }],
      topic: { title: 'T', parts: [0] },
    })
  })

  it('argomenti: parti numerate da 1, quelle fuori dal materiale si scartano', () => {
    expect(readTopics({ topics: [{ title: 'A', parts: [1, 3, 3, 9] }, { title: 'B', parts: [7] }, { title: '', parts: [1] }] }, 3)).toEqual([
      { title: 'A', parts: [0, 2] },
    ])
    expect(() => readTopics({ topics: [] }, 3)).toThrow()
  })
})
