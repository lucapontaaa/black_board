// Errori dei Servizi IA, già tradotti in casi che il sito sa gestire e spiegare.

export type AiErrorKind =
  | 'auth' // chiave mancante, sbagliata o senza permessi: inutile riprovare
  | 'busy' // modello sovraccarico o quota/frequenza superata: si riprova, poi si cambia modello
  | 'bad-request' // il servizio rifiuta la richiesta (modello inesistente, schema, ecc.): si cambia modello
  | 'unsupported' // il servizio non può farlo (per esempio PDF): inutile riprovare
  | 'network' // nessuna risposta: si riprova
  | 'invalid-response' // risposta vuota, troncata o non conforme: si cambia modello
  | 'aborted' // annullata dallo Studente

export class AiError extends Error {
  override name = 'AiError'
  readonly kind: AiErrorKind
  readonly status?: number
  /** Dettagli tecnici (inizio del corpo della risposta), per la sezione "dettagli". */
  readonly detail?: string

  constructor(kind: AiErrorKind, message: string, options: { status?: number; detail?: string } = {}) {
    super(message)
    this.kind = kind
    this.status = options.status
    this.detail = options.detail
  }

  /** Vale la pena riprovare lo stesso modello dopo una pausa. */
  get retryable(): boolean {
    return this.kind === 'busy' || this.kind === 'network'
  }

  /** Inutile provare altri modelli: il problema non dipende dal modello. */
  get fatal(): boolean {
    return this.kind === 'auth' || this.kind === 'unsupported' || this.kind === 'aborted'
  }
}

/** Errore HTTP di un servizio → AiError con un messaggio comprensibile. */
export function errorFromHttp(status: number, body: string, provider: string): AiError {
  const detail = body.slice(0, 600)
  // Gemini segnala la chiave sbagliata con 400 invece di 401
  const badKey = status === 400 && /API[_ ]KEY[_ ]INVALID|API key not valid|invalid api key/i.test(body)
  if (status === 401 || status === 403 || badKey) {
    return new AiError('auth', `${provider} non accetta la chiave: controlla di averla copiata per intero.`, { status, detail })
  }
  if (status === 429) {
    return new AiError('busy', `${provider}: hai superato la quota gratuita o troppe richieste di fila.`, { status, detail })
  }
  if (status >= 500) {
    return new AiError('busy', `${provider} è sovraccarico in questo momento.`, { status, detail })
  }
  return new AiError('bad-request', `${provider} ha rifiutato la richiesta (HTTP ${status}).`, { status, detail })
}

export function errorFromThrown(error: unknown, provider: string): AiError {
  if (error instanceof AiError) return error
  if (error instanceof DOMException && error.name === 'AbortError') return new AiError('aborted', 'Richiesta annullata.')
  const message = error instanceof Error ? error.message : String(error)
  return new AiError('network', `Nessuna risposta da ${provider}: controlla la connessione.`, { detail: message })
}
