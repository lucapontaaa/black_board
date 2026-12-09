import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { STRINGS } from '../strings.ts'
import {
  evaluated,
  evaluationFailed,
  giveUp,
  resumeTarget,
  selfCheck,
  spokenText,
  startDialogue,
  submitAnswer,
  type Dialogue,
  type Evaluation,
} from './dialogue.ts'
import { SocraticPanel } from './SocraticPanel.tsx'

const key = { question: 'Cosa succede ai canali del sodio?', expectedAnswer: 'Si aprono e il sodio entra.', hint: 'Pensa alla soglia.' }
const wrong: Evaluation = { verdict: 'wrong', feedback: 'Non proprio: pensa alla soglia.', resumeFromStep: null }
const answer = (d: Dialogue, text: string, e: Evaluation) => evaluated(submitAnswer(d, text), e, key)

describe('dialogo socratico', () => {
  it('risposta giusta al primo tentativo: il passo si mostra', () => {
    const d = answer(startDialogue(), 'si aprono', { verdict: 'correct', feedback: 'Esatto!', resumeFromStep: null })
    expect(d).toMatchObject({ phase: 'done', verdict: 'correct', feedback: 'Esatto!', solution: null })
  })

  it('primo errore: indizio e un secondo tentativo', () => {
    const d = answer(startDialogue(), 'si chiudono', wrong)
    expect(d).toMatchObject({ phase: 'asking', attempt: 2, feedback: wrong.feedback, verdict: 'wrong' })
  })

  it('risposta parziale: si riconosce la parte giusta e si riprova', () => {
    const d = answer(startDialogue(), 'cambia qualcosa', { verdict: 'partial', feedback: 'Bene la soglia, ma…', resumeFromStep: null })
    expect(d).toMatchObject({ phase: 'asking', attempt: 2, verdict: 'partial' })
  })

  it('secondo errore: la soluzione', () => {
    const d = answer(answer(startDialogue(), 'boh', wrong), 'ancora no', { ...wrong, feedback: 'Si aprono: il sodio entra.' })
    expect(d).toMatchObject({ phase: 'done', verdict: 'wrong', solution: key.expectedAnswer })
    expect(spokenText(d, key.question)).toBe('Si aprono: il sodio entra.')
  })

  it('giusta al secondo tentativo', () => {
    const d = answer(answer(startDialogue(), 'boh', wrong), 'si aprono', { verdict: 'correct', feedback: 'Sì!', resumeFromStep: null })
    expect(d).toMatchObject({ phase: 'done', verdict: 'correct', solution: null })
  })

  it('"Non lo so": prima l’indizio, poi la soluzione, senza IA', () => {
    const first = giveUp(startDialogue(), key, 'Un indizio:')
    expect(first).toMatchObject({ phase: 'asking', attempt: 2, feedback: 'Un indizio: Pensa alla soglia.' })
    expect(giveUp(first, key, 'Un indizio:')).toMatchObject({ phase: 'done', solution: key.expectedAnswer })
  })

  it('senza indizio "Non lo so" dà subito la soluzione', () => {
    expect(giveUp(startDialogue(), { ...key, hint: '' }, 'x')).toMatchObject({ phase: 'done', solution: key.expectedAnswer })
  })

  it('senza Servizio IA lo Studente confronta con la risposta attesa', () => {
    expect(selfCheck(startDialogue(), key)).toMatchObject({ phase: 'done', verdict: null, solution: key.expectedAnswer })
  })

  it('valutazione fallita: si può riprovare con la stessa risposta', () => {
    const failed = evaluationFailed(submitAnswer(startDialogue(), ' si aprono '), 'rete assente')
    expect(failed).toEqual({ phase: 'error', attempt: 1, answer: 'si aprono', message: 'rete assente' })
    expect(submitAnswer(failed, 'si aprono')).toMatchObject({ phase: 'evaluating', attempt: 1 })
  })

  it('il Tutor dice la domanda, poi l’indizio, e tace mentre valuta', () => {
    expect(spokenText(startDialogue(), key.question)).toBe(key.question)
    expect(spokenText(submitAnswer(startDialogue(), 'x'), key.question)).toBe('')
  })

  it('la Ripartenza vale solo per un passo precedente', () => {
    const d = answer(startDialogue(), 'boh', { ...wrong, resumeFromStep: 1 })
    expect(resumeTarget(d, 2)).toBe(1)
    expect(resumeTarget(d, 1)).toBeNull()
    expect(resumeTarget(startDialogue(), 2)).toBeNull()
  })

  it('ignora azioni fuori fase', () => {
    const done = selfCheck(startDialogue(), key)
    expect(submitAnswer(done, 'x')).toBe(done)
    expect(evaluated(startDialogue(), wrong, key)).toEqual(startDialogue())
  })
})

describe('pannello socratico', () => {
  const render = (withAi: boolean) =>
    renderToStaticMarkup(
      <SocraticPanel
        strings={STRINGS.it}
        stepIndex={2}
        keyInfo={key}
        stepTitles={['a', 'b', 'c']}
        evaluate={withAi ? async () => wrong : undefined}
        say={() => undefined}
        onReveal={() => undefined}
        onResume={() => undefined}
      />,
    )

  it('mostra la domanda e i comandi per rispondere', () => {
    const html = render(true)
    expect(html).toContain(key.question)
    expect(html).toContain(STRINGS.it['socratic.answer'])
    expect(html).toContain(STRINGS.it['socratic.dontKnow'])
    expect(html).not.toContain(key.expectedAnswer)
  })

  it('senza IA propone di confrontare con la risposta', () => {
    const html = render(false)
    expect(html).toContain(STRINGS.it['socratic.compare'])
    expect(html).toContain(STRINGS.it['socratic.noAi'])
  })
})
