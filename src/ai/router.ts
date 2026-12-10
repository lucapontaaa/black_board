// Smista ogni richiesta al servizio IA più adatto fra quelli disponibili (vedi routing.ts).
// Il materiale si legge a blocchi con chi sa leggerlo; la lezione la scrive chi spiega meglio.
import type { Lesson } from '../format/lesson.ts'
import {
  createAi,
  type Ai,
  type Dependencies,
  type Evaluation,
  type Generated,
  type LessonRequest,
  type MaterialBlockInput,
  type SideSheet,
  type Topic,
} from './client.ts'
import { AiError, errorFromThrown } from './errors.ts'
import type { EvaluationInput, NotesInput, SideSheetInput } from './prompts.ts'
import type { Quiz, Review, ReviewInput } from '../review/index.ts'
import { PROVIDERS } from './providers.ts'
import type { Progress } from './retry.ts'
import { canRead, route, TASKS, type ProviderAccess, type Task } from './routing.ts'
import type { ProviderId } from './types.ts'

export interface RoutedProgress {
  task: Task
  provider: ProviderId
  /** Avanzamento dentro il servizio (modello in uso, nuovi tentativi), oppure il passaggio a un altro servizio. */
  step: Progress | null
}

export interface RouterOptions {
  onProgress?: (progress: RoutedProgress) => void
  signal?: AbortSignal
}

export type Routed<T> = Generated<T> & { provider: ProviderId }

export interface Router {
  /** Scrive la Lezione dalla domanda e dagli Appunti del materiale già estratti. */
  generateLesson(input: LessonRequest, options?: RouterOptions): Promise<Routed<Lesson>>
  /** Legge un blocco del materiale (tutti PDF o tutte immagini) con un servizio che sa leggerlo. */
  readMaterial(input: MaterialBlockInput, options?: RouterOptions): Promise<Routed<string>>
  topics(input: NotesInput, options?: RouterOptions): Promise<Routed<Topic[]>>
  condenseNotes(input: NotesInput, options?: RouterOptions): Promise<Routed<string>>
  evaluateAnswer(input: EvaluationInput, options?: RouterOptions): Promise<Routed<Evaluation>>
  sideSheet(input: SideSheetInput, options?: RouterOptions): Promise<Routed<SideSheet>>
  review(input: ReviewInput, options?: RouterOptions): Promise<Routed<Review>>
  moreQuiz(input: ReviewInput, options?: RouterOptions): Promise<Routed<Quiz>>
}

/** Chi fa cosa con i servizi disponibili (null: nessuno). */
export function assignments(available: readonly ProviderAccess[], attachmentType = 'application/pdf'): Record<Task, ProviderId | null> {
  return Object.fromEntries(TASKS.map((task) => [task, route(task, available, attachmentType)[0]?.provider ?? null])) as Record<
    Task,
    ProviderId | null
  >
}

/** Il materiale si legge a parte solo se chi scrive la lezione non è anche il miglior lettore. */
export function needsSeparateReading(available: readonly ProviderAccess[], attachmentType: string): boolean {
  const reader = route('material', available, attachmentType)[0]
  const writer = route('lesson', available)[0]
  return !!reader && !!writer && reader.provider !== writer.provider
}

export function createRouter(available: readonly ProviderAccess[], deps: Dependencies = {}): Router {
  async function attempt<T>(
    task: Task,
    chain: readonly ProviderAccess[],
    call: (ai: Ai, options: { onProgress: (p: Progress) => void; signal?: AbortSignal }) => Promise<Generated<T>>,
    options: RouterOptions,
  ): Promise<Routed<T>> {
    const report = options.onProgress ?? (() => undefined)
    const failures: { provider: ProviderId; error: AiError }[] = []
    for (const [i, access] of chain.entries()) {
      report({ task, provider: access.provider, step: null })
      try {
        const result = await call(createAi(access, deps), {
          signal: options.signal,
          onProgress: (step) => report({ task, provider: access.provider, step }),
        })
        return { ...result, provider: access.provider }
      } catch (thrown) {
        const error = errorFromThrown(thrown, PROVIDERS[access.provider].name)
        if (error.kind === 'aborted') throw error
        failures.push({ provider: access.provider, error })
        const next = chain[i + 1]
        if (next) {
          report({
            task,
            provider: next.provider,
            step: { kind: 'switching', from: PROVIDERS[access.provider].name, to: PROVIDERS[next.provider].name, reason: error.message },
          })
        }
      }
    }
    if (failures.length === 0) throw new AiError('auth', 'Aggiungi nelle impostazioni la chiave di almeno un servizio IA.')
    if (failures.length === 1) throw failures[0].error
    // più servizi falliti: una chiave rifiutata è la cosa più utile da segnalare
    const shown = failures.find((f) => f.error.kind === 'auth') ?? failures[failures.length - 1]
    throw new AiError(shown.error.kind, `Nessun servizio ha risposto. ${shown.error.message}`, {
      status: shown.error.status,
      detail: failures.map((f) => `${PROVIDERS[f.provider].name}: ${f.error.message}`).join('\n'),
    })
  }

  return {
    generateLesson(input, options = {}) {
      return attempt('lesson', route('lesson', available), (ai, o) => ai.generateLesson(input, o), options)
    },

    async readMaterial(input, options = {}) {
      const type = input.attachments[0]?.mimeType
      const readers = route('material', available, type).filter((a) => input.attachments.every((f) => canRead(a.provider, f.mimeType)))
      if (readers.length === 0) {
        throw new AiError('unsupported', 'Nessuno dei tuoi servizi legge questo tipo di file: aggiungi la chiave di Gemini o di Claude.')
      }
      return attempt('material', readers, (ai, o) => ai.readMaterial(input, o), options)
    },

    topics(input, options = {}) {
      return attempt('notes', route('notes', available), (ai, o) => ai.topics(input, o), options)
    },

    condenseNotes(input, options = {}) {
      return attempt('notes', route('notes', available), (ai, o) => ai.condenseNotes(input, o), options)
    },

    evaluateAnswer(input, options = {}) {
      return attempt('evaluate', route('evaluate', available), (ai, o) => ai.evaluateAnswer(input, o), options)
    },

    sideSheet(input, options = {}) {
      return attempt('sideSheet', route('sideSheet', available), (ai, o) => ai.sideSheet(input, o), options)
    },

    review(input, options = {}) {
      return attempt('review', route('review', available), (ai, o) => ai.review(input, o), options)
    },

    moreQuiz(input, options = {}) {
      return attempt('review', route('review', available), (ai, o) => ai.moreQuiz(input, o), options)
    },
  }
}
