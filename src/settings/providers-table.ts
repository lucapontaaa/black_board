// Confronto dei Servizi IA mostrato allo Studente: costo, allegati, note.
import { PROVIDERS, type ProviderId } from '../ai/index.ts'
import type { Strings } from '../strings.ts'

/** Ordine del confronto: gratuiti, poi a tempo, poi a pagamento. Nessuno è predefinito. */
export const PROVIDER_ORDER: readonly ProviderId[] = ['gemini', 'groq', 'openrouter', 'qwen', 'claude']

export type CostKind = 'free' | 'trial' | 'paid'

export function costOf(id: ProviderId): CostKind {
  if (id === 'qwen') return 'trial'
  return PROVIDERS[id].free ? 'free' : 'paid'
}

export interface ProviderRow {
  id: ProviderId
  name: string
  cost: string
  files: string
  note: string
  keyUrl: string
  needsModel: boolean
}

export function providerRows(t: Strings): ProviderRow[] {
  return PROVIDER_ORDER.map((id) => {
    const info = PROVIDERS[id]
    return {
      id,
      name: info.name,
      cost: t[`cost.${costOf(id)}`],
      files: t[`files.${info.attachments}`],
      note: t[`note.${id}`],
      keyUrl: info.keyUrl,
      needsModel: info.models.length === 0,
    }
  })
}
