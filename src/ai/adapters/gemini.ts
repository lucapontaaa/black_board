// Google Gemini, Interactions API: PDF e immagini inline, risposta JSON vincolata dallo schema.
import { AiError, errorFromHttp, errorFromThrown } from '../errors.ts'
import type { CompletionRequest, CompletionResult, FetchLike } from '../types.ts'

export const GEMINI_URL = 'https://generativelanguage.googleapis.com/v1beta/interactions'

interface InteractionResponse {
  status?: string
  errors?: unknown
  steps?: { type: string; content?: { type: string; text?: string }[] }[]
  usage?: { total_input_tokens?: number; total_output_tokens?: number; total_thought_tokens?: number }
}

export async function geminiComplete(req: CompletionRequest, fetchFn: FetchLike = fetch): Promise<CompletionResult> {
  const input: Record<string, unknown>[] = []
  if (req.attachment) {
    const isPdf = req.attachment.mimeType === 'application/pdf'
    input.push({ type: isPdf ? 'document' : 'image', data: req.attachment.data, mime_type: req.attachment.mimeType })
  }
  input.push({ type: 'text', text: req.prompt })

  let response: Response
  try {
    response = await fetchFn(GEMINI_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': req.apiKey },
      body: JSON.stringify({
        model: req.model,
        system_instruction: req.system,
        input,
        response_format: { type: 'text', mime_type: 'application/json', schema: req.schema },
      }),
      signal: req.signal,
    })
  } catch (error) {
    throw errorFromThrown(error, 'Gemini')
  }
  const body = await response.text()
  if (!response.ok) throw errorFromHttp(response.status, body, 'Gemini')

  let data: InteractionResponse
  try {
    data = JSON.parse(body) as InteractionResponse
  } catch {
    throw new AiError('invalid-response', 'Gemini ha risposto in un formato inatteso.', { detail: body.slice(0, 600) })
  }
  if (data.status && data.status !== 'completed') {
    throw new AiError('invalid-response', `Gemini non ha completato la risposta (stato ${data.status}).`, {
      detail: JSON.stringify(data.errors ?? '').slice(0, 600),
    })
  }
  const last = data.steps?.filter((s) => s.type === 'model_output').at(-1)
  const text = last?.content?.filter((c) => c.type === 'text').map((c) => c.text ?? '').join('') ?? ''
  if (!text.trim()) throw new AiError('invalid-response', 'Gemini ha restituito una risposta vuota.')
  const u = data.usage
  return {
    text,
    usage: u
      ? { input: u.total_input_tokens ?? 0, output: u.total_output_tokens ?? 0, thinking: u.total_thought_tokens }
      : null,
  }
}
