// Servizi compatibili con l'API OpenAI (Groq, OpenRouter, Qwen): chat completions con json_schema strict.
// Questi servizi leggono le immagini ma non i PDF.
import { AiError, errorFromHttp, errorFromThrown } from '../errors.ts'
import type { CompletionRequest, CompletionResult, FetchLike } from '../types.ts'

interface ChatResponse {
  choices?: { message?: { content?: string | null; refusal?: string | null }; finish_reason?: string }[]
  usage?: { prompt_tokens?: number; completion_tokens?: number }
}

export async function openAiComplete(
  req: CompletionRequest,
  baseUrl: string,
  providerName: string,
  fetchFn: FetchLike = fetch,
): Promise<CompletionResult> {
  const content: Record<string, unknown>[] = [{ type: 'text', text: req.prompt }]
  if (req.attachment) {
    if (!req.attachment.mimeType.startsWith('image/')) {
      throw new AiError('unsupported', `${providerName} non legge i PDF: allega un'immagine o usa Gemini o Claude.`)
    }
    content.push({ type: 'image_url', image_url: { url: `data:${req.attachment.mimeType};base64,${req.attachment.data}` } })
  }

  let response: Response
  try {
    response = await fetchFn(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${req.apiKey}` },
      body: JSON.stringify({
        model: req.model,
        messages: [
          { role: 'system', content: req.system },
          { role: 'user', content },
        ],
        response_format: { type: 'json_schema', json_schema: { name: req.schemaName, strict: true, schema: req.schema } },
      }),
      signal: req.signal,
    })
  } catch (error) {
    throw errorFromThrown(error, providerName)
  }
  const body = await response.text()
  if (!response.ok) throw errorFromHttp(response.status, body, providerName)

  let data: ChatResponse
  try {
    data = JSON.parse(body) as ChatResponse
  } catch {
    throw new AiError('invalid-response', `${providerName} ha risposto in un formato inatteso.`, { detail: body.slice(0, 600) })
  }
  const choice = data.choices?.[0]
  if (choice?.message?.refusal) throw new AiError('invalid-response', `${providerName} ha rifiutato di rispondere.`)
  if (choice?.finish_reason === 'length') throw new AiError('invalid-response', `La risposta di ${providerName} è stata troncata.`)
  const text = choice?.message?.content ?? ''
  if (!text.trim()) throw new AiError('invalid-response', `${providerName} ha restituito una risposta vuota.`)
  return {
    text,
    usage: data.usage ? { input: data.usage.prompt_tokens ?? 0, output: data.usage.completion_tokens ?? 0 } : null,
  }
}
