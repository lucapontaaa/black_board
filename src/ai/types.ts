// Tipi comuni ai Servizi IA.

export type ProviderId = 'gemini' | 'groq' | 'openrouter' | 'qwen' | 'claude'

/** Allegato dello Studente, già codificato in base64. */
export interface Attachment {
  mimeType: string
  /** Contenuto in base64, senza il prefisso "data:". */
  data: string
  name?: string
}

/** Una richiesta all'IA con risposta JSON vincolata da uno schema. */
export interface CompletionRequest {
  apiKey: string
  model: string
  system: string
  prompt: string
  /** File da leggere insieme al prompt: tutti PDF oppure tutte immagini (un blocco del materiale). */
  attachments?: readonly Attachment[]
  schema: Readonly<Record<string, unknown>>
  /** Nome breve dello schema (richiesto dai servizi compatibili OpenAI). */
  schemaName: string
  signal?: AbortSignal
}

export interface Usage {
  input: number
  output: number
  /** Token di ragionamento, se il servizio li riporta. */
  thinking?: number
}

export interface CompletionResult {
  /** Il JSON prodotto dal modello, come testo. */
  text: string
  usage: Usage | null
}

export type FetchLike = typeof fetch
