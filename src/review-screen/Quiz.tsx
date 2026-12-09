// Quiz del Ripasso: scelta multipla (corretta dal sito), flashcard, risposte aperte (corrette dall'IA).
import { useState } from 'react'
import type { PlayableLesson } from '../format/index.ts'
import { deckDone, flip, mark, mcScore, newDeck, type Deck } from '../review/quiz-state.ts'
import type { OpenQuestion, Review, ReviewProgress } from '../review/index.ts'
import type { Evaluation } from '../socratic/dialogue.ts'
import { fill, type Strings } from '../strings.ts'

export interface QuizProps {
  strings: Strings
  lesson: PlayableLesson
  review: Review
  onReviewStep: (step: number) => void
  onProgress: (progress: ReviewProgress) => void
  onMoreQuiz?: () => Promise<void>
  evaluateOpen?: (step: number, question: string, expectedAnswer: string, answer: string) => Promise<Evaluation>
}

export function Quiz(props: QuizProps) {
  const { strings: t, lesson, review } = props
  const { quiz, progress } = review
  const [answers, setAnswers] = useState<(number | null)[]>(() => quiz.multipleChoice.map(() => null))
  const [deck, setDeck] = useState<Deck>(() => newDeck(quiz.flashcards.map((_, i) => i)))
  const [showOpen, setShowOpen] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const [moreError, setMoreError] = useState<string | null>(null)
  const score = mcScore(quiz.multipleChoice, answers)
  const stepTitle = (step: number) => lesson.steps[step]?.title ?? ''

  const answer = (i: number, option: number) => {
    if (answers[i] !== null) return
    const next = answers.map((a, j) => (j === i ? option : a))
    setAnswers(next)
    const s = mcScore(quiz.multipleChoice, next)
    if (s.complete) props.onProgress({ ...progress, score: { correct: s.correct, total: s.total, at: Date.now() } })
  }

  const markCard = (knew: boolean) => {
    const next = mark(deck, knew)
    setDeck(next)
    if (deckDone(next)) props.onProgress({ ...progress, unknownCards: next.unknown })
  }

  const card = quiz.flashcards[deck.order[deck.position]]

  return (
    <div className="quiz">
      {progress.score && (
        <p className="field-note">
          {fill(t['review.lastScore'], { correct: progress.score.correct, total: progress.score.total, when: new Date(progress.score.at).toLocaleDateString() })}
        </p>
      )}

      {quiz.multipleChoice.length > 0 && (
        <section>
          <h2>
            {t['review.mc']}
            {score.complete && <span className="score"> · {fill(t['review.score'], { correct: score.correct, total: score.total })}</span>}
          </h2>
          <ol className="mc-list">
            {quiz.multipleChoice.map((q, i) => {
              const given = answers[i]
              const right = given === q.correct
              return (
                <li key={i} className="mc">
                  <p className="mc-question">{q.question}</p>
                  <div className="mc-options">
                    {q.options.map((option, o) => (
                      <button
                        key={o}
                        type="button"
                        disabled={given !== null}
                        className={given === null ? '' : o === q.correct ? 'right' : o === given ? 'wrong' : ''}
                        onClick={() => answer(i, o)}
                      >
                        {option}
                      </button>
                    ))}
                  </div>
                  {given !== null && (
                    <p className={right ? 'mc-feedback right' : 'mc-feedback wrong'}>
                      <strong>{right ? t['verdict.correct'] : t['verdict.wrong']}</strong> · {q.explanation}
                      {!right && (
                        <>
                          {' '}
                          <button type="button" className="link-button inline" onClick={() => props.onReviewStep(q.step)}>
                            {fill(t['review.reviewStep'], { title: stepTitle(q.step) })}
                          </button>
                        </>
                      )}
                    </p>
                  )}
                </li>
              )
            })}
          </ol>
        </section>
      )}

      {quiz.flashcards.length > 0 && (
        <section>
          <h2>{t['review.flashcards']}</h2>
          {card && !deckDone(deck) ? (
            <div className="flashcard-area">
              <p className="field-note">{fill(t['review.cardOf'], { n: deck.position + 1, total: deck.order.length })}</p>
              <button type="button" className={deck.flipped ? 'flashcard flipped' : 'flashcard'} onClick={() => setDeck(flip(deck))} disabled={deck.flipped}>
                <span className="flashcard-front">{card.front}</span>
                {deck.flipped && <span className="flashcard-back">{card.back}</span>}
              </button>
              {deck.flipped ? (
                <div className="button-row">
                  <button type="button" onClick={() => markCard(true)}>
                    {t['review.knew']}
                  </button>
                  <button type="button" onClick={() => markCard(false)}>
                    {t['review.didntKnow']}
                  </button>
                </div>
              ) : (
                <button type="button" onClick={() => setDeck(flip(deck))}>
                  {t['review.flip']}
                </button>
              )}
            </div>
          ) : (
            <div className="flashcard-area">
              <p>{fill(t['review.cardsDone'], { unknown: deck.unknown.length })}</p>
              <div className="button-row">
                {deck.unknown.length > 0 && (
                  <button type="button" className="primary-button" onClick={() => setDeck(newDeck(deck.unknown))}>
                    {t['review.cardsAgain']}
                  </button>
                )}
                <button type="button" onClick={() => setDeck(newDeck(quiz.flashcards.map((_, i) => i)))}>
                  {t['review.cardsRestart']}
                </button>
              </div>
            </div>
          )}
        </section>
      )}

      {quiz.open.length > 0 && (
        <section>
          <h2>{t['review.open']}</h2>
          {!props.evaluateOpen ? (
            <p className="field-note">{t['review.openNoAi']}</p>
          ) : showOpen ? (
            quiz.open.map((q, i) => (
              <OpenAnswer key={`${i}-${q.question}`} strings={t} question={q} stepTitle={stepTitle(q.step)} evaluate={props.evaluateOpen!} onReviewStep={props.onReviewStep} />
            ))
          ) : (
            <label className="checkbox">
              <input type="checkbox" checked={false} onChange={() => setShowOpen(true)} />
              {t['review.openToggle']}
            </label>
          )}
        </section>
      )}

      {props.onMoreQuiz && (
        <section className="quiz-more">
          {moreError && <p className="form-error">{moreError}</p>}
          <button
            type="button"
            className="primary-button"
            disabled={loadingMore}
            onClick={async () => {
              setLoadingMore(true)
              setMoreError(null)
              try {
                await props.onMoreQuiz!()
              } catch (error) {
                setMoreError(error instanceof Error ? error.message : String(error))
              } finally {
                setLoadingMore(false)
              }
            }}
          >
            {loadingMore ? t['review.moreLoading'] : t['review.more']}
          </button>
        </section>
      )}
    </div>
  )
}

