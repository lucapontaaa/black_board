// Le tre richieste che il sito fa all'IA: generare una Lezione, valutare una risposta socratica,
// preparare un Foglio volante. Ognuna prova i modelli in ordine e controlla la risposta.
import { LESSON_SCHEMA } from '../format/schema.ts'
import { systemPrompt } from '../format/prompt.ts'
import { LessonFormatError, parseLesson } from '../format/parse.ts'
import type { Lesson } from '../format/lesson.ts'
import { AiError } from './errors.ts'
import {
  CONDENSED_SCHEMA,
  EVALUATION_SCHEMA,
  MATERIAL_SCHEMA,
  SIDE_SHEET_SCHEMA,
  TOPICS_SCHEMA,
  condensePrompts,
  evaluationPrompts,
  materialPrompts,
  sideSheetPrompts,
  topicsPrompts,
  type EvaluationInput,
  type MaterialInput,
  type NotesInput,
  type SideSheetInput,
} from './prompts.ts'
import { complete, modelsToTry, type Transport } from './providers.ts'
import { withFallback, type Progress } from './retry.ts'
import type { Attachment, ProviderId, Usage } from './types.ts'
import {
  EMPTY_PROGRESS,
  QUIZ_SCHEMA,
  REVIEW_SCHEMA,
  ReviewFormatError,
  moreQuizPrompts,
  parseNotes,
  parseQuiz,
  reviewPrompts,
  type Quiz,
  type Review,
  type ReviewInput,
} from '../review/index.ts'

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
  /** Stile di insegnamento del Tutor, da aggiungere al prompt. */
  tutorStyle?: string
  /** Appunti del materiale, già estratti dagli Allegati. */
  material?: string
  /** "Rispiegamelo in un altro modo": la Lezione precedente, da non ripetere. */
  differentFrom?: { title: string; steps: readonly { title: string; speech: string }[] }
}

export function createAi(settings: AiSettings, deps: Dependencies = {}) {
  const now = deps.now ?? (() => performance.now())

  async function run<T>(
    fast: boolean,
    request: {
      system: string
      prompt: string
      schema: Readonly<Record<string, unknown>>
      schemaName: string
      attachments?: readonly Attachment[]
    },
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
      const material = input.material
        ? `\n\nSTUDY MATERIAL from the student's files (notes extracted for you; base the lesson on it):\n${input.material}`
        : ''
      const previous = input.differentFrom
        ? `\n\nANOTHER EXPLANATION: the student already saw the lesson below and wants the same topic explained IN A DIFFERENT WAY. Use another approach (other examples, analogies, a different order or a different main figure), not a rewording of it.\nPREVIOUS LESSON: ${input.differentFrom.title}\n${input.differentFrom.steps.map((s, i) => `${i + 1}. ${s.title}: ${s.speech}`).join('\n')}`
        : ''
      const prompt = question + material + previous
      return run(
        false,
        { system: systemPrompt(input.language, input.tutorStyle), prompt, schema: LESSON_SCHEMA, schemaName: 'lesson' },
        (json) => readLesson(json),
        options,
      )
    },

    /** Legge un blocco del materiale (tutti PDF o tutte immagini) e ne estrae appunti. */
    readMaterial(input: MaterialBlockInput, options: RequestOptions = {}): Promise<Generated<string>> {
      return run(
        false,
        { ...materialPrompts(input), schema: MATERIAL_SCHEMA, schemaName: 'material', attachments: input.attachments },
        (json) => readNotes(json, 'Il servizio non ha estratto nulla dal materiale.'),
        options,
      )
    },

    /** Gli Argomenti di un materiale lungo. */
    topics(input: NotesInput, options: RequestOptions = {}): Promise<Generated<Topic[]>> {
      return run(true, { ...topicsPrompts(input), schema: TOPICS_SCHEMA, schemaName: 'topics' }, (json) => readTopics(json, input.parts.length), options)
    },

    /** Condensa appunti troppo lunghi intorno alla domanda. */
    condenseNotes(input: NotesInput, options: RequestOptions = {}): Promise<Generated<string>> {
      return run(
        false,
        { ...condensePrompts(input), schema: CONDENSED_SCHEMA, schemaName: 'material' },
        (json) => readNotes(json, 'Il servizio non ha condensato gli appunti.'),
        options,
      )
    },

    /** Appunti e Quiz di una Lezione finita. */
    review(input: ReviewInput, options: RequestOptions = {}): Promise<Generated<Review>> {
      const steps = input.lesson.steps.length
      return run(
        false,
        { ...reviewPrompts(input), schema: REVIEW_SCHEMA, schemaName: 'review' },
        (json) =>
          readReview(() => ({
            notes: parseNotes(isRecord(json) ? json.notes : null, steps),
            quiz: parseQuiz(isRecord(json) ? json.quiz : null, steps),
            progress: { ...EMPTY_PROGRESS },
          })),
        options,
      )
    },

    /** "Altre domande": un Quiz nuovo che evita quelle già fatte. */
    moreQuiz(input: ReviewInput, options: RequestOptions = {}): Promise<Generated<Quiz>> {
      const steps = input.lesson.steps.length
      return run(
        false,
        { ...moreQuizPrompts(input), schema: QUIZ_SCHEMA, schemaName: 'quiz' },
        (json) => readReview(() => parseQuiz(json, steps)),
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

export interface MaterialBlockInput extends MaterialInput {
  attachments: readonly Attachment[]
}

/** Un Argomento del materiale: titolo e parti (da 0) che lo coprono. */
export interface Topic {
  title: string
  parts: number[]
}

function readNotes(json: unknown, emptyMessage: string): string {
  const notes = isRecord(json) && typeof json.notes === 'string' ? json.notes.trim() : ''
  if (!notes) throw new AiError('invalid-response', emptyMessage)
  return notes
}

/** Argomenti con almeno una parte valida; le parti arrivano numerate da 1. */
export function readTopics(json: unknown, partCount: number): Topic[] {
  const raw = isRecord(json) && Array.isArray(json.topics) ? json.topics : []
  const topics = raw
    .filter(isRecord)
    .map((t) => ({
      title: typeof t.title === 'string' ? t.title.trim() : '',
      parts: [...new Set((Array.isArray(t.parts) ? t.parts : []).filter((n): n is number => Number.isInteger(n) && n >= 1 && n <= partCount).map((n) => n - 1))].sort((a, b) => a - b),
    }))
    .filter((t) => t.title && t.parts.length > 0)
  if (topics.length === 0) throw new AiError('invalid-response', 'Il servizio non ha trovato argomenti nel materiale.')
  return topics.slice(0, 12)
}

// --- lettura delle risposte --------------------------------------------------------------------

function parseJson(text: string): unknown {
  const trimmed = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')
  try {
    return JSON.parse(trimmed)
  } catch {
    throw new AiError('invalid-response', 'La risposta non è JSON valido.', { detail: text.slice(0, 600) })
  }
}

function readReview<T>(read: () => T): T {
  try {
    return read()
  } catch (error) {
    if (error instanceof ReviewFormatError) throw new AiError('invalid-response', `Ripasso non valido: ${error.message}`)
    throw error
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
