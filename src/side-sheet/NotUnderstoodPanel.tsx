// "Non ho capito questo passo": lo Studente dice cosa non torna, il Tutor prepara il Foglio volante.
import { useEffect, useRef, useState } from 'react'
import type { Strings } from '../strings.ts'

export interface NotUnderstoodPanelProps {
  strings: Strings
  stepTitle: string
  loading: boolean
  error: string | null
  onSend: (message: string) => void
  onCancel: () => void
}

export function NotUnderstoodPanel({ strings: t, stepTitle, loading, error, onSend, onCancel }: NotUnderstoodPanelProps) {
  const [message, setMessage] = useState('')
  const inputRef = useRef<HTMLTextAreaElement>(null)
  useEffect(() => inputRef.current?.focus(), [])

  return (
    <section className="socratic-panel not-understood" aria-label={t.notUnderstood}>
      <p className="socratic-label">📄 {t.notUnderstood}</p>
      <p className="socratic-question">
        {stepTitle}: {t['sheet.ask']}
      </p>
      {error && (
        <p className="form-error">
          {t['sheet.error']} {error}
        </p>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (!loading) onSend(message)
        }}
      >
        <textarea
          ref={inputRef}
          rows={2}
          placeholder={t['sheet.placeholder']}
          value={message}
          disabled={loading}
          onChange={(e) => setMessage(e.target.value)}
          onKeyDown={(e) => {
            e.stopPropagation()
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault()
              e.currentTarget.form?.requestSubmit()
            }
            if (e.key === 'Escape') onCancel()
          }}
        />
        <div className="socratic-actions">
          <button type="submit" className="primary" disabled={loading}>
            {loading ? t['sheet.loading'] : t['sheet.send']}
          </button>
          <button type="button" onClick={onCancel}>
            {t['sheet.cancel']}
          </button>
        </div>
      </form>
    </section>
  )
}
