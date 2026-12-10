// Domanda iniziale: testo, Allegato facoltativo e lingua della lezione.
import { useState } from 'react'
import { ACCEPTED_TYPES, PROVIDERS, assignments, type ProviderAccess } from '../ai/index.ts'
import { LESSON_LANGUAGES } from '../settings/languages.ts'
import { TUTORS, type TutorId } from '../tutors/index.ts'
import { fill, type Strings } from '../strings.ts'

import { canSubmit, FILE_LIMITS, fileProblem, type FileProblem, type QuestionInput } from './question.ts'

export type { QuestionInput }

export interface QuestionScreenProps {
  strings: Strings
  /** Servizi con la chiave: decidono quali Allegati si possono leggere. */
  available: readonly ProviderAccess[]
  initial: QuestionInput
  /** Messaggio di un errore precedente (Allegato non valido, ecc.). */
  error?: string | null
  onSubmit: (input: QuestionInput) => void
  onOpenSettings: () => void
  onBack: () => void
}

export function QuestionScreen({ strings: t, available, initial, error, onSubmit, onOpenSettings, onBack }: QuestionScreenProps) {
  const [input, setInput] = useState<QuestionInput>(initial)
  const problem = fileProblem(input.files)
  const problemText = (p: FileProblem) => {
    switch (p.kind) {
      case 'type':
        return fill(t['question.fileType'], { name: p.name })
      case 'fileSize':
        return fill(t['question.fileSize'], { name: p.name, mb: p.mb, max: FILE_LIMITS.fileBytes / 1048576 })
      case 'totalSize':
        return fill(t['question.totalSize'], { mb: p.mb, max: FILE_LIMITS.totalBytes / 1048576 })
      case 'count':
        return fill(t['question.fileCount'], { max: FILE_LIMITS.count })
      case 'pages':
        return fill(t['question.pagesInvalid'], { name: p.name })
    }
  }
  const setFile = (i: number, pages: string) =>
    setInput({ ...input, files: input.files.map((f, k) => (k === i ? { ...f, pages } : f)) })
  const roles = assignments(available)
  const services = [...new Set([roles.lesson, roles.material].filter((p) => p !== null))].map((p) => PROVIDERS[p].name).join(' + ')

  return (
    <main className="page question-page">
      <button type="button" className="link-button" onClick={onBack}>
        {t.back}
      </button>
      <h1 className="page-title">{t['question.title']}</h1>

      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (canSubmit(input)) onSubmit(input)
        }}
      >
        <textarea
          className="question-text"
          rows={4}
          autoFocus
          placeholder={t['question.placeholder']}
          value={input.question}
          onChange={(e) => setInput({ ...input, question: e.target.value })}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && canSubmit(input)) onSubmit(input)
          }}
        />

        <div className="form-grid">
          <label htmlFor="attachment">{t['question.attach']}</label>
          <div>
            {input.files.map(({ file, pages }, i) => (
              <p className="attachment-chip" key={`${file.name}-${i}`}>
                📎 {file.name} <span className="field-note">({Math.max(1, Math.round(file.size / 1048576))} MB)</span>
                {file.type === 'application/pdf' && (
                  <input
                    className="pages-input"
                    type="text"
                    inputMode="numeric"
                    aria-label={fill(t['question.pagesOf'], { name: file.name })}
                    placeholder={t['question.pagesPlaceholder']}
                    value={pages}
                    onChange={(e) => setFile(i, e.target.value)}
                  />
                )}{' '}
                <button
                  type="button"
                  className="link-button inline"
                  onClick={() => setInput({ ...input, files: input.files.filter((_, k) => k !== i) })}
                >
                  {t['question.remove']}
                </button>
              </p>
            ))}
            {input.files.length < FILE_LIMITS.count && (
              <input
                id="attachment"
                type="file"
                multiple
                accept={ACCEPTED_TYPES.join(',')}
                onChange={(e) => {
                  const picked = [...(e.target.files ?? [])].map((file) => ({ file, pages: '' }))
                  setInput({ ...input, files: [...input.files, ...picked] })
                  e.target.value = ''
                }}
              />
            )}
            <p className="field-note">{t['question.attachHint']}</p>
            {problem && <p className="field-note warning">{problemText(problem)}</p>}
          </div>

          <label htmlFor="question-language">{t['question.language']}</label>
          <select id="question-language" value={input.languageCode} onChange={(e) => setInput({ ...input, languageCode: e.target.value })}>
            {LESSON_LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>
                {l.name}
              </option>
            ))}
          </select>

          <span className="label" id="question-tutor">{t['question.tutor']}</span>
          <div className="tutor-choice" role="radiogroup" aria-labelledby="question-tutor">
            {TUTORS.map((tutor) => (
              <label key={tutor.id} className={input.tutor === tutor.id ? 'tutor-card selected' : 'tutor-card'}>
                <input
                  type="radio"
                  name="tutor"
                  value={tutor.id}
                  checked={input.tutor === tutor.id}
                  onChange={() => setInput({ ...input, tutor: tutor.id as TutorId })}
                />
                <strong>
                  {tutor.emoji} {tutor.name}
                </strong>
                <span>{t[`tutor.${tutor.id}.desc`]}</span>
              </label>
            ))}
          </div>

          <span className="label">{t['question.service']}</span>
          <p className="field-note">
            {services} ·{' '}
            <button type="button" className="link-button inline" onClick={onOpenSettings}>
              {t.settings}
            </button>
          </p>
        </div>

        {error && <p className="form-error">{error}</p>}

        <p>
          <button type="submit" className="primary-button" disabled={!canSubmit(input)}>
            {t['question.generate']}
          </button>
          {!canSubmit(input) && <span className="field-note"> {t['question.empty']}</span>}
        </p>
      </form>
    </main>
  )
}
