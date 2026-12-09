import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import App from '../App.tsx'
import { DEFAULT_SETTINGS, currentKey, isReady, loadSettings, saveSettings, type Settings } from '../settings/settings.ts'
import { costOf, providerRows } from '../settings/providers-table.ts'
import { languageByCode } from '../settings/languages.ts'
import { STRINGS, fill } from '../strings.ts'
import { ErrorScreen } from './ErrorScreen.tsx'
import { QuestionScreen } from './QuestionScreen.tsx'
import { canSubmit } from './question.ts'
import { SettingsScreen } from './SettingsScreen.tsx'
import { estimatedFraction, progressText } from './generation.ts'

const t = STRINGS.it

function memoryStorage() {
  const data = new Map<string, string>()
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
    raw: data,
  }
}

const withGemini = (fields: Partial<Settings> = {}): Settings => ({
  ...DEFAULT_SETTINGS,
  provider: 'gemini',
  apiKeys: { gemini: 'k-test' },
  ...fields,
})

describe('impostazioni salvate', () => {
  it('senza nulla salvato non c’è un servizio predefinito', () => {
    expect(loadSettings(memoryStorage()).provider).toBeNull()
  })

  it('salva e rilegge servizio, modelli, chiavi e lingua', () => {
    const storage = memoryStorage()
    const settings = withGemini({ models: { openrouter: 'x/y:free' }, lessonLanguage: 'en-US' })
    saveSettings(settings, storage)
    expect(loadSettings(storage)).toEqual(settings)
  })

  it('se lo Studente non vuole, la chiave non viene salvata', () => {
    const storage = memoryStorage()
    saveSettings(withGemini({ rememberKey: false }), storage)
    expect([...storage.raw.values()].join()).not.toContain('k-test')
    expect(loadSettings(storage).apiKeys).toEqual({})
    expect(loadSettings(storage).provider).toBe('gemini')
  })

  it('ignora dati rovinati o servizi sconosciuti', () => {
    const storage = memoryStorage()
    storage.setItem('black_board.settings.v1', '{"provider":"chatgpt","apiKeys":{"chatgpt":"x","groq":3}}')
    expect(loadSettings(storage)).toMatchObject({ provider: null, apiKeys: {} })
    storage.setItem('black_board.settings.v1', 'non json')
    expect(loadSettings(storage)).toEqual(DEFAULT_SETTINGS)
  })

  it('è pronto solo con servizio, chiave e, se serve, modello', () => {
    expect(isReady(DEFAULT_SETTINGS)).toBe(false)
    expect(isReady(withGemini())).toBe(true)
    expect(isReady(withGemini({ apiKeys: { gemini: '  ' } }))).toBe(false)
    const openrouter = withGemini({ provider: 'openrouter', apiKeys: { openrouter: 'k' } })
    expect(isReady(openrouter)).toBe(false)
    expect(isReady({ ...openrouter, models: { openrouter: 'm:free' } })).toBe(true)
    expect(currentKey(openrouter)).toBe('k')
  })
})

describe('confronto dei servizi', () => {
  it('elenca tutti i servizi con costo, allegati e note', () => {
    const rows = providerRows(t)
    expect(rows.map((r) => r.id)).toEqual(['gemini', 'groq', 'openrouter', 'qwen', 'claude'])
    expect(costOf('qwen')).toBe('trial')
    expect(costOf('claude')).toBe('paid')
    expect(rows.find((r) => r.id === 'claude')?.cost).toBe(t['cost.paid'])
    expect(rows.find((r) => r.id === 'openrouter')?.needsModel).toBe(true)
  })

  it('la prima volta nessun servizio è scelto e non si può continuare', () => {
    const html = renderToStaticMarkup(<SettingsScreen settings={DEFAULT_SETTINGS} strings={t} onSave={() => undefined} />)
    expect(html).not.toContain('checked')
    expect(html).toMatch(/<button[^>]*disabled[^>]*>Salva e continua/)
    expect(html).not.toContain('api-key')
  })

  it('con un servizio scelto mostra la chiave come password e il link per crearla', () => {
    const html = renderToStaticMarkup(<SettingsScreen settings={withGemini()} strings={t} onSave={() => undefined} />)
    expect(html).toContain('type="password"')
    expect(html).toContain('https://aistudio.google.com/apikey')
    expect(html).not.toMatch(/<button[^>]*disabled[^>]*>Salva e continua/)
  })
})

