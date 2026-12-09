// Schermata Lezione, "quaderno a passi": piano a sinistra, Lavagna al centro, parlato sotto.
import { useEffect, useRef } from 'react'
import { BOARD_HEIGHT, BOARD_WIDTH } from '../board/index.ts'
import type { PlayableLesson } from '../format/index.ts'
import type { PlayerMode } from '../player/index.ts'
import type { Strings } from '../strings.ts'
import { useLessonPlayer } from './useLessonPlayer.ts'
import { canGoNext, captionParts, mainAction, planItemState } from './view.ts'
import './LessonScreen.css'

export interface LessonScreenProps {
  lesson: PlayableLesson
  /** Codice della lingua della lezione, per esempio "it-IT". */
  lang: string
  strings: Strings
  onBack?: () => void
  /** "Non ho capito questo passo": il Foglio volante arriva con un ticket successivo. */
  onNotUnderstood?: (step: number) => void
}

export function LessonScreen({ lesson, lang, strings: t, onBack, onNotUnderstood }: LessonScreenProps) {
  const svgRef = useRef<SVGSVGElement>(null)
  const p = useLessonPlayer(svgRef, lesson, lang)
  const state = p.state
  const step = state && state.step >= 0 ? lesson.steps[state.step] : null
  const action = state ? mainAction(state) : 'none'

  const runMain = () => {
    if (action === 'start' || action === 'restart') void p.start()
    else if (action === 'pause') p.pause()
    else if (action === 'resume') p.resume()
  }

  // scorciatoie: spazio per pausa/riprendi, freccia a destra per avanti
  const runMainRef = useRef(runMain)
  const nextRef = useRef(p.next)
  useEffect(() => {
    runMainRef.current = runMain
    nextRef.current = p.next
  })
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      if (target && ['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON'].includes(target.tagName)) return
      if (e.key === ' ') {
        e.preventDefault()
        runMainRef.current()
      } else if (e.key === 'ArrowRight') nextRef.current()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const caption = step && state ? captionParts(step.speech, state) : null
  const mainLabel = { start: t.start, pause: t.pause, resume: t.resume, restart: t.restart, none: t.pause }[action]

  return (
    <div className="lesson-screen">
      <nav className="lesson-plan" aria-label={t.plan}>
        {onBack && (
          <button type="button" className="link-button" onClick={onBack}>
            {t.back}
          </button>
        )}
        <h1 className="lesson-title">{lesson.title}</h1>
        <ol>
          {lesson.steps.map((s, i) => {
            const itemState = state ? planItemState(i, state) : 'todo'
            return (
              <li key={i} className={`plan-item plan-${itemState}`}>
                <button type="button" onClick={() => void p.jumpTo(i)} aria-current={itemState === 'current' ? 'step' : undefined}>
                  <span className="plan-mark" aria-hidden>
                    {itemState === 'done' ? '✓' : s.key ? '?' : i + 1}
                  </span>
                  {s.title}
                </button>
              </li>
            )
          })}
        </ol>
      </nav>

      <main className="lesson-main">
        <div className="lesson-toolbar">
          <button type="button" className="primary" onClick={runMain} disabled={action === 'none'}>
            {mainLabel}
          </button>
          <button type="button" onClick={p.next} disabled={!state || !canGoNext(state)}>
            {t.next}
          </button>
          <label>
            <span className="visually-hidden">{t.mode}</span>
            <select value={state?.mode ?? 'continuous'} onChange={(e) => p.setMode(e.target.value as PlayerMode)}>
              <option value="continuous">{t.modeContinuous}</option>
              <option value="interactive">{t.modeInteractive}</option>
            </select>
          </label>
          <label>
            <span className="visually-hidden">{t.voice}</span>
            <select value={p.voiceName} onChange={(e) => p.setVoice(e.target.value)} title={t.voice} disabled={p.voices.length === 0}>
              {p.voices.length === 0 && <option value="">{t.noVoice}</option>}
              {p.voices.map((v) => (
                <option key={v.name} value={v.name}>
                  {v.name}
                </option>
              ))}
            </select>
          </label>
          <span className="spacer" />
          {onNotUnderstood && step && (
            <button type="button" onClick={() => state && onNotUnderstood(state.step)}>
              {t.notUnderstood}
            </button>
          )}
        </div>

        <div className="board-frame">
          <svg ref={svgRef} className="board" viewBox={`0 0 ${BOARD_WIDTH} ${BOARD_HEIGHT}`} preserveAspectRatio="xMidYMid meet" />
        </div>

        <div className="lesson-caption" aria-live="polite">
          {state?.status === 'socratic' && step?.key ? (
            <p className="caption-text socratic">❓ {step.key.question}</p>
          ) : caption ? (
            <p className="caption-text">
              <span className="said">{caption.said}</span>
              <mark className="now">{caption.current}</mark>
              <span className="unsaid">{caption.rest}</span>
            </p>
          ) : (
            <p className="caption-text unsaid">{t.pressStart}</p>
          )}
          <p className="caption-status">
            {state && t[`status.${state.status}`]}
            {state && state.step >= 0 && ` · ${state.step + 1}/${lesson.steps.length}`}
            <span className="shortcuts"> · {t.shortcuts}</span>
          </p>
          {p.suggestPremium && <p className="premium-hint">{t.premiumHint}</p>}
        </div>
      </main>
    </div>
  )
}
