// Logica di presentazione della schermata Lezione: funzioni pure, testabili senza browser.
import type { PlayerState } from '../player/index.ts'

export type PlanItemState = 'current' | 'done' | 'todo'

export function planItemState(index: number, state: PlayerState): PlanItemState {
  // a lezione finita anche l'ultimo passo è fatto
  if (index === state.step) return state.status === 'finished' ? 'done' : 'current'
  return state.doneSteps.includes(index) ? 'done' : 'todo'
}

export interface CaptionParts {
  said: string
  current: string
  rest: string
}

/**
 * Il parlato del passo diviso in: già detto, parola che il Tutor sta dicendo, ancora da dire.
 * Prima che il passo parta è tutto "da dire"; dopo la fine è tutto "detto".
 */
export function captionParts(speech: string, state: Pick<PlayerState, 'status' | 'charIndex'>): CaptionParts {
  if (state.status === 'socratic' || state.status === 'ready') return { said: '', current: '', rest: speech }
  if (state.charIndex >= speech.length || ['drawing', 'waiting', 'question', 'finished'].includes(state.status)) {
    return { said: speech, current: '', rest: '' }
  }
  const start = Math.max(0, state.charIndex)
  const space = speech.indexOf(' ', start)
  const end = space < 0 ? speech.length : space
  return { said: speech.slice(0, start), current: speech.slice(start, end), rest: speech.slice(end) }
}

/** Il comando principale cambia con lo stato: inizia, pausa, riprendi o ricomincia. */
export type MainAction = 'start' | 'pause' | 'resume' | 'restart' | 'none'

export function mainAction(state: Pick<PlayerState, 'status'>): MainAction {
  switch (state.status) {
    case 'ready':
      return 'start'
    case 'speaking':
    case 'drawing':
      return 'pause'
    case 'paused':
      return 'resume'
    case 'finished':
      return 'restart'
    default:
      return 'none'
  }
}

export function canGoNext(state: Pick<PlayerState, 'status'>): boolean {
  return state.status === 'waiting' || state.status === 'question'
}
