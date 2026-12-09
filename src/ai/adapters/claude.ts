// Claude con l'SDK ufficiale di Anthropic, direttamente dal browser con la chiave (a pagamento) della Console.
// Output JSON vincolato con output_config.format; streaming per non andare in timeout sulle lezioni lunghe.
import Anthropic from '@anthropic-ai/sdk'
import { AiError, errorFromThrown } from '../errors.ts'
import type { CompletionRequest, CompletionResult } from '../types.ts'

type MessageParams = Anthropic.MessageCreateParamsNonStreaming

/** Ciò che serve dell'SDK: permette di sostituirlo nei test. */
export interface ClaudeClient {
  messages: {
    stream(params: MessageParams, options?: { signal?: AbortSignal }): { finalMessage(): Promise<Anthropic.Message> }
  }
}

export function createClaudeClient(apiKey: string): ClaudeClient {
  // I nuovi tentativi li gestisce withFallback, con avvisi per lo Studente.
  return new Anthropic({ apiKey, dangerouslyAllowBrowser: true, maxRetries: 0 })
}

const MAX_TOKENS = 16000

export async function claudeComplete(
  req: CompletionRequest,
  makeClient: (apiKey: string) => ClaudeClient = createClaudeClient,
): Promise<CompletionResult> {
  const content: Anthropic.ContentBlockParam[] = []
  if (req.attachment) {
    const { mimeType, data } = req.attachment
    if (mimeType === 'application/pdf') {
      content.push({ type: 'document', source: { type: 'base64', media_type: 'application/pdf', data } })
    } else if (['image/jpeg', 'image/png', 'image/gif', 'image/webp'].includes(mimeType)) {
      content.push({
        type: 'image',
        source: { type: 'base64', media_type: mimeType as 'image/jpeg' | 'image/png' | 'image/gif' | 'image/webp', data },
      })
    } else {
      throw new AiError('unsupported', `Claude non legge file di tipo ${mimeType}: allega un PDF o un'immagine.`)
    }
  }
  content.push({ type: 'text', text: req.prompt })

  let message: Anthropic.Message
  try {
    message = await makeClient(req.apiKey)
      .messages.stream(
        {
          model: req.model,
          max_tokens: MAX_TOKENS,
          system: req.system,
          messages: [{ role: 'user', content }],
          output_config: { format: { type: 'json_schema', schema: { ...req.schema } } },
        },
        { signal: req.signal },
      )
      .finalMessage()
  } catch (error) {
    throw claudeError(error)
  }

  if (message.stop_reason === 'refusal') throw new AiError('invalid-response', 'Claude ha rifiutato di rispondere.')
  if (message.stop_reason === 'max_tokens') throw new AiError('invalid-response', 'La risposta di Claude è stata troncata.')
  const text = message.content.map((b) => (b.type === 'text' ? b.text : '')).join('')
  if (!text.trim()) throw new AiError('invalid-response', 'Claude ha restituito una risposta vuota.')
  return { text, usage: { input: message.usage.input_tokens, output: message.usage.output_tokens } }
}

function claudeError(error: unknown): AiError {
  if (error instanceof Anthropic.APIUserAbortError) return new AiError('aborted', 'Richiesta annullata.')
  if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) {
    return new AiError('auth', 'Claude non accetta la chiave: serve una chiave della Console Anthropic con credito.', {
      status: error.status,
      detail: error.message,
    })
  }
  if (error instanceof Anthropic.RateLimitError) {
    return new AiError('busy', 'Claude: troppe richieste di fila o limite di spesa raggiunto.', { status: 429, detail: error.message })
  }
  if (error instanceof Anthropic.InternalServerError) {
    return new AiError('busy', 'Claude è sovraccarico in questo momento.', { status: error.status, detail: error.message })
  }
  if (error instanceof Anthropic.APIConnectionError) {
    return new AiError('network', 'Nessuna risposta da Claude: controlla la connessione.', { detail: error.message })
  }
  if (error instanceof Anthropic.APIError) {
    // 400 per credito esaurito o richiesta non valida, 404 per modello inesistente
    return new AiError('bad-request', `Claude ha rifiutato la richiesta (HTTP ${error.status}).`, {
      status: error.status,
      detail: error.message,
    })
  }
  return errorFromThrown(error, 'Claude')
}
