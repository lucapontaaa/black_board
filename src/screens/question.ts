// Domanda iniziale dello Studente.

export interface QuestionInput {
  question: string
  file: File | null
  /** Codice della lingua della lezione, per esempio "it-IT". */
  languageCode: string
}

/** Serve una domanda scritta oppure un Allegato. */
export function canSubmit(input: Pick<QuestionInput, 'question' | 'file'>): boolean {
  return input.question.trim() !== '' || input.file !== null
}
