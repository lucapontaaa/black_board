// Il servizio IA più adatto per ogni compito, fra quelli di cui lo Studente ha la chiave.
// Se il primo fallisce (occupato, quota finita, chiave rifiutata…) si passa al successivo.
import { PROVIDERS } from './providers.ts'
import type { ProviderId } from './types.ts'

export type Task = 'material' | 'notes' | 'lesson' | 'evaluate' | 'sideSheet' | 'review'

export const TASKS: readonly Task[] = ['material', 'notes', 'lesson', 'evaluate', 'sideSheet', 'review']

/**
 * Ordine di preferenza per compito. Scelta iniziale, da rivedere con prove vere:
 * - leggere PDF e foto: Gemini (PDF nativi fino a 1000 pagine, contesto 1M, gratuito), poi Claude;
 * - scrivere e spiegare (lezione, Foglio volante, Ripasso): Claude, poi Gemini;
 * - valutare una risposta: Claude (Haiku, veloce ed economico), poi Gemini Flash.
 * Groq, OpenRouter e Qwen restano come riserve.
 */
export const TASK_PREFERENCE: Record<Task, readonly ProviderId[]> = {
  material: ['gemini', 'claude', 'qwen', 'groq', 'openrouter'],
  // argomenti e condensazione di appunti lunghi: serve un contesto ampio
  notes: ['gemini', 'claude', 'qwen', 'groq', 'openrouter'],
  lesson: ['claude', 'gemini', 'groq', 'openrouter', 'qwen'],
  evaluate: ['claude', 'gemini', 'groq', 'openrouter', 'qwen'],
  sideSheet: ['claude', 'gemini', 'groq', 'openrouter', 'qwen'],
  review: ['claude', 'gemini', 'groq', 'openrouter', 'qwen'],
}

/** Un servizio utilizzabile: chiave presente e, se serve, modello indicato. */
export interface ProviderAccess {
  provider: ProviderId
  apiKey: string
  model?: string
}

/** Il servizio sa leggere un Allegato di questo tipo? ("depends-on-model": si prova.) */
export function canRead(provider: ProviderId, mimeType: string): boolean {
  const support = PROVIDERS[provider].attachments
  if (mimeType === 'application/pdf') return support === 'pdf-and-images'
  return mimeType.startsWith('image/')
}

/** Servizi da provare per un compito, in ordine. Per "material" solo quelli che leggono l'Allegato. */
export function route(task: Task, available: readonly ProviderAccess[], attachmentType?: string): ProviderAccess[] {
  const byId = new Map(available.map((a) => [a.provider, a]))
  return TASK_PREFERENCE[task]
    .map((id) => byId.get(id))
    .filter((a): a is ProviderAccess => a !== undefined)
    .filter((a) => task !== 'material' || !attachmentType || canRead(a.provider, attachmentType))
}
