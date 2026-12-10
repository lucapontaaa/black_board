// Schermata Lezione, "quaderno a passi": piano a sinistra, Lavagna al centro, parlato sotto.
import { useEffect, useRef, useState } from 'react'
import { BOARD_HEIGHT, BOARD_WIDTH } from '../board/index.ts'
import { FigureCredits } from '../figures-screen/FigureCredits.tsx'
import type { PlayableLesson } from '../format/index.ts'
import type { PlayerMode } from '../player/index.ts'
import type { Evaluation } from '../socratic/dialogue.ts'
import { SocraticPanel } from '../socratic/SocraticPanel.tsx'
import { NotUnderstoodPanel } from '../side-sheet/NotUnderstoodPanel.tsx'
import { SideSheetBoard } from '../side-sheet/SideSheetBoard.tsx'
import type { Strings } from '../strings.ts'
import { nextTutor, TUTORS, tutorById, type Tutor, type TutorId } from '../tutors/index.ts'
import { useLessonPlayer } from './useLessonPlayer.ts'
import { canGoNext, captionParts, mainAction, planItemState } from './view.ts'
import './LessonScreen.css'

export interface LessonScreenProps {
  lesson: PlayableLesson
  /** Codice della lingua della lezione, per esempio "it-IT". */
  lang: string
  /** Il Tutor che spiega: voce, velocità e nome. Senza, quello predefinito. */
  tutor?: Tutor
  strings: Strings
  onBack?: () => void
  /**
   * "Non ho capito questo passo": prepara un Foglio volante sul passo (con il Servizio IA).
   * Senza, il pulsante non compare.
   */
  explain?: (stepIndex: number, message: string, signal: AbortSignal) => Promise<SideSheetResult>
  /** Metodo socratico attivo all'apertura. */
  socratic?: boolean
  onSocraticChange?: (on: boolean) => void
  /** Avviso da mostrare sotto la lavagna (per esempio: lezione non salvata). */
  notice?: string
  /** Valuta una risposta socratica con il Servizio IA; senza, lo Studente si corregge da sé. */
  evaluate?: (stepIndex: number, answer: string, attempt: 1 | 2) => Promise<Evaluation>
  /** Passo (da 0) da cui partire subito, per esempio da "Rivedi il passo". */
  startAtStep?: number
  /** A fine lezione: "Ripassa". Senza, il pulsante non compare. */
  onReview?: () => void
  /** A fine lezione: "Rispiegamelo in un altro modo" con il Tutor scelto (con il Servizio IA). */
  onReexplain?: (tutor: TutorId) => void
}

export interface SideSheetResult {
  sheet: PlayableLesson
  /** Passo (da 0) da cui riprendere la lezione alla chiusura. */
  resumeFromStep: number
}

type SheetState =
  | { phase: 'asking'; step: number; loading: boolean; error: string | null }
  | { phase: 'showing'; step: number; result: SideSheetResult }

