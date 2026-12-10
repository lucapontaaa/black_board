// Domanda iniziale: testo, Allegato facoltativo e lingua della lezione.
import { useState } from 'react'
import { ACCEPTED_TYPES, PROVIDERS, assignments, canRead, type ProviderAccess } from '../ai/index.ts'
import { LESSON_LANGUAGES } from '../settings/languages.ts'
import { TUTORS, type TutorId } from '../tutors/index.ts'
import type { Strings } from '../strings.ts'

import { canSubmit, type QuestionInput } from './question.ts'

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
  const readsPdf = available.some((a) => canRead(a.provider, 'application/pdf'))
  const pdfNotRead = input.file?.type === 'application/pdf' && !readsPdf
  const accept = readsPdf ? ACCEPTED_TYPES.join(',') : 'image/*'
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
            {input.file ? (
              <p className="attachment-chip">
                📎 {input.file.name}{' '}
                <button type="button" className="link-button inline" onClick={() => setInput({ ...input, file: null })}>
                  {t['question.remove']}
                </button>
              </p>
            ) : (
              <input
                id="attachment"
                type="file"
                accept={accept}
                onChange={(e) => setInput({ ...input, file: e.target.files?.[0] ?? null })}
              />
            )}
            {pdfNotRead && <p className="field-note warning">{t['question.attachNoPdf']}</p>}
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
          <button type="submit" className="primary-button" disabled={!canSubmit(input) || pdfNotRead}>
            {t['question.generate']}
          </button>
          {!canSubmit(input) && <span className="field-note"> {t['question.empty']}</span>}
        </p>
      </form>
    </main>
  )
}
