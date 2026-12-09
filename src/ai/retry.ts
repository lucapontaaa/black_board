// Nuovi tentativi e modelli di riserva.
// Modello occupato (503/429) o rete assente: si riprova dopo 3 e 8 s, poi si passa al modello successivo.
// Altri errori del modello: subito il successivo. Chiave sbagliata o richiesta impossibile: ci si ferma.
import { AiError, errorFromThrown } from './errors.ts'

export const RETRY_WAITS_MS = [0, 3000, 8000] as const

export type Progress =
  | { kind: 'trying'; model: string }
  | { kind: 'waiting'; model: string; seconds: number; reason: string }
  | { kind: 'switching'; from: string; to: string; reason: string }

export interface FallbackOptions {
  sleep?: (ms: number) => Promise<void>
  onProgress?: (progress: Progress) => void
  signal?: AbortSignal
}

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

export async function withFallback<T>(
  models: readonly string[],
  attempt: (model: string) => Promise<T>,
  options: FallbackOptions = {},
): Promise<{ value: T; model: string }> {
  const sleep = options.sleep ?? defaultSleep
  const report = options.onProgress ?? (() => undefined)
  if (models.length === 0) throw new AiError('bad-request', 'Indica nelle impostazioni quale modello usare con questo servizio.')

  const failures: string[] = []
  let lastError: AiError | null = null
  for (const [index, model] of models.entries()) {
    for (const wait of RETRY_WAITS_MS) {
      if (options.signal?.aborted) throw new AiError('aborted', 'Richiesta annullata.')
      if (wait) {
        report({ kind: 'waiting', model, seconds: wait / 1000, reason: lastError?.message ?? '' })
        await sleep(wait)
      } else report({ kind: 'trying', model })
      try {
        return { value: await attempt(model), model }
      } catch (thrown) {
        const error = thrown instanceof AiError ? thrown : errorFromThrown(thrown, model)
        lastError = error
        failures.push(`${model}: ${error.message}`)
        if (error.fatal) throw error
        if (!error.retryable) break
      }
    }
    const next = models[index + 1]
    if (next && lastError) report({ kind: 'switching', from: model, to: next, reason: lastError.message })
  }
  const final = lastError as AiError
  throw new AiError(final.kind, `Nessun modello disponibile. ${final.message}`, {
    status: final.status,
    detail: failures.join('\n'),
  })
}
