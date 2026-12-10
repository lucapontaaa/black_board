// "Le mie lezioni": lezioni salvate nel browser, da riaprire, esportare, importare o eliminare.
import { useCallback, useEffect, useRef, useState } from 'react'
import { attachmentBytes, exportLesson, fileName, FILE_EXTENSION, importLessons, type LessonRecord, type LessonStore } from '../archive/index.ts'
import type { Subject } from '../catalog/catalog.ts'
import { forClass, proposeUrl } from '../catalog/repo.ts'
import { languageByCode } from '../settings/languages.ts'
import { fill, type Strings } from '../strings.ts'

export interface ArchiveScreenProps {
  strings: Strings
  store: LessonStore
  onOpen: (record: LessonRecord) => void
  /** Apre il Ripasso di una Lezione che ce l'ha. */
  onReview?: (record: LessonRecord) => void
  /** Materie del Catalogo, per "Proponi alla classe"; vuoto: il pulsante non compare. */
  subjects?: readonly Subject[]
  onBack: () => void
}

const megabytes = (bytes: number) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.ceil(bytes / 1024)} KB`)

/** Scarica un testo come file, senza passare da un server. */
function download(name: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type: 'application/json' }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function ArchiveScreen({ strings: t, store, onOpen, onReview, subjects = [], onBack }: ArchiveScreenProps) {
  const [proposing, setProposing] = useState<{ id: string; subject: string } | null>(null)
  const [records, setRecords] = useState<LessonRecord[] | null>(null)
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null)
  const [withAttachment, setWithAttachment] = useState<Record<string, boolean>>({})
  const fileRef = useRef<HTMLInputElement>(null)

  const refresh = useCallback(
    () =>
      store.list().then(setRecords, (error: unknown) => {
        setRecords([])
        setMessage({ text: error instanceof Error ? error.message : String(error), error: true })
      }),
    [store],
  )
  useEffect(() => {
    void refresh()
  }, [refresh])

  const importFiles = async (files: File[]) => {
    try {
      const contents = await Promise.all(files.map(async (f) => ({ name: f.name, content: await f.text() })))
      const { imported, alreadyThere, failed } = importLessons(contents, records ?? (await store.list()))
      for (const record of imported) await store.put(record)
      if (imported.length > 0) await refresh()
      if (files.length === 1) {
        if (failed.length > 0) setMessage({ text: failed[0].error, error: true })
        else if (alreadyThere.length > 0) setMessage({ text: fill(t['archive.alreadyThere'], { title: alreadyThere[0].lesson.title }), error: false })
        else setMessage({ text: fill(t['archive.imported'], { title: imported[0].lesson.title }), error: false })
        return
      }
      const parts = [fill(t['archive.importedMany'], { count: imported.length, total: files.length })]
      if (alreadyThere.length > 0) parts.push(fill(t['archive.alreadyThereMany'], { count: alreadyThere.length }))
      if (failed.length > 0) parts.push(fill(t['archive.importFailed'], { names: failed.map((f) => f.name).join(', ') }))
      setMessage({ text: parts.join(' '), error: failed.length > 0 })
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : String(error), error: true })
    }
  }

  return (
    <main className="page archive-page">
      <button type="button" className="link-button" onClick={onBack}>
        {t.back}
      </button>
      <h1 className="page-title">{t['archive.title']}</h1>

      <p>
        <button type="button" onClick={() => fileRef.current?.click()}>
          ⬆ {t['archive.import']}
        </button>
        <input
          ref={fileRef}
          type="file"
          accept={`${FILE_EXTENSION},.json,application/json`}
          multiple
          hidden
          onChange={(e) => {
            const files = [...(e.target.files ?? [])]
            e.target.value = ''
            if (files.length > 0) void importFiles(files)
          }}
        />
      </p>
      {message && <p className={message.error ? 'form-error' : 'form-ok'}>{message.text}</p>}

      {records && records.length === 0 && <p className="muted">{t['archive.empty']}</p>}
      <ul className="archive-list">
        {records?.map((r) => {
          const size = attachmentBytes(r)
          return (
            <li key={r.id} className="archive-item">
              <div className="archive-main">
                <button type="button" className="link-button archive-title" onClick={() => onOpen(r)}>
                  {r.lesson.title}
                </button>
                {r.question && <p className="archive-question">“{r.question}”</p>}
                <p className="field-note">
                  {new Date(r.savedAt).toLocaleString()} · {languageByCode(r.language).name} · {fill(t['archive.steps'], { count: r.lesson.steps.length })}
                  {r.model && ` · ${r.model}`}
                  {r.attachments.length > 0 && ` · 📎 ${r.attachments.map((a) => a.name ?? '').filter(Boolean).join(', ') || r.attachments.length}`}
                  {r.review?.progress.score && ` · ${fill(t['review.score'], { correct: r.review.progress.score.correct, total: r.review.progress.score.total })}`}
                </p>
              </div>
              <div className="archive-actions">
                <button type="button" className="primary-button" onClick={() => onOpen(r)}>
                  {t['archive.open']}
                </button>
                {r.review && onReview && (
                  <button type="button" onClick={() => onReview(r)}>
                    {t['end.review']}
                  </button>
                )}
                <button type="button" onClick={() => download(fileName(r.lesson.title), exportLesson(r, withAttachment[r.id] ?? false))}>
                  ⬇ {t['archive.export']}
                </button>
                {r.attachments.length > 0 && (
                  <label className="checkbox">
                    <input
                      type="checkbox"
                      checked={withAttachment[r.id] ?? false}
                      onChange={(e) => setWithAttachment({ ...withAttachment, [r.id]: e.target.checked })}
                    />
                    {fill(t['archive.withAttachment'], { size: megabytes(size) })}
                  </label>
                )}
                {subjects.length > 0 && proposing?.id !== r.id && (
                  <button type="button" onClick={() => setProposing({ id: r.id, subject: subjects[0].id })}>
                    {t['propose.button']}
                  </button>
                )}
                <button
                  type="button"
                  className="danger"
                  onClick={async () => {
                    if (!window.confirm(fill(t['archive.confirmDelete'], { title: r.lesson.title }))) return
                    await store.remove(r.id)
                    await refresh()
                  }}
                >
                  {t['archive.delete']}
                </button>
                {proposing?.id === r.id && (
                  <div className="propose-box">
                    <p className="field-note">{t['propose.help']}</p>
                    <div className="button-row">
                      <label>
                        {t['propose.subject']}{' '}
                        <select value={proposing.subject} onChange={(e) => setProposing({ ...proposing, subject: e.target.value })}>
                          {subjects.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name}
                            </option>
                          ))}
                        </select>
                      </label>
                      <button
                        type="button"
                        className="primary-button"
                        onClick={async () => {
                          const name = fileName(r.lesson.title)
                          const content = exportLesson(forClass(r), false)
                          // il contenuto va incollato nella pagina di GitHub; il file scaricato è una copia di riserva
                          const copied = await navigator.clipboard?.writeText(content).then(
                            () => true,
                            () => false,
                          )
                          if (!copied) download(name, content)
                          window.open(proposeUrl(proposing.subject, name), '_blank', 'noopener')
                          setProposing(null)
                          setMessage({ text: copied ? t['propose.copied'] : t['propose.downloaded'], error: false })
                        }}
                      >
                        {t['propose.go']}
                      </button>
                      <button type="button" className="link-button" onClick={() => setProposing(null)}>
                        {t['propose.cancel']}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </li>
          )
        })}
      </ul>
    </main>
  )
}
