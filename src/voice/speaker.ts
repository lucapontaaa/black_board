// La voce del Tutor: un'interfaccia astratta (sostituibile con una finta nei test)
// e l'implementazione con la Web Speech API del browser.
import type { VoiceInfo } from './voices.ts'

export interface SpeakOptions {
  /** Codice lingua, per esempio "it-IT". */
  lang: string
  voice: VoiceInfo | null
  rate?: number
}

export interface SpeakHandlers {
  /** Il Tutor sta per dire la parola che inizia a questo carattere del testo passato a `speak`. */
  onBoundary(charIndex: number): void
  onEnd(): void
  onError?(error: string): void
}

export interface Speaker {
  /** Pronuncia un testo; gli eventi arrivano agli handler finché non si chiama `cancel`. */
  speak(text: string, options: SpeakOptions, handlers: SpeakHandlers): void
  /** Interrompe la voce; si risolve quando si può parlare di nuovo. */
  cancel(): Promise<void>
}

/** Safari ignora un nuovo enunciato pronunciato subito dopo `cancel()`: serve una breve attesa. */
const SAFARI_CANCEL_DELAY_MS = 100

export class WebSpeaker implements Speaker {
  /** Assente nei browser senza sintesi vocale: la lezione prosegue senza voce. */
  private readonly synth: SpeechSynthesis | undefined
  private current: SpeechSynthesisUtterance | null = null

  constructor(synth: SpeechSynthesis | undefined = globalThis.speechSynthesis) {
    this.synth = synth
  }

  get available(): boolean {
    return this.synth !== undefined
  }

  /** Voci di sistema; su alcuni browser arrivano in ritardo, vedi `onVoicesChanged`. */
  voices(): SpeechSynthesisVoice[] {
    return this.synth?.getVoices() ?? []
  }

  onVoicesChanged(listener: () => void): () => void {
    this.synth?.addEventListener('voiceschanged', listener)
    return () => this.synth?.removeEventListener('voiceschanged', listener)
  }

  speak(text: string, options: SpeakOptions, handlers: SpeakHandlers): void {
    if (!this.synth) {
      queueMicrotask(() => handlers.onError?.('unsupported'))
      return
    }
    const u = new SpeechSynthesisUtterance(text)
    u.lang = options.lang
    u.rate = options.rate ?? 1
    const voice = options.voice && this.voices().find((v) => v.name === options.voice?.name)
    if (voice) u.voice = voice
    const live = () => this.current === u
    u.addEventListener('boundary', (e) => {
      if (live() && e.name !== 'sentence') handlers.onBoundary(e.charIndex)
    })
    u.addEventListener('end', () => {
      if (!live()) return
      this.current = null
      handlers.onEnd()
    })
    u.addEventListener('error', (e) => {
      if (!live() || e.error === 'interrupted' || e.error === 'canceled') return
      this.current = null
      handlers.onError?.(e.error)
    })
    this.current = u
    this.synth.speak(u)
  }

  cancel(): Promise<void> {
    this.current = null
    if (!this.synth) return Promise.resolve()
    this.synth.cancel()
    return new Promise((resolve) => setTimeout(resolve, SAFARI_CANCEL_DELAY_MS))
  }
}
