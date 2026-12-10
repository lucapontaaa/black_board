import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { ClassLessonsScreen } from '../screens/ClassLessonsScreen.tsx'
import { SAMPLE_LESSON } from '../format/index.ts'
import { SAMPLE_REVIEW } from '../review/index.ts'
import { STRINGS } from '../strings.ts'
import { CLASS_CATALOG, forClass, proposeUrl } from './index.ts'

const t = STRINGS.it

describe('schermate del catalogo', () => {
  it('mostra le materie con il numero di lezioni e la lezione d’esempio con il ripasso', () => {
    const html = renderToStaticMarkup(<ClassLessonsScreen strings={t} catalog={CLASS_CATALOG} onOpen={async () => undefined} onBack={() => undefined} />)
    expect(html).toContain('Neuroanatomia e scienze cognitive')
    expect(html).toContain('Elaborazione statistica dei segnali')
    expect(html).toContain('Il potenziale d&#x27;azione')
    expect(html).toContain(t['class.hasReview'])
  })

  it('il link per proporre porta alla cartella della materia su GitHub', () => {
    expect(proposeUrl('segnali', 'filtro di wiener.blackboard.json')).toBe(
      'https://github.com/lucapontaaa/black_board/new/main/lezioni/segnali?filename=filtro%20di%20wiener.blackboard.json',
    )
  })


  it('una lezione proposta alla classe non porta allegato né punteggi personali', () => {
    const record = {
      id: 'x',
      savedAt: 1,
      language: 'it-IT',
      question: 'q',
      lesson: SAMPLE_LESSON,
      provider: 'p',
      model: 'm',
      attachments: [{ mimeType: 'application/pdf', data: 'AA==' }],
      review: { ...SAMPLE_REVIEW, progress: { score: { correct: 3, total: 4, at: 5 }, unknownCards: [1] } },
    }
    const proposed = forClass(record)
    expect(proposed.attachments).toEqual([])
    expect(proposed.review?.progress).toEqual({ score: null, unknownCards: [] })
    expect(proposed.review?.quiz).toEqual(SAMPLE_REVIEW.quiz)
    expect(record.review.progress.score).not.toBeNull() // la propria copia resta com'è
  })
})
