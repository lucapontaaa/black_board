// Logica del Quiz senza interfaccia: punteggio e mazzo di flashcard.
import type { MultipleChoice } from './review.ts'

/** Risposte date (indice dell'opzione, null se non ancora data). */
export function mcScore(questions: readonly MultipleChoice[], answers: readonly (number | null)[]) {
  const answered = answers.filter((a) => a !== null).length
  const correct = questions.filter((q, i) => answers[i] === q.correct).length
  return { correct, total: questions.length, complete: answered === questions.length && questions.length > 0 }
}

export interface Deck {
  /** Indici delle carte da mostrare, in ordine. */
  order: number[]
  position: number
  flipped: boolean
  unknown: number[]
}

export const newDeck = (order: number[]): Deck => ({ order, position: 0, flipped: false, unknown: [] })

export const flip = (deck: Deck): Deck => ({ ...deck, flipped: true })

/** Lo Studente dice se sapeva la carta: si passa alla successiva. */
export function mark(deck: Deck, knew: boolean): Deck {
  const card = deck.order[deck.position]
  if (card === undefined) return deck
  const unknown = knew ? deck.unknown.filter((c) => c !== card) : [...new Set([...deck.unknown, card])]
  return { ...deck, position: deck.position + 1, flipped: false, unknown }
}

export const deckDone = (deck: Deck) => deck.position >= deck.order.length
