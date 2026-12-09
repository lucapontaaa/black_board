// "Le mie lezioni": lezioni salvate nel browser, da riaprire, esportare, importare o eliminare.
import { useCallback, useEffect, useRef, useState } from 'react'
import { attachmentBytes, exportLesson, fileName, FILE_EXTENSION, importLesson, type LessonRecord, type LessonStore } from '../archive/index.ts'
import { languageByCode } from '../settings/languages.ts'
import { fill, type Strings } from '../strings.ts'

export interface ArchiveScreenProps {
  strings: Strings
  store: LessonStore
  onOpen: (record: LessonRecord) => void
  /** Apre il Ripasso di una Lezione che ce l'ha. */
  onReview?: (record: LessonRecord) => void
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

export function ArchiveScreen({ strings: t, store, onOpen, onReview, onBack }: ArchiveScreenProps) {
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

  const importFile = async (file: File) => {
    try {
      const record = importLesson(await file.text())
      await store.put(record)
      setMessage({ text: fill(t['archive.imported'], { title: record.lesson.title }), error: false })
      await refresh()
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
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0]
            e.target.value = ''
            if (file) void importFile(file)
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
                  {r.attachment?.name && ` · 📎 ${r.attachment.name}`}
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
                {r.attachment && (
                  <label className="checkbox">
                    <input
                      type="checkbox"
                      checked={withAttachment[r.id] ?? false}
                      onChange={(e) => setWithAttachment({ ...withAttachment, [r.id]: e.target.checked })}
                    />
                    {fill(t['archive.withAttachment'], { size: megabytes(size) })}
                  </label>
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
              </div>
            </li>
          )
        })}
      </ul>
    </main>
  )
}
