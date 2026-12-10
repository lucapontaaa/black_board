// Impostazioni dello Studente, salvate nel browser (localStorage).
// La Chiave si salva solo se lo Studente lascia attivo "ricorda la chiave"; altrimenti vive in memoria.
import { PROVIDERS, type ProviderAccess, type ProviderId } from '../ai/index.ts'
import { DEFAULT_TUTOR, isTutorId, type TutorId } from '../tutors/index.ts'

// Nessun servizio predefinito: lo Studente mette le chiavi dei servizi che vuole,
// e per ogni compito si usa il più adatto fra questi (vedi ai/routing.ts).
export interface Settings {
  /** Modello scelto per servizio ("" = quelli predefiniti). */
  models: Partial<Record<ProviderId, string>>
  /** Chiavi per servizio, così si può cambiare servizio senza reinserirle. */
  apiKeys: Partial<Record<ProviderId, string>>
  rememberKey: boolean
  /** Codice della lingua delle lezioni. */
  lessonLanguage: string
  /** Metodo socratico attivo all'apertura delle lezioni. */
  socratic: boolean
  /** L'ultimo Tutor scelto, proposto per la prossima lezione. */
  tutor: TutorId
}

export const DEFAULT_SETTINGS: Settings = {
  models: {},
  apiKeys: {},
  rememberKey: true,
  lessonLanguage: 'it-IT',
  socratic: false,
  tutor: DEFAULT_TUTOR,
}

const STORAGE_KEY = 'black_board.settings.v1'

type KeyValueStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

const browserStorage = (): KeyValueStorage | null => {
  try {
    return globalThis.localStorage ?? null
  } catch {
    return null // per esempio con i cookie bloccati
  }
}

const isProvider = (v: unknown): v is ProviderId => typeof v === 'string' && v in PROVIDERS
const stringRecord = (v: unknown): Partial<Record<ProviderId, string>> => {
  if (typeof v !== 'object' || v === null) return {}
  return Object.fromEntries(Object.entries(v).filter(([k, s]) => isProvider(k) && typeof s === 'string'))
}

export function loadSettings(storage: KeyValueStorage | null = browserStorage()): Settings {
  const raw = storage?.getItem(STORAGE_KEY)
  if (!raw) return { ...DEFAULT_SETTINGS }
  try {
    const data = JSON.parse(raw) as Record<string, unknown>
    return {
      models: stringRecord(data.models),
      apiKeys: stringRecord(data.apiKeys),
      rememberKey: data.rememberKey !== false,
      lessonLanguage: typeof data.lessonLanguage === 'string' ? data.lessonLanguage : DEFAULT_SETTINGS.lessonLanguage,
      socratic: data.socratic === true,
      tutor: isTutorId(data.tutor) ? data.tutor : DEFAULT_TUTOR,
    }
  } catch {
    return { ...DEFAULT_SETTINGS }
  }
}

/** Salva le impostazioni; le chiavi solo se lo Studente vuole che vengano ricordate. */
export function saveSettings(settings: Settings, storage: KeyValueStorage | null = browserStorage()): void {
  const stored = { ...settings, apiKeys: settings.rememberKey ? settings.apiKeys : {} }
  try {
    storage?.setItem(STORAGE_KEY, JSON.stringify(stored))
  } catch {
    // spazio pieno o storage bloccato: le impostazioni restano valide per questa visita
  }
}

/** Il servizio si può usare: chiave presente e, se il servizio lo richiede, modello indicato. */
export function providerReady(settings: Settings, id: ProviderId): boolean {
  const needsModel = PROVIDERS[id].models.length === 0
  return (settings.apiKeys[id] ?? '').trim() !== '' && (!needsModel || (settings.models[id] ?? '').trim() !== '')
}

/** I servizi utilizzabili, da passare allo smistamento dei compiti. */
export function availableProviders(settings: Settings): ProviderAccess[] {
  return (Object.keys(PROVIDERS) as ProviderId[])
    .filter((id) => providerReady(settings, id))
    .map((id) => ({ provider: id, apiKey: (settings.apiKeys[id] ?? '').trim(), model: settings.models[id]?.trim() || undefined }))
}

/** Pronto per generare: almeno un servizio utilizzabile. */
export function isReady(settings: Settings): boolean {
  return availableProviders(settings).length > 0
}
