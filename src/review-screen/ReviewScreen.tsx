// Ripasso: Appunti (con la lavagna finale di ogni passo, stampabili) e Quiz.
import { useState } from 'react'
import type { PlayableLesson } from '../format/index.ts'
import type { Evaluation } from '../socratic/dialogue.ts'
import { askedQuestions, type Review, type ReviewProgress } from '../review/index.ts'
import { fill, type Strings } from '../strings.ts'
import { FigureCredits } from '../figures-screen/FigureCredits.tsx'
import { BoardSnapshot } from './BoardSnapshot.tsx'
import { Quiz } from './Quiz.tsx'
import './ReviewScreen.css'

export interface ReviewScreenProps {
  strings: Strings
  lesson: PlayableLesson
  /** null mentre il Tutor lo prepara. */
  review: Review | null
  loading: boolean
  error: string | null
  onRetry: () => void
  onBack: () => void
  /** Apre la Lezione su un passo ("Rivedi il passo"). */
  onReviewStep: (step: number) => void
  onProgress: (progress: ReviewProgress) => void
  /** "Altre domande"; assente senza Servizio IA. */
  onMoreQuiz?: () => Promise<void>
  /** Correzione delle risposte aperte; assente senza Servizio IA. */
  evaluateOpen?: (step: number, question: string, expectedAnswer: string, answer: string) => Promise<Evaluation>
}

export function ReviewScreen(props: ReviewScreenProps) {
  const { strings: t, lesson, review } = props
  const [tab, setTab] = useState<'notes' | 'quiz'>('notes')

  return (
    <main className="page review-page">
      <p className="review-nav no-print">
        <button type="button" className="link-button" onClick={props.onBack}>
          {t['review.backToLesson']}
        </button>
      </p>
      <h1 className="page-title">
        {t['review.title']}: {lesson.title}
      </h1>

      {!review && (
        <div className="review-loading">
          {props.loading && (
            <p aria-busy="true" className="generating-status">
              {t['review.loading']}
            </p>
          )}
          {props.error && (
            <>
              <p className="form-error">{props.error}</p>
              <button type="button" className="primary-button" onClick={props.onRetry}>
                {t['error.retry']}
              </button>
            </>
          )}
        </div>
      )}

      {review && (
        <>
          <div className="tabs no-print" role="tablist">
            {(['notes', 'quiz'] as const).map((id) => (
              <button key={id} type="button" role="tab" aria-selected={tab === id} className={tab === id ? 'tab active' : 'tab'} onClick={() => setTab(id)}>
                {t[`review.${id}`]}
              </button>
            ))}
            <span className="spacer" />
            {tab === 'notes' && (
              <button type="button" onClick={() => window.print()}>
                {t['review.print']}
              </button>
            )}
          </div>

          {tab === 'notes' ? (
            <article className="notes">
              {review.notes.summary && <p className="notes-summary">{review.notes.summary}</p>}
              {review.notes.sections.map((section, i) => (
                <section key={i} className="notes-section">
                  <div className="notes-text">
                    <h2>
                      {section.step + 1}. {section.title}
                    </h2>
                    <ul>
                      {section.points.map((point, j) => (
                        <li key={j}>{point}</li>
                      ))}
                    </ul>
                    <button type="button" className="link-button inline no-print" onClick={() => props.onReviewStep(section.step)}>
                      {fill(t['review.reviewStep'], { title: lesson.steps[section.step]?.title ?? section.title })}
                    </button>
                  </div>
                  <BoardSnapshot lesson={lesson} step={section.step} label={section.title} />
                </section>
              ))}
              {review.notes.terms.length > 0 && (
                <section className="notes-terms">
                  <h2>{t['review.terms']}</h2>
                  <dl>
                    {review.notes.terms.map((term, i) => (
                      <div key={i}>
                        <dt>{term.term}</dt>
                        <dd>{term.definition}</dd>
                      </div>
                    ))}
                  </dl>
                </section>
              )}
              <FigureCredits strings={t} figureIds={lesson.steps.flatMap((s) => s.figures)} />
            </article>
          ) : (
            <Quiz
              key={askedQuestions(review.quiz).join('|')}
              strings={t}
              lesson={lesson}
              review={review}
              onReviewStep={props.onReviewStep}
              onProgress={props.onProgress}
              onMoreQuiz={props.onMoreQuiz}
              evaluateOpen={props.evaluateOpen}
            />
          )}
        </>
      )}
    </main>
  )
}
