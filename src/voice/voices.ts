// Scelta delle voci di sistema per una lingua: funzioni pure, testabili senza browser.

/** Ciò che serve sapere di una voce (SpeechSynthesisVoice lo soddisfa). */
export interface VoiceInfo {
  name: string
  lang: string
  localService: boolean
}

/** Voci buffe o vecchie di macOS, inadatte a spiegare. */
const NOVELTY =
  /^(Albert|Bad News|Bahh|Bells|Boing|Bubbles|Cellos|Good News|Jester|Organ|Superstar|Trinoids|Whisper|Wobble|Zarvox|Junior|Kathy|Ralph|Fred|Grandma|Grandpa|Rocko)\b/
/** Voci "serie" di buona qualità, usate quando non ci sono voci Premium/Enhanced. */
const GOOD = /^(Samantha|Daniel|Karen|Moira|Tessa|Ava|Zoe|Evan|Nathan|Serena|Alice|Federica|Luca|Paola|Emma|Silvia)\b/
/** Voci scaricabili di alta qualità (Impostazioni di Sistema → Accessibilità → Contenuti letti). */
const PREMIUM = /\((Premium|Enhanced|Avanzata|Migliorata|Ottimizzata)\)/i

/** Codice lingua normalizzato: "it_IT" → "it-IT". */
const normalizeLang = (lang: string) => lang.replace('_', '-')

export function isPremium(voice: VoiceInfo): boolean {
  return PREMIUM.test(voice.name)
}

/**
 * Voci locali adatte alla lingua (per esempio "it-IT"), dalla migliore: prima le Premium/Enhanced,
 * poi le voci serie, poi le altre; a parità, prima quelle della variante esatta (en-US prima di en-GB).
 */
export function rankVoices<T extends VoiceInfo>(voices: readonly T[], lang: string): T[] {
  const wanted = normalizeLang(lang)
  const base = wanted.slice(0, 2).toLowerCase()
  const score = (v: T) =>
    (isPremium(v) ? 0 : GOOD.test(v.name) ? 1 : 2) + (normalizeLang(v.lang) === wanted ? 0 : 0.5)
  return voices
    .filter((v) => v.localService && v.lang.toLowerCase().startsWith(base) && !NOVELTY.test(v.name))
    .map((v, i) => ({ v, i, s: score(v) }))
    .sort((a, b) => a.s - b.s || a.i - b.i)
    .map(({ v }) => v)
}

/** Vero se per la lingua non c'è nessuna voce Premium: il sito può suggerire di scaricarne una. */
export function shouldSuggestPremium(voices: readonly VoiceInfo[], lang: string): boolean {
  return !rankVoices(voices, lang).some(isPremium)
}
