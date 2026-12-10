import { describe, expect, it } from 'vitest'
import type Anthropic from '@anthropic-ai/sdk'
import { SAMPLE_LESSON } from '../format/sample.ts'
import type { ClaudeClient } from './adapters/claude.ts'
import { AiError } from './errors.ts'
import { assignments, createRouter, needsSeparateReading, type RoutedProgress } from './router.ts'
import { route, type ProviderAccess } from './routing.ts'
import type { FetchLike } from './types.ts'

const gemini: ProviderAccess = { provider: 'gemini', apiKey: 'g' }
const claude: ProviderAccess = { provider: 'claude', apiKey: 'c' }
const groq: ProviderAccess = { provider: 'groq', apiKey: 'q' }
const noSleep = () => Promise.resolve()
const PDF = { mimeType: 'application/pdf', data: 'UERG', name: 'slide.pdf' }
const PNG = { mimeType: 'image/png', data: 'UE5H', name: 'foto.png' }

const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status })
const geminiOk = (payload: unknown) =>
  json({ status: 'completed', steps: [{ type: 'model_output', content: [{ type: 'text', text: JSON.stringify(payload) }] }] })

const openAiOk = (payload: unknown) => json({ choices: [{ message: { content: JSON.stringify(payload) }, finish_reason: 'stop' }] })

/** Servizi finti: registrano chi ha ricevuto cosa. */
function fakes(replies: { gemini?: Response[]; claude?: (unknown | Error)[]; groq?: Response[] }) {
  const log: { provider: string; prompt: string; attachment: boolean }[] = []
  const fetch = (async (url: string | URL | Request, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body)) as Record<string, unknown>
    const isGemini = String(url).includes('generativelanguage')
    const text = JSON.stringify(body)
    log.push({ provider: isGemini ? 'gemini' : 'groq', prompt: text, attachment: /UERG|UE5H/.test(text) })
    const next = (isGemini ? replies.gemini : replies.groq)?.shift()
    if (!next) throw new Error('nessuna risposta in coda')
    return next
  }) as unknown as FetchLike
  const claudeClient = (): ClaudeClient => ({
    messages: {
      stream: (params) => {
        const text = JSON.stringify(params)
        log.push({ provider: 'claude', prompt: text, attachment: /UERG|UE5H/.test(text) })
        const next = replies.claude?.shift()
        const reply =
          next instanceof Error
            ? Promise.reject(next)
            : Promise.resolve({
                content: [{ type: 'text', text: JSON.stringify(next) }],
                stop_reason: 'end_turn',
                usage: { input_tokens: 1, output_tokens: 1 },
              } as unknown as Anthropic.Message)
        return { finalMessage: () => reply }
      },
    },
  })
  return { deps: { transport: { fetch, claudeClient }, sleep: noSleep }, log }
}

describe('chi fa cosa', () => {
  it('con Gemini e Claude: Gemini legge, Claude scrive, valuta e rispiega', () => {
    expect(assignments([gemini, claude])).toEqual({ material: 'gemini', notes: 'gemini', lesson: 'claude', evaluate: 'claude', sideSheet: 'claude', review: 'claude' })
  })

  it('con una sola chiave fa tutto quel servizio', () => {
    expect(assignments([gemini])).toEqual({ material: 'gemini', notes: 'gemini', lesson: 'gemini', evaluate: 'gemini', sideSheet: 'gemini', review: 'gemini' })
  })

  it('Groq non legge i PDF ma le foto sì', () => {
    expect(assignments([groq]).material).toBeNull()
    expect(assignments([groq], 'image/png').material).toBe('groq')
    expect(route('material', [groq, claude], 'application/pdf').map((a) => a.provider)).toEqual(['claude'])
  })

  it('la lettura separata serve solo se chi legge meglio non è chi scrive', () => {
    expect(needsSeparateReading([gemini, claude], 'application/pdf')).toBe(true)
    expect(needsSeparateReading([gemini, groq], 'application/pdf')).toBe(false)
    expect(needsSeparateReading([claude], 'image/png')).toBe(false)
  })
})

