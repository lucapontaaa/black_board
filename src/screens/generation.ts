// Testi dell'attesa mentre il Tutor prepara la lezione.
import { PROVIDERS, type RoutedProgress } from '../ai/index.ts'
import { fill, type Strings } from '../strings.ts'

export function progressText(routed: RoutedProgress | null, t: Strings): string {
  if (!routed) return t['generating.tip']
  const progress = routed.step
  const stage = fill(routed.task === 'material' || routed.task === 'notes' ? t['generating.material'] : t['generating.lesson'], {
    provider: PROVIDERS[routed.provider].name,
  })
  if (!progress) return stage
  switch (progress.kind) {
    case 'trying':
      return `${stage} (${progress.model})`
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