describe('domanda', () => {
  it('serve una domanda o un allegato', () => {
    expect(canSubmit({ question: '  ', file: null })).toBe(false)
    expect(canSubmit({ question: 'perché?', file: null })).toBe(true)
    expect(canSubmit({ question: '', file: new File(['x'], 'a.png', { type: 'image/png' }) })).toBe(true)
  })

  const render = (provider: 'gemini' | 'groq', file: File | null) =>
    renderToStaticMarkup(
      <QuestionScreen
        strings={t}
        provider={provider}
        initial={{ question: 'q', file, languageCode: 'it-IT' }}
        onSubmit={() => undefined}
        onOpenSettings={() => undefined}
        onBack={() => undefined}
      />,
    )

  it('avvisa se il servizio non legge il PDF allegato', () => {
    const pdf = new File(['x'], 'appunti.pdf', { type: 'application/pdf' })
    expect(render('groq', pdf)).toContain(t['question.attachNoPdf'])
    expect(render('gemini', pdf)).not.toContain(t['question.attachNoPdf'])
    expect(render('gemini', pdf)).toContain('appunti.pdf')
  })

  it('accetta i PDF solo dai servizi che li leggono', () => {
    expect(render('gemini', null)).toContain('application/pdf')
    expect(render('groq', null)).toContain('accept="image/*"')
  })
})

describe('attesa', () => {
  it('racconta cosa sta succedendo', () => {
    expect(progressText(null, t)).toBe(t['generating.tip'])
    expect(progressText({ kind: 'trying', model: 'gemini-4-hydrogen' }, t)).toContain('gemini-4-hydrogen')
    expect(progressText({ kind: 'waiting', model: 'm', seconds: 3, reason: '' }, t)).toBe('m è occupato: riprovo tra 3 s')
    expect(progressText({ kind: 'switching', from: 'a', to: 'b', reason: '' }, t)).toBe('a non è disponibile: passo a b')
  })

  it('la barra sale e non arriva mai al 100 %', () => {
    expect(estimatedFraction(0)).toBe(0)
    expect(estimatedFraction(30)).toBeGreaterThan(estimatedFraction(10))
    expect(estimatedFraction(600)).toBeLessThanOrEqual(0.95)
  })
})

describe('errore', () => {
  it('con una chiave sbagliata mette in evidenza le impostazioni', () => {
    const html = renderToStaticMarkup(
      <ErrorScreen
        strings={t}
        message="Chiave non valida"
        detail="401"
        suggestSettings
        onRetry={() => undefined}
        onOpenSettings={() => undefined}
        onBack={() => undefined}
      />,
    )
    expect(html).toContain('Chiave non valida')
    expect(html).toMatch(/class="primary-button"[^>]*>Apri le impostazioni/)
  })
})

describe('home e testi', () => {
  it('offre una nuova lezione, la lezione d’esempio e le impostazioni', () => {
    const html = renderToStaticMarkup(<App />)
    expect(html).toContain(t.newLesson)
    expect(html).toContain(t.trySample)
    expect(html).toContain(t.settings)
  })

  it('riempie i segnaposto e lascia quelli sconosciuti', () => {
    expect(fill('{a} e {b}', { a: 1 })).toBe('1 e {b}')
  })

  it('la lingua sconosciuta ripiega sull’italiano', () => {
    expect(languageByCode('xx').name).toBe('italiano')
    expect(languageByCode('en-US').name).toBe('English')
  })
})
