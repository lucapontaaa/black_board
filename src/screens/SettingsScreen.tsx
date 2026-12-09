// Impostazioni: confronto dei Servizi IA con una Chiave per ciascuno, chi fa cosa, lingua delle lezioni.
import { useState } from 'react'
import { PROVIDERS, TASKS, assignments, type ProviderId } from '../ai/index.ts'
import { LESSON_LANGUAGES } from '../settings/languages.ts'
import { providerRows } from '../settings/providers-table.ts'
import { availableProviders, isReady, providerReady, type Settings } from '../settings/settings.ts'
import { fill, type Strings } from '../strings.ts'

export interface SettingsScreenProps {
  settings: Settings
  strings: Strings
  onSave: (settings: Settings) => void
  onBack?: () => void
}

export function SettingsScreen({ settings: initial, strings: t, onSave, onBack }: SettingsScreenProps) {
  const [draft, setDraft] = useState<Settings>(initial)
  const rows = providerRows(t)
  // servizio di cui si sta modificando la chiave: all'inizio nessuno, oppure il primo già pronto
  const [editing, setEditing] = useState<ProviderId | null>(() => rows.find((r) => providerReady(initial, r.id))?.id ?? null)
  const chosen = rows.find((r) => r.id === editing) ?? null
  const key = editing ? (draft.apiKeys[editing] ?? '') : ''
  const model = editing ? (draft.models[editing] ?? '') : ''
  const ready = isReady(draft)
  const roles = assignments(availableProviders(draft))

  const setKey = (value: string) => editing && setDraft({ ...draft, apiKeys: { ...draft.apiKeys, [editing]: value } })
  const setModel = (value: string) => editing && setDraft({ ...draft, models: { ...draft.models, [editing]: value } })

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
              <th>{t['settings.col.service']}</th>
              <th>{t['settings.col.cost']}</th>
              <th>{t['settings.col.files']}</th>
              <th>{t['settings.col.notes']}</th>
              <th>{t['settings.col.status']}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className={r.id === editing ? 'chosen' : undefined} onClick={() => setEditing(r.id)}>
                <td className="provider-name">{r.name}</td>
                <td>{r.cost}</td>
                <td>{r.files}</td>
                <td className="muted">{r.note}</td>
                <td>
                  <button
                    type="button"
                    className={`link-button inline${providerReady(draft, r.id) ? ' key-ready' : ''}`}
                    aria-pressed={r.id === editing}
                    onClick={(e) => {
                      e.stopPropagation()
                      setEditing(r.id)
                    }}
                  >
                    {providerReady(draft, r.id) ? t['settings.ready'] : t['settings.add']}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {chosen && (
        <section className="form-grid">
          <label htmlFor="api-key">{fill(t['settings.editing'], { name: chosen.name })}</label>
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
          </div>

          <label htmlFor="model">{t['settings.model']}</label>
          <div>
            <input id="model" type="text" spellCheck={false} value={model} onChange={(e) => setModel(e.target.value)} />
            <p className="field-note">{chosen.needsModel ? t['settings.modelRequired'] : t['settings.modelOptional']}</p>
          </div>
        </section>
      )}

      <section>
        <label className="checkbox">
          <input type="checkbox" checked={draft.rememberKey} onChange={(e) => setDraft({ ...draft, rememberKey: e.target.checked })} />
          {t['settings.remember']}
        </label>
      </section>

      <section>
        <h2>{t['settings.roles']}</h2>
        <table className="roles-table">
          <tbody>
            {TASKS.map((task) => {
              const who = roles[task]
              return (
                <tr key={task}>
                  <td>{t[`task.${task}`]}</td>
                  <td className={who ? 'provider-name' : 'muted'}>{who ? PROVIDERS[who].name : t['settings.nobody']}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
        <p className="field-note">{t['settings.rolesNote']}</p>
      </section>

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
