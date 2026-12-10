// "Fonti delle figure": ogni Figura della Libreria con la sua Fonte, autore e licenza.
import { FIGURES } from '../figures/index.ts'
import type { Strings } from '../strings.ts'

export interface FigureSourcesScreenProps {
  strings: Strings
  onBack: () => void
}

export function FigureSourcesScreen({ strings: t, onBack }: FigureSourcesScreenProps) {
  return (
    <main className="page figure-sources">
      <button type="button" className="link-button" onClick={onBack}>
        {t.back}
      </button>
      <h1 className="page-title">{t['figures.sources']}</h1>
      <p>{t['figures.intro']}</p>
      <ul className="figure-source-list">
        {FIGURES.map((f) => (
          <li key={f.id}>
            <strong>{f.title.it}</strong> <span className="figure-en">({f.title.en})</span>
            <dl>
              <dt>{t['figures.author']}</dt>
              <dd>{f.source.author}</dd>
              <dt>{t['figures.license']}</dt>
              <dd>{f.source.licenseUrl ? <a href={f.source.licenseUrl} target="_blank" rel="noreferrer">{f.source.license}</a> : f.source.license}</dd>
              <dt>{t['figures.changes']}</dt>
              <dd>{f.source.modified}</dd>
              <dt>{t['figures.original']}</dt>
              <dd>
                <a href={f.source.url} target="_blank" rel="noreferrer">
                  {decodeURIComponent(f.source.url.split('/').pop() ?? f.source.url).replaceAll('_', ' ')}
                </a>
              </dd>
            </dl>
          </li>
        ))}
      </ul>
    </main>
  )
}
