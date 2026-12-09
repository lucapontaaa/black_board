// La lezione non è arrivata: spiegazione, dettagli tecnici, riprova o impostazioni.
import type { Strings } from '../strings.ts'

export interface ErrorScreenProps {
  strings: Strings
  message: string
  detail?: string
  /** Chiave sbagliata o servizio che non può farlo: meglio andare alle impostazioni. */
  suggestSettings: boolean
  onRetry: () => void
  onOpenSettings: () => void
  onBack: () => void
}

export function ErrorScreen({ strings: t, message, detail, suggestSettings, onRetry, onOpenSettings, onBack }: ErrorScreenProps) {
  return (
    <main className="page error-page">
      <button type="button" className="link-button" onClick={onBack}>
        {t.back}
      </button>
      <h1 className="page-title">{t['error.title']}</h1>
      <p className="form-error">{message}</p>
      {detail && (
        <details>
          <summary>{t['error.details']}</summary>
          <pre>{detail}</pre>
        </details>
      )}
      <p className="button-row">
        <button type="button" className={suggestSettings ? undefined : 'primary-button'} onClick={onRetry}>
          {t['error.retry']}
        </button>
        <button type="button" className={suggestSettings ? 'primary-button' : undefined} onClick={onOpenSettings}>
          {t['error.settings']}
        </button>
      </p>
    </main>
  )
}