export function LessonScreen(props: LessonScreenProps) {
  const { lesson, lang, strings: t, onBack, explain, evaluate } = props
  const [sheet, setSheet] = useState<SheetState | null>(null)
  const abortRef = useRef<AbortController | null>(null)
  const svgRef = useRef<SVGSVGElement>(null)
  const [socratic, setSocratic] = useState(props.socratic ?? false)
  const tutor = props.tutor ?? tutorById(undefined)
  const [againTutor, setAgainTutor] = useState<TutorId>(() => nextTutor(tutor.id).id)
  const p = useLessonPlayer(svgRef, lesson, lang, tutor, socratic)
  const hasKeySteps = lesson.steps.some((s) => s.key)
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
  const sheetOpenRef = useRef(false)
  useEffect(() => {
    runMainRef.current = runMain
    nextRef.current = p.next
    sheetOpenRef.current = sheet !== null
  })
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      if (target && ['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON'].includes(target.tagName)) return
      if (sheetOpenRef.current) return // i comandi valgono per il Foglio volante, non per la lezione sotto
      if (e.key === ' ') {
        e.preventDefault()
        runMainRef.current()
      } else if (e.key === 'ArrowRight') nextRef.current()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const toggleSocratic = (on: boolean) => {
    setSocratic(on)
    p.setSocratic(on)
    props.onSocraticChange?.(on)
    // spento mentre il Tutor aspetta una risposta: il passo si mostra subito
    if (!on && state?.status === 'socratic') void p.revealKeyStep()
  }

  // "Rivedi il passo": la lezione si apre già su quel passo
  const startedAtRef = useRef(false)
  const hasState = state !== null
  useEffect(() => {
    if (!hasState || startedAtRef.current || props.startAtStep === undefined) return
    startedAtRef.current = true
    void p.jumpTo(props.startAtStep)
  }, [hasState, props.startAtStep, p])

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
          <span className="lesson-tutor" title={t[`tutor.${tutor.id}.desc`]}>
            {tutor.emoji} {tutor.name}
          </span>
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
          {hasKeySteps && (
            <label className="toggle" title={t['socratic.toggleHint']}>
              <input type="checkbox" checked={socratic} onChange={(e) => toggleSocratic(e.target.checked)} />
              {t['socratic.toggle']}
            </label>
          )}
          <span className="spacer" />
          {explain && step && !sheet && (
            <button
              type="button"
              onClick={() => {
                if (!state) return
                p.pause()
                setSheet({ phase: 'asking', step: state.step, loading: false, error: null })
              }}
            >
              {t.notUnderstood}
            </button>
          )}
        </div>

        <div className="board-frame">
          <svg ref={svgRef} className="board" viewBox={`0 0 ${BOARD_WIDTH} ${BOARD_HEIGHT}`} preserveAspectRatio="xMidYMid meet" />
          {!sheet && state?.status === 'socratic' && step?.key && (
            <SocraticPanel
              key={state.step}
              strings={t}
              stepIndex={state.step}
              keyInfo={step.key}
              stepTitles={lesson.steps.map((s) => s.title)}
              evaluate={evaluate && ((answer, attempt) => evaluate(state.step, answer, attempt))}
              say={p.say}
              onReveal={() => void p.revealKeyStep()}
              onResume={(i) => void p.jumpTo(i)}
            />
          )}
          {sheet?.phase === 'asking' && explain && (
            <NotUnderstoodPanel
              strings={t}
              stepTitle={lesson.steps[sheet.step]?.title ?? ''}
              loading={sheet.loading}
              error={sheet.error}
              onCancel={() => {
                abortRef.current?.abort()
                setSheet(null)
                p.resume()
              }}
              onSend={async (message) => {
                const controller = new AbortController()
                abortRef.current = controller
                const at = sheet.step
                setSheet({ phase: 'asking', step: at, loading: true, error: null })
                try {
                  const result = await explain(at, message, controller.signal)
                  if (!controller.signal.aborted) setSheet({ phase: 'showing', step: at, result })
                } catch (error) {
                  if (!controller.signal.aborted) {
                    setSheet({ phase: 'asking', step: at, loading: false, error: error instanceof Error ? error.message : String(error) })
                  }
                }
              }}
            />
          )}
          {sheet?.phase === 'showing' && (
            <SideSheetBoard
              sheet={sheet.result.sheet}
              lang={lang}
              tutor={tutor}
              strings={t}
              resumeTitle={lesson.steps[sheet.result.resumeFromStep]?.title ?? ''}
              onClose={() => {
                const resume = sheet.result.resumeFromStep
                setSheet(null)
                void p.jumpTo(resume)
              }}
            />
          )}
        </div>

        <FigureCredits strings={t} figureIds={state ? lesson.steps.slice(0, state.step + 1).flatMap((s) => s.figures) : []} />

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
          {state?.status === 'finished' && (props.onReview || props.onReexplain) && (
            <div className="lesson-end">
              <strong>{t['end.title']}</strong>
              {props.onReview && (
                <button type="button" className="primary-button" title={t['end.reviewHint']} onClick={props.onReview}>
                  {t['end.review']}
                </button>
              )}
              {props.onReexplain && (
                <span className="again">
                  <button type="button" title={t['end.againHint']} onClick={() => props.onReexplain?.(againTutor)}>
                    {t['end.again']}
                  </button>
                  <label>
                    {t['end.againWith']}{' '}
                    <select value={againTutor} onChange={(e) => setAgainTutor(e.target.value as TutorId)}>
                      {TUTORS.map((x) => (
                        <option key={x.id} value={x.id}>
                          {x.emoji} {x.name}
                        </option>
                      ))}
                    </select>
                  </label>
                </span>
              )}
            </div>
          )}
          {props.notice && <p className="premium-hint warning">{props.notice}</p>}
          {p.suggestPremium && <p className="premium-hint">{t.premiumHint}</p>}
        </div>
      </main>
    </div>
  )
}
