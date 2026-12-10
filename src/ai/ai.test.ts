import { describe, expect, it, vi } from 'vitest'
import type Anthropic from '@anthropic-ai/sdk'
import { SAMPLE_LESSON } from '../format/sample.ts'
import { claudeComplete, type ClaudeClient } from './adapters/claude.ts'
import { GEMINI_URL } from './adapters/gemini.ts'
import { fileToAttachment } from './attachment.ts'
import { createAi } from './client.ts'
import { AiError, errorFromHttp } from './errors.ts'
import { modelsToTry } from './providers.ts'
import { withFallback, type Progress } from './retry.ts'
import type { CompletionRequest, FetchLike } from './types.ts'

// --- aiuti -------------------------------------------------------------------------------------
interface Call {
  url: string
  headers: Record<string, string>
  body: Record<string, unknown>
}

/** Fetch finto: risponde con le risposte in coda e registra le chiamate. */
function fakeFetch(...responses: (Response | Error)[]) {
  const calls: Call[] = []
  const fn = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), headers: init?.headers as Record<string, string>, body: JSON.parse(String(init?.body)) })
    const next = responses.shift()
    if (!next) throw new Error('nessuna risposta in coda')
    if (next instanceof Error) throw next
    return next
  })
  return { fetch: fn as unknown as FetchLike, calls }
}

const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status })
const geminiOk = (payload: unknown) =>
  json({
    status: 'completed',
    steps: [{ type: 'model_output', content: [{ type: 'text', text: JSON.stringify(payload) }] }],
    usage: { total_input_tokens: 10, total_output_tokens: 20, total_thought_tokens: 5 },
  })
const openAiOk = (payload: unknown) =>
  json({ choices: [{ message: { content: JSON.stringify(payload) }, finish_reason: 'stop' }], usage: { prompt_tokens: 7, completion_tokens: 9 } })
const busy = () => new Response('{"error":"overloaded"}', { status: 503 })
const noSleep = () => Promise.resolve()

const OUTLINE = { title: 'Potenziale', steps: [{ title: 'A', speech: 'a' }, { title: 'B', speech: 'b' }, { title: 'C', speech: 'c' }] }

// --- errori ------------------------------------------------------------------------------------
describe('errori HTTP', () => {
  it('distingue chiave sbagliata, servizio occupato e richiesta rifiutata', () => {
    expect(errorFromHttp(401, '', 'X').kind).toBe('auth')
    expect(errorFromHttp(403, '', 'X').fatal).toBe(true)
    // Gemini: chiave sbagliata con HTTP 400
    const geminiBadKey = '{"error":{"code":400,"message":"API key not valid. Please pass a valid API key.","status":"INVALID_ARGUMENT","details":[{"reason":"API_KEY_INVALID"}]}}'
    expect(errorFromHttp(400, geminiBadKey, 'Gemini').kind).toBe('auth')
    expect(errorFromHttp(400, '{"error":{"message":"model not found"}}', 'X').kind).toBe('bad-request')
    expect(errorFromHttp(429, '', 'X').retryable).toBe(true)
    expect(errorFromHttp(503, '', 'X').kind).toBe('busy')
    expect(errorFromHttp(400, 'schema', 'X')).toMatchObject({ kind: 'bad-request', status: 400, detail: 'schema' })
  })
})

// --- modelli e riserve -------------------------------------------------------------------------
describe('modelli da provare', () => {
  it('mette prima il modello scelto, senza doppioni', () => {
    expect(modelsToTry('gemini', 'gemini-3.6-flash')).toEqual(['gemini-3.6-flash', 'gemini-4-hydrogen', 'gemini-3.8-flash', 'gemini-3.5-flash-lite'])
    expect(modelsToTry('claude', undefined, true)[0]).toBe('claude-haiku-5-5')
    expect(modelsToTry('openrouter', '  ')).toEqual([])
  })
})

