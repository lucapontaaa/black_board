import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { createAi } from '../ai/client.ts'
import type { FetchLike } from '../ai/types.ts'
import { SAMPLE_LESSON, toPlayable } from '../format/index.ts'
import { LessonScreen } from '../lesson-screen/LessonScreen.tsx'
import { ReviewScreen } from '../review-screen/ReviewScreen.tsx'
import { STRINGS } from '../strings.ts'
import { deckDone, flip, mark, mcScore, newDeck } from './quiz-state.ts'
import { SAMPLE_REVIEW, askedQuestions, parseNotes, parseQuiz, parseStoredReview } from './index.ts'

const t = STRINGS.it
const lesson = toPlayable(SAMPLE_LESSON).lesson
const OUTLINE = { title: 'Potenziale', steps: [{ title: 'A', speech: 'a' }, { title: 'B', speech: 'b' }, { title: 'C', speech: 'c' }] }

function fakeGemini(payload: unknown) {
  const bodies: string[] = []
  const fetch = (async (_url: unknown, init?: RequestInit) => {
    bodies.push(String(init?.body))
    const body = { status: 'completed', steps: [{ type: 'model_output', content: [{ type: 'text', text: JSON.stringify(payload) }] }] }
    return new Response(JSON.stringify(body), { status: 200 })
  }) as unknown as FetchLike
  return { fetch, bodies }
}

describe('lettura del ripasso', () => {
  it('i passi del modello partono da 1 e restano dentro la lezione', () => {
    const notes = parseNotes({ summary: 'S', sections: [{ step: 1, title: 'A', points: ['x'] }, { step: 9, title: 'Z', points: ['y'] }], terms: [] }, 3)
    expect(notes.sections.map((s) => s.step)).toEqual([0, 2])
  })

  it('scarta le domande che non si possono correggere', () => {
    const quiz = parseQuiz(
      {
        multipleChoice: [
          { step: 1, question: 'Buona?', options: ['a', 'b', 'c', 'd'], correct: 2, explanation: 'e' },
          { step: 1, question: 'Una sola opzione', options: ['a'], correct: 0, explanation: '' },
          { step: 1, question: 'Risposta fuori elenco', options: ['a', 'b'], correct: 5, explanation: '' },
        ],
        flashcards: [{ step: 2, front: 'F', back: 'B' }, { step: 2, front: '', back: 'senza fronte' }],
        open: [],
      },
      3,
    )
    expect(quiz.multipleChoice.map((q) => q.question)).toEqual(['Buona?'])
    expect(quiz.flashcards).toEqual([{ step: 1, front: 'F', back: 'B' }])
  })

  it('un quiz senza domande valide è un errore', () => {
    expect(() => parseQuiz({ multipleChoice: [], flashcards: [], open: [] }, 3)).toThrow('domande valide')
  })

  it('il ripasso salvato si rilegge identico, uno rovinato diventa null', () => {
    const steps = SAMPLE_LESSON.steps.length
    expect(parseStoredReview(JSON.parse(JSON.stringify(SAMPLE_REVIEW)), steps)).toEqual(SAMPLE_REVIEW)
    expect(parseStoredReview({ notes: {}, quiz: {} }, steps)).toBeNull()
    expect(parseStoredReview(undefined, steps)).toBeNull()
  })
})