describe('smistamento delle richieste', () => {
  it('senza Allegato la lezione la scrive Claude', async () => {
    const { deps, log } = fakes({ claude: [SAMPLE_LESSON] })
    const result = await createRouter([gemini, claude], deps).generateLesson({ question: 'Potenziale?', language: 'italiano' })
    expect(result.provider).toBe('claude')
    expect(log.map((l) => l.provider)).toEqual(['claude'])
  })

  it('il materiale lo legge Gemini, la lezione la scrive Claude dagli appunti', async () => {
    const { deps, log } = fakes({ gemini: [geminiOk({ notes: 'Slide 3: canali del sodio voltaggio-dipendenti.' })], claude: [SAMPLE_LESSON] })
    const progress: RoutedProgress[] = []
    const router = createRouter([gemini, claude], deps)
    const notes = await router.readMaterial({ question: 'Spiegami la slide 3', language: 'italiano', attachments: [PDF] }, { onProgress: (p) => progress.push(p) })
    const result = await router.generateLesson(
      { question: 'Spiegami la slide 3', language: 'italiano', material: notes.value },
      { onProgress: (p) => progress.push(p) },
    )
    expect(result.provider).toBe('claude')
    expect(log.map((l) => [l.provider, l.attachment])).toEqual([
      ['gemini', true],
      ['claude', false],
    ])
    expect(log[1].prompt).toContain('canali del sodio voltaggio-dipendenti')
    expect(progress.filter((p) => p.step === null).map((p) => [p.task, p.provider])).toEqual([
      ['material', 'gemini'],
      ['lesson', 'claude'],
    ])
  })

  it('le foto le legge anche Groq, se è l’unico', async () => {
    const { deps, log } = fakes({ groq: [openAiOk({ notes: 'foto' })] })
    await createRouter([groq], deps).readMaterial({ question: 'q', language: 'italiano', attachments: [PNG, PNG] })
    expect(log.map((l) => [l.provider, l.attachment])).toEqual([['groq', true]])
  })

  it('argomenti e condensazione vanno a Gemini, che ha il contesto più ampio', async () => {
    const { deps, log } = fakes({ gemini: [geminiOk({ topics: [{ title: 'Canali', parts: [2, 9] }] })] })
    const result = await createRouter([gemini, claude], deps).topics({ parts: [{ label: 'a', notes: 'x' }, { label: 'b', notes: 'y' }], question: '', language: 'it' })
    expect(log.map((l) => l.provider)).toEqual(['gemini'])
    expect(result.value).toEqual([{ title: 'Canali', parts: [1] }])
  })

  it('se Claude non risponde la lezione la scrive Gemini', async () => {
    const overloaded = Object.assign(new Error('overloaded'), { status: 529 })
    const { deps, log } = fakes({ claude: [overloaded, overloaded, overloaded, overloaded, overloaded, overloaded], gemini: [geminiOk(SAMPLE_LESSON)] })
    const progress: RoutedProgress[] = []
    const result = await createRouter([gemini, claude], deps).generateLesson(
      { question: 'q', language: 'italiano' },
      { onProgress: (p) => progress.push(p) },
    )
    expect(result.provider).toBe('gemini')
    expect(log.at(-1)?.provider).toBe('gemini')
    expect(progress.some((p) => p.step?.kind === 'switching' && p.step.to === 'Google Gemini')).toBe(true)
  })

  it('PDF senza nessun servizio che lo legga: errore chiaro, nessuna richiesta', async () => {
    const { deps, log } = fakes({})
    await expect(createRouter([groq], deps).readMaterial({ question: 'q', language: 'it', attachments: [PDF] })).rejects.toMatchObject({
      kind: 'unsupported',
    })
    expect(log).toEqual([])
  })

  it('se tutti falliscono e una chiave è rifiutata, lo dice', async () => {
    const { deps } = fakes({
      claude: [new AiError('auth', 'Claude non accetta la chiave.', { status: 401 })],
      gemini: Array.from({ length: 12 }, () => json({ error: 'x' }, 503)),
    })
    const error = await createRouter([gemini, claude], deps).generateLesson({ question: 'q', language: 'it' }).catch((e: unknown) => e)
    expect(error).toMatchObject({ kind: 'auth' })
    expect((error as { detail: string }).detail).toContain('Google Gemini')
  })

  it('la valutazione delle risposte va a Claude', async () => {
    const { deps, log } = fakes({ claude: [{ verdict: 'correct', feedback: 'Sì', resumeFromStep: 0 }] })
    const OUTLINE = { title: 'P', steps: [{ title: 'A', speech: 'a' }, { title: 'B', speech: 'b' }] }
    const result = await createRouter([gemini, claude], deps).evaluateAnswer({
      lesson: OUTLINE,
      stepIndex: 1,
      question: 'q',
      expectedAnswer: 'e',
      hint: 'h',
      answer: 'a',
      attempt: 1,
      language: 'italiano',
    })
    expect(result.provider).toBe('claude')
    expect(result.model).toBe('claude-haiku-5-5')
    expect(log.map((l) => l.provider)).toEqual(['claude'])
  })
})