describe('nuovi tentativi e riserve', () => {
  const busyError = () => new AiError('busy', 'occupato', { status: 503 })

  it('riprova lo stesso modello dopo 3 s se è occupato', async () => {
    const sleep = vi.fn(noSleep)
    const attempt = vi.fn().mockRejectedValueOnce(busyError()).mockResolvedValueOnce('ok')
    await expect(withFallback(['m1', 'm2'], attempt, { sleep })).resolves.toEqual({ value: 'ok', model: 'm1' })
    expect(sleep).toHaveBeenCalledWith(3000)
  })

  it('dopo tre tentativi passa al modello successivo e lo segnala', async () => {
    const progress: Progress[] = []
    const attempt = vi.fn(async (model: string) => {
      if (model === 'm1') throw busyError()
      return 'ok'
    })
    const result = await withFallback(['m1', 'm2'], attempt, { sleep: noSleep, onProgress: (p) => progress.push(p) })
    expect(result.model).toBe('m2')
    expect(attempt).toHaveBeenCalledTimes(4)
    expect(progress.map((p) => p.kind)).toEqual(['trying', 'waiting', 'waiting', 'switching', 'trying'])
  })

  it('con una richiesta rifiutata passa subito al modello successivo', async () => {
    const sleep = vi.fn(noSleep)
    const attempt = vi.fn().mockRejectedValueOnce(new AiError('bad-request', 'no')).mockResolvedValueOnce('ok')
    expect((await withFallback(['m1', 'm2'], attempt, { sleep })).model).toBe('m2')
    expect(sleep).not.toHaveBeenCalled()
  })

  it('con la chiave sbagliata si ferma subito', async () => {
    const attempt = vi.fn().mockRejectedValue(new AiError('auth', 'chiave'))
    await expect(withFallback(['m1', 'm2'], attempt, { sleep: noSleep })).rejects.toMatchObject({ kind: 'auth' })
    expect(attempt).toHaveBeenCalledTimes(1)
  })

  it('se falliscono tutti, riassume gli errori di ogni modello', async () => {
    const attempt = vi.fn().mockRejectedValue(new AiError('bad-request', 'rifiutata'))
    const error = (await withFallback(['m1', 'm2'], attempt, { sleep: noSleep }).catch((e) => e)) as AiError
    expect(error.message).toContain('Nessun modello disponibile')
    expect(error.detail).toBe('m1: rifiutata\nm2: rifiutata')
  })

  it('senza modelli chiede di indicarne uno', async () => {
    await expect(withFallback([], vi.fn())).rejects.toMatchObject({ kind: 'bad-request' })
  })
})