describe('richieste al servizio IA', () => {
  it('appunti e quiz in una richiesta', async () => {
    const { fetch, bodies } = fakeGemini({
      notes: { summary: 'S', sections: [{ step: 1, title: 'A', points: ['p'] }], terms: [{ term: 'T', definition: 'D' }] },
      quiz: { multipleChoice: [], flashcards: [{ step: 3, front: 'F', back: 'B' }], open: [] },
    })
    const ai = createAi({ provider: 'gemini', apiKey: 'k' }, { transport: { fetch } })
    const { value } = await ai.review({ lesson: OUTLINE, question: 'Come funziona?', language: 'italiano' })
    expect(value.notes.sections[0]).toEqual({ step: 0, title: 'A', points: ['p'] })
    expect(value.quiz.flashcards[0].step).toBe(2)
    expect(value.progress).toEqual({ score: null, unknownCards: [] })
    expect(bodies[0]).toContain('Come funziona?')
  })

  it('"Altre domande" chiede di evitare quelle già fatte', async () => {
    const { fetch, bodies } = fakeGemini({ multipleChoice: [], flashcards: [{ step: 1, front: 'Nuova', back: 'B' }], open: [] })
    const ai = createAi({ provider: 'gemini', apiKey: 'k' }, { transport: { fetch } })
    const { value } = await ai.moreQuiz({ lesson: OUTLINE, question: 'q', language: 'it', avoid: askedQuestions(SAMPLE_REVIEW.quiz) })
    expect(value.flashcards[0].front).toBe('Nuova')
    expect(bodies[0]).toContain('ALREADY ASKED')
    expect(bodies[0]).toContain(SAMPLE_REVIEW.quiz.multipleChoice[0].question)
  })

  it('"Rispiegamelo in un altro modo" manda la lezione da non ripetere', async () => {
    const { fetch, bodies } = fakeGemini(SAMPLE_LESSON)
    const ai = createAi({ provider: 'gemini', apiKey: 'k' }, { transport: { fetch } })
    await ai.generateLesson({ question: 'q', language: 'it', differentFrom: OUTLINE })
    expect(bodies[0]).toContain('ANOTHER EXPLANATION')
    expect(bodies[0]).toContain('PREVIOUS LESSON: Potenziale')
  })
})

describe('quiz', () => {
  it('il punteggio è completo quando ogni domanda ha una risposta', () => {
    const qs = SAMPLE_REVIEW.quiz.multipleChoice
    expect(mcScore(qs, [2, null, 3, 0])).toEqual({ correct: 2, total: 4, complete: false })
    expect(mcScore(qs, [2, 1, 3, 0])).toEqual({ correct: 3, total: 4, complete: true })
  })

  it('il mazzo ricorda le carte che lo Studente non sapeva', () => {
    let deck = newDeck([0, 1, 2])
    deck = mark(flip(deck), true)
    deck = mark(flip(deck), false)
    expect(deck.flipped).toBe(false)
    deck = mark(flip(deck), false)
    expect(deckDone(deck)).toBe(true)
    expect(deck.unknown).toEqual([1, 2])
    // ripassate di nuovo, quelle sapute escono dall'elenco
    let again = { ...newDeck(deck.unknown), unknown: deck.unknown }
    again = mark(again, true)
    expect(again.unknown).toEqual([2])
  })
})

describe('schermate', () => {
  const base = {
    strings: t,
    lesson,
    loading: false,
    error: null,
    onRetry: () => undefined,
    onBack: () => undefined,
    onReviewStep: () => undefined,
    onProgress: () => undefined,
  }

  it('gli appunti mostrano i punti chiave, le lavagne e la stampa', () => {
    const html = renderToStaticMarkup(<ReviewScreen {...base} review={SAMPLE_REVIEW} />)
    expect(html).toContain('Ripasso: Il potenziale d&#x27;azione')
    expect(html).toContain(SAMPLE_REVIEW.notes.sections[1].points[0])
    expect(html.match(/class="board snapshot"/g)).toHaveLength(SAMPLE_REVIEW.notes.sections.length)
    expect(html).toContain('Stampa / Salva PDF')
    expect(html).toContain('Parole chiave')
  })

  it('mentre il tutor lo prepara si vede l’attesa, poi l’errore con Riprova', () => {
    expect(renderToStaticMarkup(<ReviewScreen {...base} review={null} loading />)).toContain(t['review.loading'])
    const html = renderToStaticMarkup(<ReviewScreen {...base} review={null} error="Servizio occupato" />)
    expect(html).toContain('Servizio occupato')
    expect(html).toContain(t['error.retry'])
  })

  it('a fine lezione compaiono Ripassa e Rispiegamelo solo se previsti', () => {
    const html = renderToStaticMarkup(<LessonScreen lesson={lesson} lang="it-IT" strings={t} onReview={() => undefined} />)
    // la lezione non è ancora finita: i pulsanti non ci sono
    expect(html).not.toContain(t['end.review'])
  })
})
