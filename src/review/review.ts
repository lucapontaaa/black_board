// Ripasso di una Lezione: Appunti e Quiz. I passi sono indici da 0 della Lezione.

export interface NoteSection {
  /** Passo della Lezione a cui si riferisce (la sua lavagna finale accompagna il testo). */
  step: number
  title: string
  /** Punti chiave in frasi brevi. */
  points: string[]
}

export interface KeyTerm {
  term: string
  definition: string
}

export interface Notes {
  summary: string
  sections: NoteSection[]
  terms: KeyTerm[]
}

export interface MultipleChoice {
  step: number
  question: string
  options: string[]
  /** Indice della risposta giusta in `options`. */
  correct: number
  explanation: string
}

export interface Flashcard {
  step: number
  front: string
  back: string
}

export interface OpenQuestion {
  step: number
  question: string
  expectedAnswer: string
}

export interface Quiz {
  multipleChoice: MultipleChoice[]
  flashcards: Flashcard[]
  open: OpenQuestion[]
}

/** Ultimo risultato: punteggio della scelta multipla e flashcard da ripassare. */
export interface ReviewProgress {
  score: { correct: number; total: number; at: number } | null
  /** Indici in `quiz.flashcards` delle carte che lo Studente non sapeva. */
  unknownCards: number[]
}

export interface Review {
  notes: Notes
  quiz: Quiz
  progress: ReviewProgress
}

export const EMPTY_PROGRESS: ReviewProgress = { score: null, unknownCards: [] }

export class ReviewFormatError extends Error {
  override name = 'ReviewFormatError'
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null
const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '')
const list = (v: unknown) => (Array.isArray(v) ? v : [])

/**
 * Passo dato dal modello, numerato da 1 → indice da 0, dentro la Lezione.
 * Un numero fuori intervallo diventa il passo più vicino invece di scartare la domanda.
 */
function stepFrom(v: unknown, stepCount: number, oneBased: boolean): number {
  const n = typeof v === 'number' && Number.isFinite(v) ? Math.round(v) - (oneBased ? 1 : 0) : 0
  return Math.min(Math.max(n, 0), Math.max(stepCount - 1, 0))
}

/** Appunti e Quiz dalla risposta del modello (passi da 1) o da un file salvato (passi da 0). */
export function parseNotes(data: unknown, stepCount: number, oneBased = true): Notes {
  if (!isRecord(data)) throw new ReviewFormatError('Appunti mancanti.')
  const sections = list(data.sections)
    .filter(isRecord)
    .map((s) => ({ step: stepFrom(s.step, stepCount, oneBased), title: str(s.title), points: list(s.points).map(str).filter(Boolean) }))
    .filter((s) => s.title || s.points.length)
  if (sections.length === 0) throw new ReviewFormatError('Gli appunti sono vuoti.')
  const terms = list(data.terms)
    .filter(isRecord)
    .map((t) => ({ term: str(t.term), definition: str(t.definition) }))
    .filter((t) => t.term && t.definition)
  return { summary: str(data.summary), sections, terms }
}

export function parseQuiz(data: unknown, stepCount: number, oneBased = true): Quiz {
  if (!isRecord(data)) throw new ReviewFormatError('Quiz mancante.')
  const multipleChoice = list(data.multipleChoice)
    .filter(isRecord)
    .map((q) => ({
      step: stepFrom(q.step, stepCount, oneBased),
      question: str(q.question),
      options: list(q.options).map(str).filter(Boolean),
      correct: typeof q.correct === 'number' ? Math.round(q.correct) : -1,
      explanation: str(q.explanation),
    }))
    // una domanda senza almeno due opzioni o con la risposta giusta fuori elenco non si può correggere
    .filter((q) => q.question && q.options.length >= 2 && q.correct >= 0 && q.correct < q.options.length)
  const flashcards = list(data.flashcards)
    .filter(isRecord)
    .map((c) => ({ step: stepFrom(c.step, stepCount, oneBased), front: str(c.front), back: str(c.back) }))
    .filter((c) => c.front && c.back)
  const open = list(data.open)
    .filter(isRecord)
    .map((q) => ({ step: stepFrom(q.step, stepCount, oneBased), question: str(q.question), expectedAnswer: str(q.expectedAnswer) }))
    .filter((q) => q.question && q.expectedAnswer)
  if (multipleChoice.length + flashcards.length === 0) throw new ReviewFormatError('Il quiz non ha domande valide.')
  return { multipleChoice, flashcards, open }
}

/** Ripasso salvato (Archivio o File di lezione): passi già da 0. */
export function parseStoredReview(data: unknown, stepCount: number): Review | null {
  if (!isRecord(data)) return null
  try {
    const notes = parseNotes(data.notes, stepCount, false)
    const quiz = parseQuiz(data.quiz, stepCount, false)
    const p = isRecord(data.progress) ? data.progress : {}
    const s = isRecord(p.score) ? p.score : null
    const score =
      s && typeof s.correct === 'number' && typeof s.total === 'number' && typeof s.at === 'number'
        ? { correct: s.correct, total: s.total, at: s.at }
        : null
    const unknownCards = list(p.unknownCards).filter(
      (i): i is number => typeof i === 'number' && Number.isInteger(i) && i >= 0 && i < quiz.flashcards.length,
    )
    return { notes, quiz, progress: { score, unknownCards } }
  } catch {
    return null
  }
}

/** Domande già fatte, da evitare quando lo Studente chiede "Altre domande". */
export function askedQuestions(quiz: Quiz): string[] {
  return [...quiz.multipleChoice.map((q) => q.question), ...quiz.flashcards.map((c) => c.front), ...quiz.open.map((q) => q.question)]
}
