// Smista ogni richiesta al servizio IA più adatto fra quelli disponibili (vedi routing.ts).
// Con un Allegato e due servizi diversi: il primo legge il materiale, il secondo scrive la lezione.
import type { Lesson } from '../format/lesson.ts'
import { createAi, type Ai, type Dependencies, type Evaluation, type Generated, type LessonRequest, type SideSheet } from './client.ts'
import { AiError, errorFromThrown } from './errors.ts'
import type { EvaluationInput, SideSheetInput } from './prompts.ts'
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
  generateLesson(input: LessonRequest, options?: RouterOptions): Promise<Routed<Lesson>>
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
    async generateLesson(input, options = {}) {
      const writers = route('lesson', available)
      const attachment = input.attachment
      if (!attachment) return attempt('lesson', writers, (ai, o) => ai.generateLesson(input, o), options)

      const readers = route('material', available, attachment.mimeType)
      if (readers.length === 0) {
        throw new AiError('unsupported', 'Nessuno dei tuoi servizi legge questo tipo di file: aggiungi la chiave di Gemini o di Claude.')
      }
      if (!needsSeparateReading(available, attachment.mimeType)) {
        // lo stesso servizio legge e scrive: una sola richiesta, con l'Allegato
        const both = writers.filter((w) => canRead(w.provider, attachment.mimeType))
        return attempt('lesson', both, (ai, o) => ai.generateLesson(input, o), options)
      }
      const notes = await attempt('material', readers, (ai, o) => ai.readMaterial({ ...input, attachment }, o), options)
      const lesson = await attempt(
        'lesson',
        writers,
        (ai, o) => ai.generateLesson({ ...input, attachment: undefined, material: notes.value }, o),
        options,
      )
      return { ...lesson, seconds: Math.round((notes.seconds + lesson.seconds) * 10) / 10 }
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
