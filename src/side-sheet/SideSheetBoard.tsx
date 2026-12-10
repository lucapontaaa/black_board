// Foglio volante: una lavagnetta sopra la Lavagna, con la sua mini-lezione di 1–3 passi.
import { useEffect, useRef } from 'react'
import { BOARD_HEIGHT, BOARD_WIDTH } from '../board/index.ts'
import type { PlayableLesson } from '../format/index.ts'
import { useLessonPlayer } from '../lesson-screen/useLessonPlayer.ts'
import { captionParts, mainAction } from '../lesson-screen/view.ts'
import { fill, type Strings } from '../strings.ts'
import { tutorById, type Tutor } from '../tutors/index.ts'

export interface SideSheetBoardProps {
  sheet: PlayableLesson
  lang: string
  /** Il Tutor della lezione: il Foglio volante parla con la sua voce. */
  tutor?: Tutor
  strings: Strings
  /** Titolo del passo da cui ripartirà la lezione. */
  resumeTitle: string
  onClose: () => void
}

export function SideSheetBoard({ sheet, lang, tutor, strings: t, resumeTitle, onClose }: SideSheetBoardProps) {
  const svgRef = useRef<SVGSVGElement>(null)
  const p = useLessonPlayer(svgRef, sheet, lang, tutor ?? tutorById(undefined))
  const state = p.state
  const step = state && state.step >= 0 ? sheet.steps[state.step] : null
  const action = state ? mainAction(state) : 'none'

  // parte da solo appena aperto
  const startRef = useRef(p.start)
  useEffect(() => {
    startRef.current = p.start
  })
  const started = state !== null
  useEffect(() => {
    if (started) void startRef.current()
  }, [started])

  const caption = step && state ? captionParts(step.speech, state) : null
  const run = () => {
    if (action === 'pause') p.pause()
    else if (action === 'resume') p.resume()
    else if (action === 'restart' || action === 'start') void p.start()
  }

  return (
    <section className="side-sheet" aria-label={t['sheet.title']}>
      <header className="side-sheet-head">
        <span className="side-sheet-label">📄 {t['sheet.title']}</span>
        <strong>{sheet.title}</strong>
        <span className="spacer" />
        {action !== 'none' && (
          <button type="button" onClick={run}>
            {{ start: t.start, pause: t.pause, resume: t.resume, restart: t.restart }[action]}
          </button>
        )}
        {state && (state.status === 'waiting' || state.status === 'question') && (
          <button type="button" onClick={p.next}>
            {t.next}
          </button>
        )}
        <button type="button" className="primary" onClick={onClose}>
          {t['sheet.close']}
        </button>
      </header>
      <svg ref={svgRef} className="side-sheet-board" viewBox={`0 0 ${BOARD_WIDTH} ${BOARD_HEIGHT}`} preserveAspectRatio="xMidYMid meet" />
      <p className="side-sheet-caption">
        {caption ? (
          <>
            <span className="said">{caption.said}</span>
            <mark className="now">{caption.current}</mark>
            <span className="unsaid">{caption.rest}</span>
          </>
        ) : null}
      </p>
      <p className="field-note">
        {state && state.step >= 0 && `${state.step + 1}/${sheet.steps.length} · `}
        {fill(t['sheet.resumeAt'], { title: resumeTitle })}
      </p>
    </section>
  )
}