// --- adattatori --------------------------------------------------------------------------------
describe('Gemini', () => {
  it('manda chiave, modello e schema, e legge testo e consumo', async () => {
    const { fetch, calls } = fakeFetch(geminiOk(SAMPLE_LESSON))
    const ai = createAi({ provider: 'gemini', apiKey: ' chiave ' }, { transport: { fetch }, sleep: noSleep })
    const result = await ai.generateLesson({ question: 'Cos’è un potenziale d’azione?', language: 'italiano' })

    expect(calls[0].url).toBe(GEMINI_URL)
    expect(calls[0].headers['x-goog-api-key']).toBe('chiave')
    expect(calls[0].body).toMatchObject({ model: 'gemini-4-hydrogen', response_format: { mime_type: 'application/json' } })
    expect(calls[0].body.input).toEqual([{ type: 'text', text: "Student's question: Cos’è un potenziale d’azione?" }])
    expect(String(calls[0].body.system_instruction)).toContain('Language of the speech and of everything written on the board: italiano.')
    expect(result.value).toEqual(SAMPLE_LESSON)
    expect(result.usage).toEqual({ input: 10, output: 20, thinking: 5 })
    expect(result.model).toBe('gemini-4-hydrogen')
  })

  it('legge un blocco di più file e dice quale parte del materiale è', async () => {
    const { fetch, calls } = fakeFetch(geminiOk({ notes: 'Pagine 31–60: canali ionici.' }))
    const ai = createAi({ provider: 'gemini', apiKey: 'k' }, { transport: { fetch }, sleep: noSleep })
    const result = await ai.readMaterial({
      question: 'q',
      language: 'italiano',
      part: 'slide.pdf, pagine 31–60 di 120',
      attachments: [
        { mimeType: 'application/pdf', data: 'UERG' },
        { mimeType: 'image/jpeg', data: 'JPG' },
      ],
    })
    expect(result.value).toBe('Pagine 31–60: canali ionici.')
    expect((calls[0].body.input as unknown[]).slice(0, 2)).toEqual([
      { type: 'document', data: 'UERG', mime_type: 'application/pdf' },
      { type: 'image', data: 'JPG', mime_type: 'image/jpeg' },
    ])
    expect(String(calls[0].body.system_instruction)).toContain('ONE PART of a longer material (slide.pdf, pagine 31–60 di 120)')
  })

  it('con il modello migliore occupato usa quello di riserva', async () => {
    const { fetch, calls } = fakeFetch(busy(), busy(), busy(), geminiOk(SAMPLE_LESSON))
    const ai = createAi({ provider: 'gemini', apiKey: 'k' }, { transport: { fetch }, sleep: noSleep })
    const result = await ai.generateLesson({ question: 'q', language: 'italiano' })
    expect(result.model).toBe('gemini-3.8-flash')
    expect(calls.map((c) => c.body.model)).toEqual(['gemini-4-hydrogen', 'gemini-4-hydrogen', 'gemini-4-hydrogen', 'gemini-3.8-flash'])
  })

  it('una lezione non valida conta come errore del modello', async () => {
    const { fetch } = fakeFetch(geminiOk({ title: 'vuota', steps: [] }), geminiOk(SAMPLE_LESSON))
    const ai = createAi({ provider: 'gemini', apiKey: 'k' }, { transport: { fetch }, sleep: noSleep })
    expect((await ai.generateLesson({ question: 'q', language: 'italiano' })).model).toBe('gemini-3.8-flash')
  })

  it('una risposta non completata è un errore', async () => {
    const { fetch } = fakeFetch(json({ status: 'failed', errors: ['x'] }))
    const ai = createAi({ provider: 'gemini', apiKey: 'k', model: 'solo' }, { transport: { fetch }, sleep: noSleep })
    // dopo "solo" proverebbe i predefiniti: basta controllare il primo errore
    const error = await ai.generateLesson({ question: 'q', language: 'it' }).catch((e: AiError) => e)
    expect(error).toBeInstanceOf(AiError)
  })
})

describe('servizi compatibili OpenAI', () => {
  it('Groq: chiave Bearer, json_schema strict e immagine come data URL', async () => {
    const { fetch, calls } = fakeFetch(openAiOk(SAMPLE_LESSON))
    const ai = createAi({ provider: 'groq', apiKey: 'gsk' }, { transport: { fetch }, sleep: noSleep })
    const { fetch: f2, calls: c2 } = fakeFetch(openAiOk({ notes: 'appunti' }))
    const reader = createAi({ provider: 'groq', apiKey: 'gsk' }, { transport: { fetch: f2 }, sleep: noSleep })
    await reader.readMaterial({ question: 'q', language: 'English', attachments: [{ mimeType: 'image/png', data: 'AAA' }] })
    const result = await ai.generateLesson({ question: 'q', language: 'English' })
    expect(calls[0].url).toBe('https://api.groq.com/openai/v1/chat/completions')
    expect(calls[0].headers.Authorization).toBe('Bearer gsk')
    expect(calls[0].body.response_format).toMatchObject({ type: 'json_schema', json_schema: { name: 'lesson', strict: true } })
    const readMessages = c2[0].body.messages as { content: unknown }[]
    expect(readMessages[1].content).toContainEqual({ type: 'image_url', image_url: { url: 'data:image/png;base64,AAA' } })
    expect(result.usage).toEqual({ input: 7, output: 9 })
  })

  it('non manda i PDF e lo dice subito', async () => {
    const { fetch, calls } = fakeFetch()
    const ai = createAi({ provider: 'qwen', apiKey: 'k', model: 'qwen-plus' }, { transport: { fetch }, sleep: noSleep })
    await expect(ai.readMaterial({ question: 'q', language: 'it', attachments: [{ mimeType: 'application/pdf', data: 'x' }] })).rejects.toMatchObject({
      kind: 'unsupported',
    })
    expect(calls).toHaveLength(0)
  })

  it('OpenRouter senza modello chiede di sceglierne uno', async () => {
    const ai = createAi({ provider: 'openrouter', apiKey: 'k' }, { sleep: noSleep })
    await expect(ai.generateLesson({ question: 'q', language: 'it' })).rejects.toThrow('quale modello')
  })

  it('una risposta troncata è un errore del modello', async () => {
    const { fetch } = fakeFetch(json({ choices: [{ message: { content: '{"tit' }, finish_reason: 'length' }] }))
    const ai = createAi({ provider: 'groq', apiKey: 'k' }, { transport: { fetch }, sleep: noSleep })
    await expect(ai.generateLesson({ question: 'q', language: 'it' })).rejects.toThrow('troncata')
  })
})

