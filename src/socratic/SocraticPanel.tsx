// Pannello della Domanda socratica, sopra la lavagna, prima di un Passo chiave.
import { useEffect, useRef, useState } from 'react'
import type { KeyStepInfo } from '../format/index.ts'
import { fill, type Strings } from '../strings.ts'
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

export interface SocraticPanelProps {
  strings: Strings
  stepIndex: number
  keyInfo: KeyStepInfo
  /** Titoli dei passi, per la Ripartenza. */
  stepTitles: readonly string[]
  /** Valuta la risposta con il Servizio IA; se manca, lo Studente si corregge da sé. */
  evaluate?: (answer: string, attempt: 1 | 2) => Promise<Evaluation>
  say: (text: string) => void
  onReveal: () => void
  onResume: (step: number) => void
}

export function SocraticPanel(props: SocraticPanelProps) {
  const { strings: t, keyInfo: key, stepIndex, evaluate } = props
  const [dialogue, setDialogue] = useState<Dialogue>(startDialogue)
  const [answer, setAnswer] = useState('')
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const sayRef = useRef(props.say)
  useEffect(() => {
    sayRef.current = props.say
  })

  // il Tutor dice la domanda, l'indizio o la soluzione quando la fase cambia
  useEffect(() => {
    const text = spokenText(dialogue, key.question)
    if (text) sayRef.current(text)
    if (dialogue.phase === 'asking') inputRef.current?.focus()
  }, [dialogue, key.question])

  const send = async (current: Dialogue) => {
    if (!evaluate || !answer.trim()) return
    const next = submitAnswer(current, answer)
    if (next.phase !== 'evaluating') return
    setDialogue(next)
    try {
      const result = await evaluate(next.answer, next.attempt)
      setDialogue((d) => evaluated(d, result, key))
      setAnswer('')
    } catch (error) {
      setDialogue((d) => evaluationFailed(d, error instanceof Error ? error.message : String(error)))
    }
  }

  const resume = resumeTarget(dialogue, stepIndex)
  const verdict = dialogue.phase === 'asking' || dialogue.phase === 'done' ? dialogue.verdict : null
  const feedback = dialogue.phase === 'asking' || dialogue.phase === 'done' ? dialogue.feedback : null
  const busy = dialogue.phase === 'evaluating'

  return (
    <section className="socratic-panel" aria-label={t['socratic.label']}>
      <p className="socratic-label">❓ {t['socratic.label']}</p>
      <p className="socratic-question">{key.question}</p>

      {feedback && (
        <p className={`socratic-feedback verdict-${verdict ?? 'none'}`}>
          {verdict && <strong>{t[`verdict.${verdict}`]} · </strong>}
          {feedback}
        </p>
      )}
      {dialogue.phase === 'done' && dialogue.solution && (
        <p className="socratic-solution">
          <strong>{t['socratic.solution']}:</strong> {dialogue.solution}
        </p>
      )}
      {dialogue.phase === 'error' && <p className="form-error">{dialogue.message}</p>}

      {dialogue.phase !== 'done' && (
        <form
          className="socratic-form"
          onSubmit={(e) => {
            e.preventDefault()
            if (evaluate) void send(dialogue)
            else setDialogue((d) => selfCheck(d, key))
          }}
        >
          {dialogue.phase === 'asking' && dialogue.attempt === 2 && <p className="field-note">{t['socratic.secondTry']}</p>}
          {!evaluate && <p className="field-note">{t['socratic.noAi']}</p>}
          <textarea
            ref={inputRef}
            rows={2}
            placeholder={t['socratic.placeholder']}
            value={answer}
            disabled={busy}
            onChange={(e) => setAnswer(e.target.value)}
            onKeyDown={(e) => {
              // Invio manda la risposta, Maiusc+Invio va a capo; la barra spaziatrice resta al testo
              e.stopPropagation()
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                e.currentTarget.form?.requestSubmit()
              }
            }}
          />
          <div className="socratic-actions">
            <button type="submit" className="primary" disabled={busy || (!!evaluate && !answer.trim())}>
              {busy ? t['socratic.evaluating'] : dialogue.phase === 'error' ? t['socratic.retry'] : evaluate ? t['socratic.answer'] : t['socratic.compare']}
            </button>
            <button type="button" disabled={busy} onClick={() => setDialogue((d) => giveUp(d, key, t['socratic.hintIntro']))}>
              {t['socratic.dontKnow']}
            </button>
            {dialogue.phase === 'error' && (
              <button type="button" onClick={props.onReveal}>
                {t['socratic.show']}
              </button>
            )}
          </div>
        </form>
      )}

      {(dialogue.phase === 'done' || resume !== null) && (
        <div className="socratic-actions">
          {resume !== null && (
            <button type="button" className={dialogue.phase === 'done' ? undefined : 'primary'} onClick={() => props.onResume(resume)}>
              ↺ {fill(t['socratic.resume'], { title: props.stepTitles[resume] ?? '' })}
            </button>
          )}
          {dialogue.phase === 'done' && (
            <button type="button" className="primary" autoFocus onClick={props.onReveal}>
              {t['socratic.show']}
            </button>
          )}
        </div>
      )}
    </section>
  )
}
