// Riga di attribuzione delle Figure usate: sotto la lavagna e negli appunti stampati.
import { creditLine, figureById } from '../figures/index.ts'
import type { Strings } from '../strings.ts'

export interface FigureCreditsProps {
  strings: Strings
  /** Id delle Figure disegnate finora (anche ripetuti). */
  figureIds: readonly string[]
}

export function FigureCredits({ strings: t, figureIds }: FigureCreditsProps) {
  const figures = [...new Set(figureIds)].map(figureById).filter((f) => f !== undefined)
  if (figures.length === 0) return null
  return (
    <p className="figure-credits">
      {t['figures.credit']}{' '}
      {figures.map((f, i) => (
        <span key={f.id}>
          {i > 0 && ' · '}
          {f.title.it}:{' '}
          <a href={f.source.url} target="_blank" rel="noreferrer">
            {creditLine(f.source, t['figures.modified'])}
          </a>
        </span>
      ))}
    </p>
  )
}