describe('Claude', () => {
  const message = (fields: Partial<Anthropic.Message>): Anthropic.Message =>
    ({
      content: [{ type: 'text', text: JSON.stringify(SAMPLE_LESSON) }],
      stop_reason: 'end_turn',
      usage: { input_tokens: 3, output_tokens: 4 },
      ...fields,
    }) as Anthropic.Message

  function fakeClient(reply: Anthropic.Message | Error) {
    const seen: { key?: string; params?: Record<string, unknown> } = {}
    const make = (apiKey: string): ClaudeClient => {
      seen.key = apiKey
      return {
        messages: {
          stream: (params) => {
            seen.params = params as unknown as Record<string, unknown>
            return { finalMessage: () => (reply instanceof Error ? Promise.reject(reply) : Promise.resolve(reply)) }
          },
        },
      }
    }
    return { make, seen }
  }

  const req: CompletionRequest = {
    apiKey: 'sk-ant',
    model: 'claude-opus-5-5',
    system: 'sys',
    prompt: 'domanda',
    schema: { type: 'object' },
    schemaName: 'lesson',
    attachments: [{ mimeType: 'application/pdf', data: 'PDF' }],
  }

  it('usa l’output strutturato e manda il PDF come documento', async () => {
    const { make, seen } = fakeClient(message({}))
    const result = await claudeComplete(req, make)
    expect(seen.key).toBe('sk-ant')
    expect(seen.params).toMatchObject({ model: 'claude-opus-5-5', system: 'sys', output_config: { format: { type: 'json_schema', schema: { type: 'object' } } } })
    const messages = seen.params?.messages as { content: unknown[] }[] | undefined
    const content = messages?.[0]?.content ?? []
    expect(content[0]).toEqual({ type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: 'PDF' } })
    expect(JSON.parse(result.text)).toEqual(SAMPLE_LESSON)
    expect(result.usage).toEqual({ input: 3, output: 4 })
  })

  it('segnala rifiuto e risposta troncata', async () => {
    await expect(claudeComplete(req, fakeClient(message({ stop_reason: 'refusal' })).make)).rejects.toThrow('rifiutato')
    await expect(claudeComplete(req, fakeClient(message({ stop_reason: 'max_tokens' })).make)).rejects.toThrow('troncata')
  })

  it('un errore di rete diventa un errore riprovabile', async () => {
    const error = await claudeComplete(req, fakeClient(new Error('offline')).make).catch((e: AiError) => e)
    expect(error).toMatchObject({ kind: 'network' })
  })
})

