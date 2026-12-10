// Il Player: fa parlare il Tutor e disegna sulla Lavagna in sincrono, passo dopo passo.
// Ogni disegno è ancorato a un carattere del parlato e parte quando la voce raggiunge quella parola.
import type { BoardSurface } from '../board/ops.ts'
import type { PlayableLesson } from '../format/playable.ts'
import type { Speaker, VoiceInfo } from '../voice/index.ts'
import { sentenceEnd, wordAt, wordStart } from './sentences.ts'

export type PlayerMode = 'continuous' | 'interactive'

export type PlayerStatus =
  | 'ready' // non ancora avviato
  | 'speaking' // il Tutor parla e disegna
  | 'drawing' // il parlato è finito, la Lavagna completa i disegni
  | 'paused'
  | 'waiting' // modalità interattiva: fine passo, aspetta "Avanti"
  | 'question' // il passo finisce con una domanda allo Studente
  | 'socratic' // Metodo socratico: prima di un Passo chiave, aspetta la risposta dello Studente
  | 'finished'

/** Da dove arriva la posizione nel parlato: eventi parola per parola della voce, o stima a tempo. */
export type SyncSource = 'none' | 'boundary' | 'estimate'

export interface PlayerState {
  step: number
  status: PlayerStatus
  /** Carattere del parlato raggiunto dalla voce. */
  charIndex: number
  word: string
  mode: PlayerMode
  socratic: boolean
  doneSteps: readonly number[]
  sync: SyncSource
}

export interface PlayerOptions {
  speaker: Speaker
  /** Codice lingua della voce, per esempio "it-IT". */
  lang: string
  voice?: VoiceInfo | null
  /** Velocità del parlato del Tutor (1 = normale). */
  rate?: number
  mode?: PlayerMode
  socratic?: boolean
  onState?: (state: PlayerState) => void
  now?: () => number
}

/** Ripiego senza eventi parola per parola: velocità stimata del parlato. */
export const CHARS_PER_MS = 0.014
/** Dopo quanto silenzio di eventi si passa alla stima. */
export const BOUNDARY_TIMEOUT_MS = 1500
/** Respiro tra un passo e il successivo in modalità continua (la Lavagna intanto finisce di disegnare). */
export const STEP_GAP_MS = 300

export class Player {
  private readonly board: BoardSurface
  private readonly lesson: PlayableLesson
  private readonly speaker: Speaker
  private readonly onState: (state: PlayerState) => void
  private readonly now: () => number
  private lang: string
  private voice: VoiceInfo | null
  private rate: number
  /**
   * Se la voce manda gli eventi parola per parola: con gli eventi il Tutor dice tutto il passo in un
   * solo enunciato (intonazione naturale); senza, frase per frase, così la stima si riallinea a ogni frase.
   */
  private boundaries: 'unknown' | 'yes' | 'no' = 'unknown'
  private s: PlayerState
  /** Aumenta a ogni interruzione: i callback di una generazione vecchia vengono ignorati. */
  private generation = 0
  private cancelling: Promise<void> = Promise.resolve()
  private drawn = new Set<number>()
  private revealed = new Set<number>()
  private pausedAt: number | null = null
  private fallback: ReturnType<typeof setInterval> | null = null
  private nextStepTimer: ReturnType<typeof setTimeout> | null = null

  constructor(board: BoardSurface, lesson: PlayableLesson, options: PlayerOptions) {
    this.board = board
    this.lesson = lesson
    this.speaker = options.speaker
    this.onState = options.onState ?? (() => undefined)
    this.now = options.now ?? (() => performance.now())
    this.lang = options.lang
    this.voice = options.voice ?? null
    this.rate = options.rate ?? 1
    this.s = {
      step: -1,
      status: 'ready',
      charIndex: 0,
      word: '',
      mode: options.mode ?? 'continuous',
      socratic: options.socratic ?? false,
      doneSteps: [],
      sync: 'none',
    }
  }

  get state(): PlayerState {
    return this.s
  }

  get currentStep() {
    return this.lesson.steps[this.s.step]
  }

  start(): void {
    this.jumpTo(0)
  }

  /** Salta a un passo: i precedenti compaiono subito disegnati, quello scelto riparte dall'inizio. */
  jumpTo(index: number): void {
    const i = Math.max(0, Math.min(index, this.lesson.steps.length - 1))
    this.stop()
    this.board.clear()
    for (let k = 0; k < i; k++) {
      for (const { op } of this.lesson.steps[k].ops) this.board.draw(op, { instant: true })
    }
    this.set({ doneSteps: [...Array(i).keys()] })
    void this.playStep(i)
  }

  /** Passa al passo successivo quando il Player aspetta lo Studente. */
  next(): void {
    if (this.s.status === 'waiting' || this.s.status === 'question') void this.playStep(this.s.step + 1)
  }

  pause(): void {
    if (this.s.status !== 'speaking' && this.s.status !== 'drawing') return
    this.pausedAt = this.s.status === 'speaking' ? this.s.charIndex : null
    this.stop()
    this.board.pause()
    this.set({ status: 'paused' })
  }

  /** Riprende dall'inizio della parola interrotta. */
  resume(): void {
    if (this.s.status !== 'paused') return
    const step = this.currentStep
    this.board.resume()
    const from = this.pausedAt === null ? step.speech.length : wordStart(step.speech, this.pausedAt)
    void this.speakStep(from)
  }

  /**
   * Metodo socratico: lo Studente ha risposto alla Domanda socratica (o il Tutor ha dato la soluzione),
   * quindi il Passo chiave si può mostrare.
   */
  revealKeyStep(): void {
    if (this.s.status !== 'socratic') return
    this.revealed.add(this.s.step)
    void this.speakStep(0)
  }

