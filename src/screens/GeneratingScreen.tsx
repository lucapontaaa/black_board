// Attesa della generazione: cosa sta facendo il Tutor, tempo trascorso, annulla.
import { useEffect, useState } from 'react'
import type { RoutedProgress } from '../ai/index.ts'
import { fill, type Strings } from '../strings.ts'
import { estimatedFraction, progressText } from './generation.ts'

export interface GeneratingScreenProps {
  strings: Strings
  question: string
  progress: RoutedProgress | null
  /** Lavoro sul materiale in corso, già scritto per lo Studente ("Leggo le pagine 31–60…"). */
  stage?: string | null
  startedAt: number
  onCancel: () => void
}

export function GeneratingScreen({ strings: t, question, progress, stage, startedAt, onCancel }: GeneratingScreenProps) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 500)
    return () => clearInterval(timer)
  }, [])
  const seconds = Math.max(0, Math.floor((now - startedAt) / 1000))

  return (
    <main className="page generating-page" aria-busy="true">
      <h1 className="page-title">{t['generating.title']}</h1>
      {question && <p className="generating-question">“{question}”</p>}
      <div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(estimatedFraction(seconds) * 100)}>
        <div className="progress-bar" style={{ width: `${estimatedFraction(seconds) * 100}%` }} />
      </div>
      <p className="generating-status" aria-live="polite">
        {[stage, progress || !stage ? progressText(progress, t) : null].filter(Boolean).join(' · ')} · {fill(t['generating.elapsed'], { seconds })}
      </p>
      <p className="muted">{t['generating.tip']}</p>
      <button type="button" onClick={onCancel}>
        {t['generating.cancel']}
      </button>
    </main>
  )
}
