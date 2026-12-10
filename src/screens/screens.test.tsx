import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import App from '../App.tsx'
import { DEFAULT_SETTINGS, availableProviders, isReady, loadSettings, saveSettings, type Settings } from '../settings/settings.ts'
import { costOf, providerRows } from '../settings/providers-table.ts'
import { languageByCode } from '../settings/languages.ts'
import { STRINGS, fill } from '../strings.ts'
import { ErrorScreen } from './ErrorScreen.tsx'
import { QuestionScreen } from './QuestionScreen.tsx'
import { canSubmit, fileProblem } from './question.ts'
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
  apiKeys: { gemini: 'k-test' },
  ...fields,
})

describe('impostazioni salvate', () => {
  it('senza nulla salvato non c’è un servizio predefinito', () => {
    expect(loadSettings(memoryStorage()).apiKeys).toEqual({})
    expect(isReady(loadSettings(memoryStorage()))).toBe(false)
  })

  it('salva e rilegge servizio, modelli, chiavi e lingua', () => {
    const storage = memoryStorage()
    const settings = withGemini({ models: { openrouter: 'x/y:free' }, lessonLanguage: 'en-US' })
    saveSettings(settings, storage)
    expect(loadSettings(storage)).toEqual(settings)
  })

  it('ricorda l’ultimo Tutor scelto; un valore sconosciuto torna a quello predefinito', () => {
    const storage = memoryStorage()
    saveSettings(withGemini({ tutor: 'sara' }), storage)
    expect(loadSettings(storage).tutor).toBe('sara')
    storage.setItem('black_board.settings.v1', JSON.stringify({ tutor: 'gandalf' }))
    expect(loadSettings(storage).tutor).toBe('marta')
  })

  it('se lo Studente non vuole, la chiave non viene salvata', () => {
    const storage = memoryStorage()
    saveSettings(withGemini({ rememberKey: false }), storage)
    expect([...storage.raw.values()].join()).not.toContain('k-test')
    expect(loadSettings(storage).apiKeys).toEqual({})
    expect(loadSettings(storage).lessonLanguage).toBe('it-IT')
  })

  it('ignora dati rovinati o servizi sconosciuti', () => {
    const storage = memoryStorage()
    storage.setItem('black_board.settings.v1', '{"provider":"chatgpt","apiKeys":{"chatgpt":"x","groq":3}}')
    expect(loadSettings(storage)).toMatchObject({ apiKeys: {} })
    storage.setItem('black_board.settings.v1', 'non json')
    expect(loadSettings(storage)).toEqual(DEFAULT_SETTINGS)
  })

  it('è pronto con almeno un servizio con chiave e, se serve, modello', () => {
    expect(isReady(DEFAULT_SETTINGS)).toBe(false)
    expect(isReady(withGemini())).toBe(true)
    expect(isReady(withGemini({ apiKeys: { gemini: '  ' } }))).toBe(false)
    const openrouter = withGemini({ apiKeys: { openrouter: 'k' } })
    expect(isReady(openrouter)).toBe(false)
    expect(isReady({ ...openrouter, models: { openrouter: 'm:free' } })).toBe(true)
  })

  it('elenca i servizi utilizzabili con chiave e modello', () => {
    const s = withGemini({ apiKeys: { gemini: ' g ', claude: 'c', groq: '' }, models: { claude: 'claude-sonnet-5-5' } })
    expect(availableProviders(s)).toEqual([
      { provider: 'gemini', apiKey: 'g', model: undefined },
      { provider: 'claude', apiKey: 'c', model: 'claude-sonnet-5-5' },
    ])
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

  it('la prima volta nessuna chiave, nessuno fa nulla e non si può continuare', () => {
    const html = renderToStaticMarkup(<SettingsScreen settings={DEFAULT_SETTINGS} strings={t} onSave={() => undefined} />)
    expect(html).toMatch(/<button[^>]*disabled[^>]*>Salva e continua/)
    expect(html).not.toContain('api-key')
    expect(html.split(t['settings.nobody']).length - 1).toBe(6)
  })

  it('con una chiave mostra il campo password, il link per crearla e chi fa cosa', () => {
    const html = renderToStaticMarkup(<SettingsScreen settings={withGemini()} strings={t} onSave={() => undefined} />)
    expect(html).toContain('type="password"')
    expect(html).toContain('https://aistudio.google.com/apikey')
    expect(html).not.toMatch(/<button[^>]*disabled[^>]*>Salva e continua/)
    expect(html).not.toContain(t['settings.nobody'])
  })

  it('con Gemini e Claude: Gemini legge, Claude scrive e valuta', () => {
    const html = renderToStaticMarkup(
      <SettingsScreen settings={withGemini({ apiKeys: { gemini: 'g', claude: 'c' } })} strings={t} onSave={() => undefined} />,
    )
    expect(html).toMatch(/Legge PDF e foto<\/td><td class="provider-name">Google Gemini/)
    expect(html).toMatch(/Scrive e spiega la lezione alla lavagna<\/td><td class="provider-name">Claude/)
  })
})

describe('domanda', () => {
  const pdf = (name = 'appunti.pdf', size = 10) => new File([new Uint8Array(size)], name, { type: 'application/pdf' })
  const chosen = (file: File, pages = '') => ({ file, pages })

  it('serve una domanda o un allegato, e allegati validi', () => {
    expect(canSubmit({ question: '  ', files: [] })).toBe(false)
    expect(canSubmit({ question: 'perché?', files: [] })).toBe(true)
    expect(canSubmit({ question: '', files: [chosen(new File(['x'], 'a.png', { type: 'image/png' }))] })).toBe(true)
    expect(canSubmit({ question: 'q', files: [chosen(pdf(), '40-30')] })).toBe(false)
  })

  it('controlla tipo, numero e dimensione degli allegati, e le pagine', () => {
    expect(fileProblem([chosen(pdf(), '30–55')])).toBeNull()
    expect(fileProblem([chosen(new File(['x'], 'a.docx', { type: 'application/msword' }))])).toEqual({ kind: 'type', name: 'a.docx' })
    expect(fileProblem(Array.from({ length: 11 }, () => chosen(pdf())))).toEqual({ kind: 'count' })
    const big = { file: { name: 'grande.pdf', type: 'application/pdf', size: 51 * 1048576 } as File, pages: '' }
    expect(fileProblem([big])).toEqual({ kind: 'fileSize', name: 'grande.pdf', mb: 51 })
    const half = { file: { name: 'm.pdf', type: 'application/pdf', size: 45 * 1048576 } as File, pages: '' }
    expect(fileProblem([half, half, half])).toEqual({ kind: 'totalSize', mb: 135 })
    expect(fileProblem([chosen(pdf('x.pdf'), 'tutte')])).toEqual({ kind: 'pages', name: 'x.pdf' })
  })

  const render = (provider: 'gemini' | 'groq', files: File[]) =>
    renderToStaticMarkup(
      <QuestionScreen
        strings={t}
        available={[{ provider, apiKey: 'k' }]}
        initial={{ question: 'q', files: files.map((f) => chosen(f)), languageCode: 'it-IT', tutor: 'marta' }}
        onSubmit={() => undefined}
        onOpenSettings={() => undefined}
        onBack={() => undefined}
      />,
    )

  it('accetta più file e chiede le pagine solo per i PDF', () => {
    const html = render('gemini', [pdf('slide.pdf'), new File(['x'], 'lavagna.jpg', { type: 'image/jpeg' })])
    expect(html).toContain('slide.pdf')
    expect(html).toContain('lavagna.jpg')
    expect(html).toContain('multiple')
    expect(html.match(/class="pages-input"/g)).toHaveLength(1)
  })

  it('accetta i PDF anche con servizi che leggono solo immagini (le pagine diventano immagini)', () => {
    expect(render('groq', [])).toContain('application/pdf')
  })
})

describe('attesa', () => {
  it('racconta cosa sta succedendo', () => {
    const at = (step: Parameters<typeof progressText>[0] extends infer R ? (R extends { step: infer S } ? S : never) : never) =>
      progressText({ task: 'lesson', provider: 'gemini', step }, t)
    expect(progressText(null, t)).toBe(t['generating.tip'])
    expect(progressText({ task: 'material', provider: 'gemini', step: null }, t)).toBe('Google Gemini legge il materiale')
    expect(progressText({ task: 'lesson', provider: 'claude', step: null }, t)).toContain('scrive la lezione')
    expect(at({ kind: 'trying', model: 'gemini-4-hydrogen' })).toBe('Google Gemini scrive la lezione (gemini-4-hydrogen)')
    expect(progressText({ task: 'material', provider: 'gemini', step: { kind: 'trying', model: 'm' } }, t)).toBe(
      'Google Gemini legge il materiale (m)',
    )
    expect(at({ kind: 'waiting', model: 'm', seconds: 3, reason: '' })).toBe('m è occupato: riprovo tra 3 s')
    expect(at({ kind: 'switching', from: 'a', to: 'b', reason: '' })).toBe('a non è disponibile: passo a b')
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