  setMode(mode: PlayerMode): void {
    this.set({ mode })
  }

  /** Vale dal passo successivo: un passo già in corso non viene interrotto. */
  setSocratic(socratic: boolean): void {
    this.set({ socratic })
  }

  setVoice(lang: string, voice: VoiceInfo | null): void {
    if (voice?.name !== this.voice?.name) this.boundaries = 'unknown' // un'altra voce può comportarsi diversamente
    this.lang = lang
    this.voice = voice
  }

  /** Ferma tutto (per esempio uscendo dalla lezione). */
  dispose(): void {
    this.stop()
  }

  // --- interno ---------------------------------------------------------------------

  private set(patch: Partial<PlayerState>): void {
    this.s = { ...this.s, ...patch }
    this.onState(this.s)
  }

  private stop(): void {
    this.generation++
    this.clearTimers()
    this.cancelling = this.speaker.cancel()
  }

  private clearTimers(): void {
    if (this.fallback !== null) clearInterval(this.fallback)
    if (this.nextStepTimer !== null) clearTimeout(this.nextStepTimer)
    this.fallback = null
    this.nextStepTimer = null
  }

  private async playStep(i: number): Promise<void> {
    if (i >= this.lesson.steps.length) {
      this.stop()
      this.set({ status: 'finished', word: '' })
      return
    }
    this.drawn = new Set()
    this.set({ step: i, charIndex: 0, word: '' })
    const step = this.lesson.steps[i]
    if (this.s.socratic && step.key && !this.revealed.has(i)) {
      this.stop()
      this.set({ status: 'socratic' })
      return
    }
    await this.speakStep(0)
  }

  /**
   * Parla il passo corrente dal carattere `from` in poi: tutto in un enunciato se la voce manda gli
   * eventi parola per parola, altrimenti una frase alla volta.
   */
  private async speakStep(from: number): Promise<void> {
    const g = ++this.generation
    this.clearTimers()
    await this.cancelling
    if (g !== this.generation) return

    const step = this.currentStep
    if (from >= step.speech.length) return this.finishStep(g)
    this.set({ status: 'speaking', charIndex: from, word: wordAt(step.speech, from) })
    this.reach(from)

    let lastProgress = this.now()
    let segmentStart = from
    let segmentEnd = step.speech.length
    let segmentT0 = this.now()
    let heard = false // eventi ricevuti nell'enunciato in corso

    this.fallback = setInterval(() => {
      if (g !== this.generation || this.now() - lastProgress < BOUNDARY_TIMEOUT_MS) return
      if (!heard && this.boundaries === 'unknown') this.boundaries = 'no' // dal prossimo enunciato, frase per frase
      const ci = Math.min(segmentEnd, segmentStart + Math.round((this.now() - segmentT0) * CHARS_PER_MS))
      if (ci > this.s.charIndex) this.progress(ci, 'estimate')
    }, 250)

    const speakFrom = (start: number) => {
      const end = this.boundaries === 'no' ? sentenceEnd(step.speech, start) : step.speech.length
      segmentStart = start
      segmentEnd = end
      segmentT0 = this.now()
      lastProgress = segmentT0
      heard = false
      this.speaker.speak(step.speech.slice(start, end), { lang: this.lang, voice: this.voice, rate: this.rate }, {
        onBoundary: (c) => {
          if (g !== this.generation) return
          heard = true
          this.boundaries = 'yes'
          lastProgress = this.now()
          this.progress(start + c, 'boundary')
        },
        onEnd: () => {
          if (g !== this.generation) return
          if (end < step.speech.length) speakFrom(end)
          else void this.finishStep(g)
        },
        onError: () => {
          if (g !== this.generation) return
          // senza voce la lezione continua: si disegna tutto il passo e si va avanti
          void this.finishStep(g)
        },
      })
    }
    speakFrom(from)
  }

  private progress(charIndex: number, sync: SyncSource): void {
    const speech = this.currentStep.speech
    this.set({ charIndex, word: wordAt(speech, charIndex), sync })
    this.reach(charIndex)
  }

  /** Disegna tutte le operazioni ancorate fino al carattere raggiunto. */
  private reach(charIndex: number): void {
    this.currentStep.ops.forEach(({ anchor, op }, k) => {
      if (anchor <= charIndex && !this.drawn.has(k)) {
        this.drawn.add(k)
        this.board.draw(op)
      }
    })
  }

  private async finishStep(g: number): Promise<void> {
    this.clearTimers()
    const i = this.s.step
    const step = this.currentStep
    this.reach(Number.POSITIVE_INFINITY)
    const isLast = i === this.lesson.steps.length - 1
    const next = this.lesson.steps[i + 1]
    const nextAsks = next !== undefined && this.s.socratic && next.key !== null && !this.revealed.has(i + 1)
    // il Tutor non aspetta la Lavagna: si ferma solo dove serve (fine, domande, modalità interattiva)
    const flows = this.s.mode === 'continuous' && !step.endsWithQuestion && !isLast && !nextAsks
    this.set({ status: 'drawing', charIndex: step.speech.length, word: '' })
    if (!flows) {
      await this.board.settled()
      if (g !== this.generation) return
    }
    this.set({ doneSteps: [...new Set([...this.s.doneSteps, i])] })
    if (step.endsWithQuestion) return this.set({ status: 'question' })
    if (isLast) return this.set({ status: 'finished' })
    if (this.s.mode === 'interactive') return this.set({ status: 'waiting' })
    this.nextStepTimer = setTimeout(() => {
      if (g === this.generation) void this.playStep(i + 1)
    }, STEP_GAP_MS)
  }
}
