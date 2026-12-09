// Le tre richieste che il sito fa all'IA: generare una Lezione, valutare una risposta socratica,
// preparare un Foglio volante. Ognuna prova i modelli in ordine e controlla la risposta.
import { LESSON_SCHEMA } from '../format/schema.ts'
import { systemPrompt } from '../format/prompt.ts'
import { LessonFormatError, parseLesson } from '../format/parse.ts'
import type { Lesson } from '../format/lesson.ts'
import { AiError } from './errors.ts'
import {
  EVALUATION_SCHEMA,
  MATERIAL_SCHEMA,
  materialPrompts,
  SIDE_SHEET_SCHEMA,
  evaluationPrompts,
  sideSheetPrompts,
  type EvaluationInput,
  type SideSheetInput,
} from './prompts.ts'
import { complete, modelsToTry, type Transport } from './providers.ts'
import { withFallback, type Progress } from './retry.ts'
import type { Attachment, ProviderId, Usage } from './types.ts'

export interface AiSettings {
  provider: ProviderId
  apiKey: string
  /** Modello scelto dallo Studente; se manca si usano quelli predefiniti del servizio. */
  model?: string
}

export interface RequestOptions {
  onProgress?: (progress: Progress) => void
  signal?: AbortSignal
}

export interface Dependencies {
  transport?: Transport
  sleep?: (ms: number) => Promise<void>
  now?: () => number
}

export interface Generated<T> {
  value: T
  model: string
  usage: Usage | null
  seconds: number
}

export type Verdict = 'correct' | 'partial' | 'wrong'

export interface Evaluation {
  verdict: Verdict
  feedback: string
  /** Passo (da 0) da cui ripartire, se lo Studente si è bloccato prima; altrimenti null. */
  resumeFromStep: number | null
}

export interface SideSheet {
  lesson: Lesson
  /** Passo (da 0) della lezione da cui riprendere dopo il Foglio volante. */
  resumeFromStep: number
}

export interface LessonRequest {
  question: string
  /** Nome della lingua, per esempio "italiano" o "English". */
  language: string
  attachment?: Attachment
  /** Appunti già estratti dal materiale da un altro servizio (al posto dell'Allegato). */
  material?: string
}

export function createAi(settings: AiSettings, deps: Dependencies = {}) {
  const now = deps.now ?? (() => performance.now())

  async function run<T>(
    fast: boolean,
    request: { system: string; prompt: string; schema: Readonly<Record<string, unknown>>; schemaName: string; attachment?: Attachment },
    read: (json: unknown) => T,
    options: RequestOptions,
  ): Promise<Generated<T>> {
    if (!settings.apiKey.trim()) throw new AiError('auth', 'Inserisci la chiave del servizio IA nelle impostazioni.')
    const t0 = now()
    let usage: Usage | null = null
    const { value, model } = await withFallback(
      modelsToTry(settings.provider, settings.model, fast),
      async (model) => {
        const result = await complete(
          settings.provider,
          { ...request, apiKey: settings.apiKey.trim(), model, signal: options.signal },
          deps.transport,
        )
        usage = result.usage
        return read(parseJson(result.text))
      },
      { sleep: deps.sleep, onProgress: options.onProgress, signal: options.signal },
    )
    return { value, model, usage, seconds: Math.round((now() - t0) / 100) / 10 }
  }

  return {
    /** Genera una Lezione dalla Domanda iniziale (e dall'eventuale Allegato). */
    generateLesson(input: LessonRequest, options: RequestOptions = {}): Promise<Generated<Lesson>> {
      const question = `Student's question: ${input.question.trim() || '(see the material)'}`
      const prompt = input.material
        ? `${question}\n\nSTUDY MATERIAL from the student's files (notes extracted for you; base the lesson on it):\n${input.material}`
        : question
      return run(
        false,
        { system: systemPrompt(input.language), prompt, schema: LESSON_SCHEMA, schemaName: 'lesson', attachment: input.attachment },
        (json) => readLesson(json),
        options,
      )
    },

    /** Legge l'Allegato e ne estrae appunti, per un altro servizio che scriverà la lezione. */
    readMaterial(input: LessonRequest & { attachment: Attachment }, options: RequestOptions = {}): Promise<Generated<string>> {
      return run(
        false,
        { ...materialPrompts(input), schema: MATERIAL_SCHEMA, schemaName: 'material', attachment: input.attachment },
        (json) => {
          const notes = isRecord(json) && typeof json.notes === 'string' ? json.notes.trim() : ''
          if (!notes) throw new AiError('invalid-response', 'Il servizio non ha estratto nulla dal materiale.')
          return notes
        },
        options,
      )
    },

    /** Valuta la risposta dello Studente a una Domanda socratica. */
    evaluateAnswer(input: EvaluationInput, options: RequestOptions = {}): Promise<Generated<Evaluation>> {
      return run(
        true,
        { ...evaluationPrompts(input), schema: EVALUATION_SCHEMA, schemaName: 'evaluation' },
        (json) => readEvaluation(json, input.stepIndex),
        options,
      )
    },

    /** Prepara un Foglio volante sul passo che lo Studente non ha capito. */
    sideSheet(input: SideSheetInput, options: RequestOptions = {}): Promise<Generated<SideSheet>> {
      return run(
        false,
        { ...sideSheetPrompts(input), schema: SIDE_SHEET_SCHEMA, schemaName: 'side_sheet' },
        (json) => readSideSheet(json, input.stepIndex, input.lesson.steps.length),
        options,
      )
    },
  }
}

export type Ai = ReturnType<typeof createAi>

// --- lettura delle risposte --------------------------------------------------------------------

function parseJson(text: string): unknown {
  const trimmed = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')
  try {
    return JSON.parse(trimmed)
  } catch {
    throw new AiError('invalid-response', 'La risposta non è JSON valido.', { detail: text.slice(0, 600) })
  }
}

function readLesson(json: unknown): Lesson {
  try {
    return parseLesson(json)
  } catch (error) {
    if (error instanceof LessonFormatError) throw new AiError('invalid-response', `Lezione non valida: ${error.message}`)
    throw error
  }
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null

/** Numero di passo (da 1) dato dal modello → indice da 0, solo se valido e nell'intervallo. */
function stepIndexFrom(value: unknown, max: number): number | null {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= max ? value - 1 : null
}

function readEvaluation(json: unknown, stepIndex: number): Evaluation {
  if (!isRecord(json) || !['correct', 'partial', 'wrong'].includes(json.verdict as string) || typeof json.feedback !== 'string') {
    throw new AiError('invalid-response', 'Valutazione della risposta non valida.')
  }
  // si riparte solo da un passo precedente a quello chiave
  const resume = stepIndexFrom(json.resumeFromStep, stepIndex)
  return { verdict: json.verdict as Verdict, feedback: json.feedback.trim(), resumeFromStep: resume }
}

function readSideSheet(json: unknown, stepIndex: number, stepCount: number): SideSheet {
  const lesson = readLesson(json)
  if (lesson.steps.length > 3) lesson.steps = lesson.steps.slice(0, 3)
  for (const step of lesson.steps) Object.assign(step, { isKey: false, socraticQuestion: '', expectedAnswer: '', hint: '', endsWithQuestion: false })
  const resume = isRecord(json) ? stepIndexFrom(json.resumeFromStep, Math.min(stepCount, stepIndex + 1)) : null
  return { lesson, resumeFromStep: resume ?? stepIndex }
}
