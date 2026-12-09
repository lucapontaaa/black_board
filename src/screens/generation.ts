// Testi dell'attesa mentre il Tutor prepara la lezione.
import type { Progress } from '../ai/index.ts'
import { fill, type Strings } from '../strings.ts'

export function progressText(progress: Progress | null, t: Strings): string {
  if (!progress) return t['generating.tip']
  switch (progress.kind) {
    case 'trying':
      return fill(t['generating.trying'], { model: progress.model })
    case 'waiting':
      return fill(t['generating.waiting'], { model: progress.model, seconds: progress.seconds })
    case 'switching':
      return fill(t['generating.switching'], { from: progress.from, to: progress.to })
  }
}

/** Avanzamento indicativo (0–1) di una generazione che di solito dura circa un minuto. */
export function estimatedFraction(seconds: number, typicalSeconds = 60): number {
  // sale veloce all'inizio, poi rallenta senza mai arrivare al 100 %
  return Math.min(0.95, 1 - Math.exp(-seconds / (typicalSeconds * 0.6)))
}
