// Impostazioni: confronto dei Servizi IA, Chiave, modello e lingua delle lezioni.
import { useState } from 'react'
import { LESSON_LANGUAGES } from '../settings/languages.ts'
import { providerRows } from '../settings/providers-table.ts'
import { isReady, type Settings } from '../settings/settings.ts'
import type { Strings } from '../strings.ts'

export interface SettingsScreenProps {
  settings: Settings
  strings: Strings
  onSave: (settings: Settings) => void
  onBack?: () => void
}

export function SettingsScreen({ settings: initial, strings: t, onSave, onBack }: SettingsScreenProps) {
  const [draft, setDraft] = useState<Settings>(initial)
  const rows = providerRows(t)
  const chosen = rows.find((r) => r.id === draft.provider) ?? null
  const key = draft.provider ? (draft.apiKeys[draft.provider] ?? '') : ''
  const model = draft.provider ? (draft.models[draft.provider] ?? '') : ''
  const ready = isReady(draft)

  const setKey = (value: string) => draft.provider && setDraft({ ...draft, apiKeys: { ...draft.apiKeys, [draft.provider]: value } })
  const setModel = (value: string) => draft.provider && setDraft({ ...draft, models: { ...draft.models, [draft.provider]: value } })

  return (
    <main className="page settings-page">
      {onBack && (
        <button type="button" className="link-button" onClick={onBack}>
          {t.back}
        </button>
      )}
      <h1 className="page-title">{t['settings.title']}</h1>

      <section>
        <h2>{t['settings.choose']}</h2>
        <p className="muted">{t['settings.chooseIntro']}</p>
        <table className="provider-table">
          <thead>
            <tr>
              <th />
              <th>{t['settings.col.service']}</th>
              <th>{t['settings.col.cost']}</th>
              <th>{t['settings.col.files']}</th>
              <th>{t['settings.col.notes']}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className={r.id === draft.provider ? 'chosen' : undefined} onClick={() => setDraft({ ...draft, provider: r.id })}>
                <td>
                  <input
                    type="radio"
                    name="provider"
                    aria-label={r.name}
                    checked={r.id === draft.provider}
                    onChange={() => setDraft({ ...draft, provider: r.id })}
                  />
                </td>
                <td className="provider-name">{r.name}</td>
                <td>{r.cost}</td>
                <td>{r.files}</td>
                <td className="muted">{r.note}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {chosen && (
        <section className="form-grid">
          <label htmlFor="api-key">{t['settings.key']}</label>
          <div>
            <input
              id="api-key"
              type="password"
              autoComplete="off"
              spellCheck={false}
              placeholder={t['settings.keyPlaceholder']}
              value={key}
              onChange={(e) => setKey(e.target.value)}
            />
            <p className="field-note">
              <a href={chosen.keyUrl} target="_blank" rel="noreferrer">
                {t['settings.getKey']} ↗
              </a>
              {key && (
                <>
                  {' · '}
                  <button type="button" className="link-button inline" onClick={() => setKey('')}>
                    {t['settings.forget']}
                  </button>
                </>
              )}
            </p>
            <label className="checkbox">
              <input type="checkbox" checked={draft.rememberKey} onChange={(e) => setDraft({ ...draft, rememberKey: e.target.checked })} />
              {t['settings.remember']}
            </label>
          </div>

          <label htmlFor="model">{t['settings.model']}</label>
          <div>
            <input id="model" type="text" spellCheck={false} value={model} onChange={(e) => setModel(e.target.value)} />
            <p className="field-note">{chosen.needsModel ? t['settings.modelRequired'] : t['settings.modelOptional']}</p>
          </div>
        </section>
      )}

      <section className="form-grid">
        <label htmlFor="lesson-language">{t['settings.language']}</label>
        <select id="lesson-language" value={draft.lessonLanguage} onChange={(e) => setDraft({ ...draft, lessonLanguage: e.target.value })}>
          {LESSON_LANGUAGES.map((l) => (
            <option key={l.code} value={l.code}>
              {l.name}
            </option>
          ))}
        </select>
      </section>

      <p>
        <button type="button" className="primary-button" disabled={!ready} onClick={() => onSave(draft)}>
          {t['settings.save']}
        </button>
        {!ready && <span className="field-note"> {t['settings.missing']}</span>}
      </p>
    </main>
  )
}