function OpenAnswer(props: {
  strings: Strings
  question: OpenQuestion
  stepTitle: string
  evaluate: NonNullable<QuizProps['evaluateOpen']>
  onReviewStep: (step: number) => void
}) {
  const { strings: t, question: q } = props
  const [answer, setAnswer] = useState('')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<Evaluation | null>(null)
  const [error, setError] = useState<string | null>(null)

  return (
    <div className="open-question">
      <p className="mc-question">{q.question}</p>
      <textarea rows={3} value={answer} disabled={busy || result !== null} onChange={(e) => setAnswer(e.target.value)} placeholder={t['socratic.placeholder']} />
      {!result && (
        <button
          type="button"
          disabled={busy || !answer.trim()}
          onClick={async () => {
            setBusy(true)
            setError(null)
            try {
              setResult(await props.evaluate(q.step, q.question, q.expectedAnswer, answer))
            } catch (e) {
              setError(e instanceof Error ? e.message : String(e))
            } finally {
              setBusy(false)
            }
          }}
        >
          {busy ? t['socratic.evaluating'] : t['review.check']}
        </button>
      )}
      {error && <p className="form-error">{error}</p>}
      {result && (
        <div className={`socratic-feedback verdict-${result.verdict}`}>
          <p>
            <strong>{t[`verdict.${result.verdict}`]}</strong> · {result.feedback}
          </p>
          {result.verdict !== 'correct' && (
            <p>
              <strong>{t['review.expected']}:</strong> {q.expectedAnswer}{' '}
              <button type="button" className="link-button inline" onClick={() => props.onReviewStep(q.step)}>
                {fill(t['review.reviewStep'], { title: props.stepTitle })}
              </button>
            </p>
          )}
        </div>
      )}
    </div>
  )
}
