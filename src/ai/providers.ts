// I Servizi IA che lo Studente può scegliere, con i modelli in ordine dal più capace al più leggero.
import { claudeComplete, type ClaudeClient } from './adapters/claude.ts'
import { geminiComplete } from './adapters/gemini.ts'
import { openAiComplete } from './adapters/openai.ts'
import type { CompletionRequest, CompletionResult, FetchLike, ProviderId } from './types.ts'

export type AttachmentSupport = 'pdf-and-images' | 'images' | 'depends-on-model'

export interface ProviderInfo {
  id: ProviderId
  name: string
  /** Piano gratuito disponibile (Claude richiede credito nella Console). */
  free: boolean
  attachments: AttachmentSupport
  /** Immagini al massimo in una richiesta (limiti dei servizi, verificati a dicembre 2026; OpenRouter: prudenza). */
  maxImages: number
  /** Modelli per generare le lezioni, dal più capace. Vuoto: lo Studente deve indicarne uno. */
  models: readonly string[]
  /** Modelli veloci per le richieste brevi (valutare una risposta). */
  fastModels: readonly string[]
  /** Dove si crea la chiave. */
  keyUrl: string
}

export const PROVIDERS: Record<ProviderId, ProviderInfo> = {
  gemini: {
    id: 'gemini',
    name: 'Google Gemini',
    free: true,
    attachments: 'pdf-and-images',
    maxImages: 20,
    models: ['gemini-4-hydrogen', 'gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3.5-flash-lite'],
    fastModels: ['gemini-3.6-flash', 'gemini-3.5-flash-lite'],
    keyUrl: 'https://aistudio.google.com/apikey',
  },
  groq: {
    id: 'groq',
    name: 'Groq',
    free: true,
    attachments: 'images',
    maxImages: 3,
    models: ['qwen/qwen3.8-27b'],
    fastModels: ['qwen/qwen3.8-27b'],
    keyUrl: 'https://console.groq.com/keys',
  },
  openrouter: {
    id: 'openrouter',
    name: 'OpenRouter (modelli :free)',
    free: true,
    attachments: 'depends-on-model',
    maxImages: 4,
    models: [],
    fastModels: [],
    keyUrl: 'https://openrouter.ai/settings/keys',
  },
  qwen: {
    id: 'qwen',
    name: 'Qwen (Alibaba Cloud, Singapore)',
    free: true,
    attachments: 'images',
    maxImages: 8,
    models: [],
    fastModels: [],
    keyUrl: 'https://modelstudio.console.alibabacloud.com/',
  },
  claude: {
    id: 'claude',
    name: 'Claude (Anthropic, a pagamento)',
    free: false,
    attachments: 'pdf-and-images',
    maxImages: 20,
    models: ['claude-opus-5-5', 'claude-sonnet-5-5'],
    fastModels: ['claude-haiku-5-5', 'claude-sonnet-5-5'],
    keyUrl: 'https://platform.claude.com/settings/keys',
  },
}

const OPENAI_BASE_URLS: Partial<Record<ProviderId, string>> = {
  groq: 'https://api.groq.com/openai/v1',
  openrouter: 'https://openrouter.ai/api/v1',
  qwen: 'https://dashscope-intl.aliyuncs.com/compatible-mode/v1',
}

/** Modelli da provare in ordine: quello scelto dallo Studente, poi quelli predefiniti. */
export function modelsToTry(provider: ProviderId, preferred: string | undefined, fast = false): string[] {
  const info = PROVIDERS[provider]
  const defaults = fast ? [...info.fastModels, ...info.models] : info.models
  return [...new Set([preferred?.trim(), ...defaults].filter((m): m is string => !!m))]
}

export interface Transport {
  fetch?: FetchLike
  claudeClient?: (apiKey: string) => ClaudeClient
}

/** Una richiesta a un singolo modello del servizio scelto. */
export function complete(provider: ProviderId, req: CompletionRequest, transport: Transport = {}): Promise<CompletionResult> {
  switch (provider) {
    case 'gemini':
      return geminiComplete(req, transport.fetch)
    case 'claude':
      return claudeComplete(req, transport.claudeClient)
    case 'groq':
    case 'openrouter':
    case 'qwen':
      return openAiComplete(req, OPENAI_BASE_URLS[provider] as string, PROVIDERS[provider].name, transport.fetch)
  }
}
