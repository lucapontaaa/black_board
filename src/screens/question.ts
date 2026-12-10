// Domanda iniziale dello Studente.
import type { TutorId } from '../tutors/index.ts'

export interface QuestionInput {
  question: string
  file: File | null
  /** Codice della lingua della lezione, per esempio "it-IT". */
  languageCode: string
  /** Il Tutor che spiegherà la lezione. */
  tutor: TutorId
}

/** Serve una domanda scritta oppure un Allegato. */
export function canSubmit(input: Pick<QuestionInput, 'question' | 'file'>): boolean {
  return input.question.trim() !== '' || input.file !== null
}
