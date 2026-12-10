import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { SAMPLE_LESSON, toPlayable } from '../format/index.ts'
import type { PlayerState } from '../player/index.ts'
import { STRINGS } from '../strings.ts'
import { LessonScreen } from './LessonScreen.tsx'
import { canGoNext, captionParts, mainAction, planItemState } from './view.ts'

const state = (fields: Partial<PlayerState>): PlayerState => ({
  step: 0, status: 'speaking', charIndex: 0, word: '', mode: 'continuous', socratic: false, doneSteps: [], sync: 'boundary', ...fields,
})

describe('piano della lezione', () => {
  it('segna il passo corrente, quelli fatti e quelli da fare', () => {
    const s = state({ step: 2, doneSteps: [0, 1] })
    expect([0, 1, 2, 3].map((i) => planItemState(i, s))).toEqual(['done', 'done', 'current', 'todo'])
    const end = { ...s, status: 'finished' as const }
    expect(planItemState(2, end)).toBe('done')
  })
})

describe('parlato sotto la lavagna', () => {
  const speech = 'Il sodio entra nella cellula.'

  it('divide il parlato in già detto, parola corrente e ancora da dire', () => {
    expect(captionParts(speech, state({ charIndex: speech.indexOf('entra') }))).toEqual({
      said: 'Il sodio ',
      current: 'entra',
      rest: ' nella cellula.',
    })
  })

  it('prima di iniziare è tutto da dire, a fine passo è tutto detto', () => {
    expect(captionParts(speech, state({ status: 'ready' }))).toEqual({ said: '', current: '', rest: speech })
    expect(captionParts(speech, state({ status: 'waiting', charIndex: 3 }))).toEqual({ said: speech, current: '', rest: '' })
  })

  it("l'ultima parola non ha spazio dopo", () => {
    expect(captionParts(speech, state({ charIndex: speech.indexOf('cellula') })).current).toBe('cellula.')
  })
})

describe('comandi', () => {
  it('il comando principale segue lo stato', () => {
    expect(mainAction(state({ status: 'ready' }))).toBe('start')
    expect(mainAction(state({ status: 'speaking' }))).toBe('pause')
    expect(mainAction(state({ status: 'drawing' }))).toBe('pause')
    expect(mainAction(state({ status: 'paused' }))).toBe('resume')
    expect(mainAction(state({ status: 'finished' }))).toBe('restart')
    expect(mainAction(state({ status: 'waiting' }))).toBe('none')
  })

  it('"Avanti" si può premere solo quando il Player aspetta', () => {
    expect(canGoNext(state({ status: 'waiting' }))).toBe(true)
    expect(canGoNext(state({ status: 'question' }))).toBe(true)
    expect(canGoNext(state({ status: 'speaking' }))).toBe(false)
  })
})

describe('schermata', () => {
  it('mostra titolo, piano con i passi chiave, lavagna e invito a iniziare', () => {
    const lesson = toPlayable(SAMPLE_LESSON).lesson
    const html = renderToStaticMarkup(<LessonScreen lesson={lesson} lang="it-IT" strings={STRINGS.it} onBack={() => undefined} />)
    expect(html).toContain("Il potenziale d&#x27;azione")
    for (const s of lesson.steps) expect(html).toContain(s.title)
    expect(html.match(/class="plan-mark"[^>]*>\?</g)).toHaveLength(2)
    expect(html).toContain('viewBox="0 0 1600 900"')
    expect(html).toContain(STRINGS.it.pressStart)
    expect(html).toContain(STRINGS.it.back)
  })

  it('il pulsante "Non ho capito" compare solo se la schermata sa gestirlo', () => {
    const lesson = toPlayable(SAMPLE_LESSON).lesson
    const html = renderToStaticMarkup(<LessonScreen lesson={lesson} lang="it-IT" strings={STRINGS.it} />)
    expect(html).not.toContain(STRINGS.it.notUnderstood)
  })
})
