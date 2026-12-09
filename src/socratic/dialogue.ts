// Dialogo socratico su un Passo chiave: domanda, al massimo due risposte, poi il passo si mostra.
// Al primo errore il Tutor dà l'Indizio, al secondo la soluzione. Logica pura, senza React né IA.
import type { KeyStepInfo } from '../format/index.ts'

export type Verdict = 'correct' | 'partial' | 'wrong'

export interface Evaluation {
  verdict: Verdict
  feedback: string
  /** Passo (da 0) da cui ripartire, se l'IA vede che il problema nasce prima; altrimenti null. */
  resumeFromStep: number | null
}

export type Dialogue =
  /** Il Tutor aspetta una risposta. `feedback` è il commento alla risposta precedente (con l'Indizio). */
  | { phase: 'asking'; attempt: 1 | 2; feedback: string | null; verdict: Verdict | null; resumeFromStep: number | null }
  | { phase: 'evaluating'; attempt: 1 | 2; answer: string }
  /** Valutazione non riuscita (rete, quota…): si può riprovare o vedere il passo. */
  | { phase: 'error'; attempt: 1 | 2; answer: string; message: string }
  /** Finito: risposta giusta, oppure soluzione data. Il passo si può mostrare. */
  | { phase: 'done'; verdict: Verdict | null; feedback: string; solution: string | null; resumeFromStep: number | null }

export const startDialogue = (): Dialogue => ({ phase: 'asking', attempt: 1, feedback: null, verdict: null, resumeFromStep: null })

export function submitAnswer(d: Dialogue, answer: string): Dialogue {
  if (d.phase !== 'asking' && d.phase !== 'error') return d
  return { phase: 'evaluating', attempt: d.attempt, answer: answer.trim() }
}

/** Esito della valutazione dell'IA. */
export function evaluated(d: Dialogue, e: Evaluation, key: KeyStepInfo): Dialogue {
  if (d.phase !== 'evaluating') return d
  if (e.verdict === 'correct') {
    return { phase: 'done', verdict: 'correct', feedback: e.feedback, solution: null, resumeFromStep: e.resumeFromStep }
  }
  if (d.attempt === 1) {
    return { phase: 'asking', attempt: 2, feedback: e.feedback || key.hint, verdict: e.verdict, resumeFromStep: e.resumeFromStep }
  }
  return { phase: 'done', verdict: e.verdict, feedback: e.feedback, solution: key.expectedAnswer, resumeFromStep: e.resumeFromStep }
}

export function evaluationFailed(d: Dialogue, message: string): Dialogue {
  if (d.phase !== 'evaluating') return d
  return { phase: 'error', attempt: d.attempt, answer: d.answer, message }
}

/**
 * "Non lo so": senza chiamare l'IA. Alla prima volta il Tutor dà l'Indizio, alla seconda la soluzione.
 * Vale anche quando non c'è un Servizio IA per valutare.
 */
export function giveUp(d: Dialogue, key: KeyStepInfo, hintIntro: string): Dialogue {
  if (d.phase !== 'asking' && d.phase !== 'error') return d
  if (d.attempt === 1 && key.hint.trim()) {
    return { phase: 'asking', attempt: 2, feedback: `${hintIntro} ${key.hint}`, verdict: null, resumeFromStep: null }
  }
  return { phase: 'done', verdict: null, feedback: '', solution: key.expectedAnswer, resumeFromStep: null }
}

/** Senza Servizio IA lo Studente confronta da sé la propria risposta con quella attesa. */
export function selfCheck(d: Dialogue, key: KeyStepInfo): Dialogue {
  if (d.phase !== 'asking') return d
  return { phase: 'done', verdict: null, feedback: '', solution: key.expectedAnswer, resumeFromStep: null }
}

/** Cosa dice ad alta voce il Tutor entrando in questa fase (vuoto: niente). */
export function spokenText(d: Dialogue, question: string): string {
  switch (d.phase) {
    case 'asking':
      return d.feedback ?? question
    case 'done':
      // il commento dell'IA al secondo errore spiega già la soluzione
      return d.feedback || d.solution || ''
    default:
      return ''
  }
}

/** La Ripartenza vale solo per un passo precedente a quello chiave. */
export function resumeTarget(d: Dialogue, keyStep: number): number | null {
  const r = d.phase === 'asking' || d.phase === 'done' ? d.resumeFromStep : null
  return r !== null && r >= 0 && r < keyStep ? r : null
}
