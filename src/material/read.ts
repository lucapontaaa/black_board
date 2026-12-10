// Lettura del materiale blocco per blocco. Lo stato resta fra un tentativo e l'altro:
// se un blocco fallisce, "Riprova" riparte da quel blocco senza rileggere gli altri.
import type { Attachment } from '../ai/index.ts'
import { notesForLesson, isLong, needsCondensing, type MaterialNotes, type NotesPart } from './notes.ts'
import type { Block } from './plan.ts'

export interface MaterialJob {
  blocks: Block[]
  /** Appunti già letti, per blocco (null: da leggere). */
  parts: (NotesPart | null)[]
}

export const newJob = (blocks: Block[]): MaterialJob => ({ blocks, parts: blocks.map(() => null) })

/** Ciò che serve dei Servizi IA (il router lo soddisfa; i test usano un finto). */
export interface MaterialAi {
  readMaterial(
    input: { question: string; language: string; part?: string; attachments: readonly Attachment[] },
    options?: { signal?: AbortSignal },
  ): Promise<{ value: string }>
  condenseNotes(input: { parts: readonly NotesPart[]; question: string; language: string }, options?: { signal?: AbortSignal }): Promise<{ value: string }>
}

export interface ReadContext {
  question: string
  language: string
  ai: MaterialAi
  /** Prepara gli Allegati di un blocco (dividere il PDF, trasformare le pagine in immagini). */
  attachmentsFor: (block: Block) => Promise<Attachment[]>
  /** Prima di leggere il blocco `index` (da 0) di `total`. */
  onBlock?: (index: number, total: number, block: Block) => void
  signal?: AbortSignal
}

/** Legge i blocchi che mancano, in ordine; a un errore lo stato tiene quelli già letti. */
export async function readBlocks(job: MaterialJob, ctx: ReadContext): Promise<NotesPart[]> {
  const several = job.blocks.length > 1
  for (const [i, block] of job.blocks.entries()) {
    if (job.parts[i]) continue
    ctx.signal?.throwIfAborted()
    ctx.onBlock?.(i, job.blocks.length, block)
    const attachments = await ctx.attachmentsFor(block)
    const result = await ctx.ai.readMaterial(
      { question: ctx.question, language: ctx.language, part: several ? block.label : undefined, attachments },
      { signal: ctx.signal },
    )
    job.parts[i] = { label: block.label, notes: result.value }
  }
  return job.parts.filter((p): p is NotesPart => p !== null)
}

/** Dopo la lettura: serve far scegliere un Argomento? (materiale lungo e nessuna domanda) */
export const shouldAskTopic = (notes: MaterialNotes, question: string) => !question.trim() && !notes.topic && isLong(notes)

/** Gli appunti per la lezione, condensati prima se troppo lunghi (il risultato resta negli appunti). */
export async function lessonNotes(notes: MaterialNotes, ctx: Pick<ReadContext, 'question' | 'language' | 'ai' | 'signal'>): Promise<string> {
  if (needsCondensing(notes) && !notes.condensed) {
    const result = await ctx.ai.condenseNotes({ parts: notes.parts, question: ctx.question, language: ctx.language }, { signal: ctx.signal })
    notes.condensed = result.value
  }
  return notesForLesson(notes)
}
