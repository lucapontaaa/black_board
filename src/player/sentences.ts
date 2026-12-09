// Divisione del parlato in frasi (un enunciato per frase: la voce resta reattiva e le ancore precise).

export interface Span {
  start: number
  end: number
}

/** Frasi del testo, con gli spazi finali inclusi, che coprono tutto il testo senza buchi. */
export function sentenceSpans(text: string): Span[] {
  const spans: Span[] = []
  const re = /[^.!?…]+(?:[.!?…]+|$)\s*/g
  for (const m of text.matchAll(re)) {
    if (m[0].length) spans.push({ start: m.index, end: m.index + m[0].length })
  }
  if (spans.length === 0) return [{ start: 0, end: text.length }]
  spans[spans.length - 1].end = text.length
  return spans
}

/** Fine della frase che contiene il carattere `index`. */
export function sentenceEnd(text: string, index: number): number {
  return sentenceSpans(text).find((s) => index >= s.start && index < s.end)?.end ?? text.length
}

/** Inizio della parola che contiene il carattere `index` (per riprendere dalla parola interrotta). */
export function wordStart(text: string, index: number): number {
  if (index <= 0) return 0
  if (index >= text.length) return text.length
  return text.lastIndexOf(' ', index - 1) + 1
}

/** La parola che inizia al carattere `index`, senza punteggiatura. */
export function wordAt(text: string, index: number): string {
  return text.slice(index).split(/[\s,.:;!?…]/)[0] ?? ''
}
