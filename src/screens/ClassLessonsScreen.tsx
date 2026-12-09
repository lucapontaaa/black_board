// "Lezioni di classe": il Catalogo della repo, per Materia e con la ricerca.
import { useState } from 'react'
import { searchCatalog, type CatalogEntry, type RawCatalog } from '../catalog/catalog.ts'
import { languageByCode } from '../settings/languages.ts'
import { fill, type Strings } from '../strings.ts'

export interface ClassLessonsScreenProps {
  strings: Strings
  catalog: RawCatalog
  /** Scarica e apre la Lezione; un errore si mostra accanto alla lezione. */
  onOpen: (entry: CatalogEntry) => Promise<void>
  onBack: () => void
}

export function ClassLessonsScreen({ strings: t, catalog, onOpen, onBack }: ClassLessonsScreenProps) {
  const [subject, setSubject] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [opening, setOpening] = useState<string | null>(null)
  const [error, setError] = useState<{ path: string; text: string } | null>(null)
  const results = searchCatalog(catalog.lessons, subject, query)
  const subjectName = (id: string) => catalog.subjects.find((s) => s.id === id)?.name ?? id
  const countOf = (id: string | null) => catalog.lessons.filter((l) => id === null || l.subject === id).length

  const open = async (entry: CatalogEntry) => {
    setOpening(entry.path)
    setError(null)
    try {
      await onOpen(entry)
    } catch (e) {
      setError({ path: entry.path, text: e instanceof Error ? e.message : String(e) })
      setOpening(null)
    }
  }

  return (
    <main className="page archive-page">
      <button type="button" className="link-button" onClick={onBack}>
        {t.back}
      </button>
      <h1 className="page-title">{t['class.title']}</h1>

      <div className="tabs subject-tabs" role="tablist">
        {[null, ...catalog.subjects.map((s) => s.id)].map((id) => (
          <button
            key={id ?? 'all'}
            type="button"
            role="tab"
            aria-selected={subject === id}
            className={subject === id ? 'tab active' : 'tab'}
            onClick={() => setSubject(id)}
          >
            {id === null ? t['class.all'] : subjectName(id)} <span className="muted">({countOf(id)})</span>
          </button>
        ))}
      </div>

      <p>
        <input type="search" className="class-search" value={query} placeholder={t['class.search']} aria-label={t['class.search']} onChange={(e) => setQuery(e.target.value)} />
      </p>

      {results.length === 0 && <p className="muted">{query ? t['class.empty'] : t['class.noneYet']}</p>}
      <ul className="archive-list">
        {results.map((l) => (
          <li key={l.path} className="archive-item">
            <div className="archive-main">
              <button type="button" className="link-button archive-title" disabled={opening !== null} onClick={() => void open(l)}>
                {l.title}
              </button>
              {l.question && <p className="archive-question">“{l.question}”</p>}
              <p className="field-note">
                {subject === null && `${subjectName(l.subject)} · `}
                {languageByCode(l.language).name} · {fill(t['archive.steps'], { count: l.steps })}
                {l.hasReview && ` · 📝 ${t['class.hasReview']}`}
                {l.exportedAt > 0 && ` · ${new Date(l.exportedAt).toLocaleDateString()}`}
              </p>
              {error?.path === l.path && <p className="form-error">{error.text}</p>}
            </div>
            <div className="archive-actions">
              <button type="button" className="primary-button" disabled={opening !== null} onClick={() => void open(l)}>
                {opening === l.path ? t['class.loading'] : t['archive.open']}
              </button>
            </div>
          </li>
        ))}
      </ul>

      <p className="field-note">{t['class.howTo']}</p>
    </main>
  )
}