// --- richieste brevi ---------------------------------------------------------------------------
describe('valutazione della risposta socratica', () => {
  const input = {
    lesson: OUTLINE,
    stepIndex: 2,
    question: 'Cosa succede al sodio?',
    expectedAnswer: 'Entra',
    hint: 'Dove è più concentrato?',
    answer: 'Esce',
    attempt: 1,
    language: 'italiano',
  }

  it('usa un modello veloce e restituisce verdetto e commento', async () => {
    const { fetch, calls } = fakeFetch(geminiOk({ verdict: 'wrong', feedback: ' Pensa al gradiente. ', resumeFromStep: 0 }))
    const ai = createAi({ provider: 'gemini', apiKey: 'k' }, { transport: { fetch }, sleep: noSleep })
    const { value } = await ai.evaluateAnswer(input)
    expect(calls[0].body.model).toBe('gemini-3.6-flash')
    expect(String(calls[0].body.input && JSON.stringify(calls[0].body.input))).toContain('ATTEMPT: 1')
    expect(value).toEqual({ verdict: 'wrong', feedback: 'Pensa al gradiente.', resumeFromStep: null })
  })

  it('converte il passo da cui ripartire e ignora quelli non precedenti', async () => {
    const ask = async (resumeFromStep: number) => {
      const { fetch } = fakeFetch(geminiOk({ verdict: 'partial', feedback: 'f', resumeFromStep }))
      return (await createAi({ provider: 'gemini', apiKey: 'k' }, { transport: { fetch } }).evaluateAnswer(input)).value.resumeFromStep
    }
    expect(await ask(1)).toBe(0)
    expect(await ask(2)).toBe(1)
    expect(await ask(3)).toBeNull() // è il passo chiave stesso
    expect(await ask(9)).toBeNull()
  })
})

describe('Foglio volante', () => {
  it('tiene al massimo tre passi, senza passi chiave, e indica da dove riprendere', async () => {
    const steps = SAMPLE_LESSON.steps.slice(0, 4)
    const { fetch } = fakeFetch(geminiOk({ title: 'Rispiego', steps, resumeFromStep: 1 }))
    const ai = createAi({ provider: 'gemini', apiKey: 'k' }, { transport: { fetch } })
    const { value } = await ai.sideSheet({ lesson: OUTLINE, stepIndex: 2, message: 'Non capisco perché entra', language: 'italiano' })
    expect(value.lesson.steps).toHaveLength(3)
    expect(value.lesson.steps.every((s) => !s.isKey && !s.socraticQuestion)).toBe(true)
    expect(value.resumeFromStep).toBe(0)
  })

  it('senza indicazione valida riprende dal passo corrente', async () => {
    const { fetch } = fakeFetch(geminiOk({ title: 'R', steps: SAMPLE_LESSON.steps.slice(0, 1), resumeFromStep: 0 }))
    const ai = createAi({ provider: 'gemini', apiKey: 'k' }, { transport: { fetch } })
    expect((await ai.sideSheet({ lesson: OUTLINE, stepIndex: 1, message: '?', language: 'it' })).value.resumeFromStep).toBe(1)
  })
})

describe('chiave e allegati', () => {
  it('senza chiave non chiama il servizio', async () => {
    const { fetch, calls } = fakeFetch()
    await expect(createAi({ provider: 'gemini', apiKey: ' ' }, { transport: { fetch } }).generateLesson({ question: 'q', language: 'it' })).rejects.toMatchObject({
      kind: 'auth',
    })
    expect(calls).toHaveLength(0)
  })

  it('legge un allegato in base64 e rifiuta tipi e dimensioni non ammessi', async () => {
    const pdf = new Blob([new Uint8Array([37, 80, 68, 70])], { type: 'application/pdf' })
    expect(await fileToAttachment(pdf)).toMatchObject({ mimeType: 'application/pdf', data: 'JVBERg==' })
    await expect(fileToAttachment(new Blob(['x'], { type: 'text/plain' }))).rejects.toMatchObject({ kind: 'unsupported' })
    const huge = { type: 'image/png', size: 21 * 1024 * 1024 } as Blob
    await expect(fileToAttachment(huge)).rejects.toThrow('troppo grande')
  })
})
