import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { BoardOp, BoardSurface } from '../board/ops.ts'
import type { PlayableLesson } from '../format/playable.ts'
import type { SpeakHandlers, SpeakOptions, Speaker } from '../voice/index.ts'
import { Player, type PlayerOptions } from './player.ts'
import { sentenceEnd, sentenceSpans, wordAt, wordStart } from './sentences.ts'

// --- finti ---------------------------------------------------------------------------------
class FakeSpeaker implements Speaker {
  spoken: { text: string; options: SpeakOptions; handlers: SpeakHandlers }[] = []
  cancels = 0
  speak(text: string, options: SpeakOptions, handlers: SpeakHandlers) {
    this.spoken.push({ text, options, handlers })
  }
  cancel() {
    this.cancels++
    return Promise.resolve()
  }
  get last() {
    return this.spoken[this.spoken.length - 1]
  }
  /** La voce arriva alla parola che inizia con `word` nel testo dell'ultimo enunciato. */
  reach(word: string) {
    this.last.handlers.onBoundary(this.last.text.indexOf(word))
  }
  end() {
    this.last.handlers.onEnd()
  }
}

class FakeBoard implements BoardSurface {
  log: string[] = []
  draw(op: BoardOp, options: { instant?: boolean } = {}) {
    this.log.push(`${options.instant ? 'instant ' : ''}${(op as { text?: string }).text ?? op.type}`)
  }
  pause() {
    this.log.push('pause')
  }
  resume() {
    this.log.push('resume')
  }
  clear() {
    this.log.push('clear')
  }
  settled() {
    return Promise.resolve()
  }
  get drawn() {
    return this.log.filter((l) => !['pause', 'resume', 'clear'].includes(l))
  }
}

const text = (t: string): BoardOp => ({ type: 'text', x: 0, y: 0, text: t, size: 32, font: 'hand', color: 'black' })
const anchored = (speech: string, word: string, label: string) => ({ anchor: speech.indexOf(word), op: text(label) })

const S0 = 'Il sodio entra. Poi il potassio esce.'
const S1 = 'Questo è il passo chiave.'
const S2 = 'Tu cosa ne pensi?'
const LESSON: PlayableLesson = {
  title: 'Prova',
  steps: [
    { title: 'Uno', speech: S0, endsWithQuestion: false, key: null, figures: [], ops: [anchored(S0, 'Il', 'A'), anchored(S0, 'entra', 'B'), anchored(S0, 'potassio', 'C')] },
    { title: 'Due', speech: S1, endsWithQuestion: false, key: { question: 'Q?', expectedAnswer: 'R', hint: 'H' }, figures: [], ops: [anchored(S1, 'chiave', 'K')] },
    { title: 'Tre', speech: S2, endsWithQuestion: true, key: null, figures: [], ops: [anchored(S2, 'pensi', 'Q')] },
  ],
}

let speaker: FakeSpeaker
let board: FakeBoard
const flush = () => vi.advanceTimersByTimeAsync(0)

function makePlayer(options: Partial<PlayerOptions> = {}) {
  return new Player(board, LESSON, { speaker, lang: 'it-IT', now: () => Date.now(), ...options })
}

/** Porta il passo corrente alla fine, frase per frase. */
async function finishSpeech(player: Player) {
  const end = player.currentStep.speech.length
  while (player.state.status === 'speaking') {
    speaker.end()
    await flush()
    if (player.state.charIndex >= end) break
  }
}

beforeEach(() => {
  vi.useFakeTimers()
  speaker = new FakeSpeaker()
  board = new FakeBoard()
})
afterEach(() => vi.useRealTimers())

// --- test ----------------------------------------------------------------------------------
describe('frasi e parole', () => {
  it('divide il parlato in frasi che coprono tutto il testo', () => {
    expect(sentenceSpans(S0)).toEqual([{ start: 0, end: 16 }, { start: 16, end: S0.length }])
    expect(sentenceSpans('Senza punto finale')).toEqual([{ start: 0, end: 18 }])
    expect(sentenceEnd(S0, 3)).toBe(16)
  })

  it("trova l'inizio della parola e la parola", () => {
    expect(wordStart(S0, S0.indexOf('dio'))).toBe(S0.indexOf('sodio'))
    expect(wordAt(S0, S0.indexOf('entra'))).toBe('entra')
  })
})

describe('sincronia voce e disegno', () => {
  it('dice tutto il passo in un solo enunciato e disegna quando la voce arriva alla parola', async () => {
    const player = makePlayer({ rate: 1.03 })
    player.start()
    await flush()
    expect(speaker.last.text).toBe(S0)
    expect(speaker.last.options).toMatchObject({ lang: 'it-IT', rate: 1.03 })
    expect(board.drawn).toEqual(['A'])

    speaker.reach('entra')
    expect(board.drawn).toEqual(['A', 'B'])
    expect(player.state).toMatchObject({ status: 'speaking', word: 'entra', sync: 'boundary' })

    speaker.reach('potassio')
    expect(board.drawn).toEqual(['A', 'B', 'C'])
    expect(player.state.charIndex).toBe(S0.indexOf('potassio'))
    expect(speaker.spoken).toHaveLength(1)
  })

  it('senza eventi parola per parola stima la posizione dal tempo e poi passa a una frase alla volta', async () => {
    const player = makePlayer()
    player.start()
    await flush()
    await vi.advanceTimersByTimeAsync(2000)
    expect(player.state.sync).toBe('estimate')
    expect(board.drawn).toContain('B')
    expect(player.state.charIndex).toBeLessThanOrEqual(S0.length)

    // la voce non manda eventi: da ora una frase alla volta, così la stima si riallinea a ogni frase
    player.jumpTo(0)
    await flush()
    expect(speaker.last.text).toBe('Il sodio entra. ')
    await vi.advanceTimersByTimeAsync(3000)
    expect(player.state.charIndex).toBeLessThanOrEqual(16)
    speaker.end()
    await flush()
    expect(speaker.last.text).toBe('Poi il potassio esce.')
  })

  it('una voce nuova si riprova in un enunciato solo', async () => {
    const player = makePlayer()
    player.start()
    await flush()
    await vi.advanceTimersByTimeAsync(2000)
    player.setVoice('it-IT', { name: 'Alice', lang: 'it-IT', localService: true })
    player.jumpTo(0)
    await flush()
    expect(speaker.last.text).toBe(S0)
  })

  it('a fine parlato completa i disegni rimasti', async () => {
    const player = makePlayer({ mode: 'interactive' })
    player.start()
    await flush()
    await finishSpeech(player)
    expect(board.drawn).toEqual(['A', 'B', 'C'])
    expect(player.state.doneSteps).toEqual([0])
  })
})

describe('modalità', () => {
  it('continua: passa da sola al passo successivo dopo una breve pausa', async () => {
    const player = makePlayer()
    player.start()
    await flush()
    await finishSpeech(player)
    expect(player.state.step).toBe(0)
    await vi.advanceTimersByTimeAsync(500)
    expect(player.state).toMatchObject({ step: 1, status: 'speaking' })
    expect(speaker.last.text).toBe(S1)
  })

  it('continua: non aspetta che la Lavagna finisca di disegnare', async () => {
    board.settled = () => new Promise<void>(() => undefined) // un disegno lungo che non finisce mai
    const player = makePlayer()
    player.start()
    await flush()
    await finishSpeech(player)
    await vi.advanceTimersByTimeAsync(300)
    expect(player.state).toMatchObject({ step: 1, status: 'speaking' })
  })

  it('continua: prima di una Domanda socratica aspetta la Lavagna', async () => {
    let done = () => undefined as void
    board.settled = () => new Promise<void>((resolve) => (done = resolve))
    const player = makePlayer({ socratic: true })
    player.start()
    await flush()
    await finishSpeech(player)
    await vi.advanceTimersByTimeAsync(1000)
    expect(player.state).toMatchObject({ step: 0, status: 'drawing' })
    done()
    await vi.advanceTimersByTimeAsync(300)
    expect(player.state).toMatchObject({ step: 1, status: 'socratic' })
  })

  it('interattiva: si ferma a fine passo e riparte con Avanti', async () => {
    const player = makePlayer({ mode: 'interactive' })
    player.start()
    await flush()
    await finishSpeech(player)
    expect(player.state.status).toBe('waiting')
    await vi.advanceTimersByTimeAsync(5000)
    expect(player.state.step).toBe(0)
    player.next()
    await flush()
    expect(player.state).toMatchObject({ step: 1, status: 'speaking' })
  })

  it("un passo che finisce con una domanda aspetta lo Studente; dopo l'ultimo la lezione è finita", async () => {
    const player = makePlayer()
    player.jumpTo(2)
    await flush()
    await finishSpeech(player)
    expect(player.state.status).toBe('question')
    player.next()
    await flush()
    expect(player.state.status).toBe('finished')
  })
})

describe('Metodo socratico', () => {
  it('prima di un Passo chiave si ferma senza parlare, poi lo mostra dopo la risposta', async () => {
    const player = makePlayer({ mode: 'interactive' })
    player.start()
    await flush()
    player.setSocratic(true)
    await finishSpeech(player)
    const before = speaker.spoken.length
    player.next()
    await flush()
    expect(player.state).toMatchObject({ step: 1, status: 'socratic' })
    expect(speaker.spoken.length).toBe(before)
    expect(board.drawn).not.toContain('K')

    player.revealKeyStep()
    await flush()
    expect(player.state.status).toBe('speaking')
    expect(speaker.last.text).toBe(S1)
  })

  it('un Passo chiave già mostrato non viene richiesto di nuovo', async () => {
    const player = makePlayer({ socratic: true })
    player.jumpTo(1)
    await flush()
    player.revealKeyStep()
    await flush()
    player.jumpTo(1)
    await flush()
    expect(player.state.status).toBe('speaking')
  })

  it('senza Metodo socratico i Passi chiave si spiegano normalmente', async () => {
    const player = makePlayer()
    player.jumpTo(1)
    await flush()
    expect(player.state.status).toBe('speaking')
  })
})

describe('pausa, ripresa e salti', () => {
  it("in pausa ferma voce e lavagna; riprende dall'inizio della parola interrotta", async () => {
    const player = makePlayer()
    player.start()
    await flush()
    speaker.last.handlers.onBoundary(S0.indexOf('dio')) // a metà di "sodio"
    const cancels = speaker.cancels
    player.pause()
    expect(player.state.status).toBe('paused')
    expect(speaker.cancels).toBe(cancels + 1)
    expect(board.log).toContain('pause')

    player.resume()
    await flush()
    expect(board.log).toContain('resume')
    expect(speaker.last.text).toBe('sodio entra. Poi il potassio esce.')
    speaker.reach('entra')
    expect(player.state.charIndex).toBe(S0.indexOf('entra'))
  })

  it('ignora gli eventi della voce interrotta', async () => {
    const player = makePlayer()
    player.start()
    await flush()
    const old = speaker.last.handlers
    player.pause()
    old.onBoundary(10)
    old.onEnd()
    await flush()
    expect(player.state.status).toBe('paused')
    expect(board.drawn).toEqual(['A'])
  })

  it('un salto disegna subito i passi precedenti e riparte dal passo scelto', async () => {
    const player = makePlayer()
    player.start()
    await flush()
    player.jumpTo(2)
    await flush()
    const afterClear = board.log.slice(board.log.lastIndexOf('clear') + 1)
    expect(afterClear).toEqual(['instant A', 'instant B', 'instant C', 'instant K'])
    expect(player.state).toMatchObject({ step: 2, status: 'speaking', doneSteps: [0, 1] })
    expect(speaker.last.text).toBe(S2)
  })

  it('se la voce dà errore la lezione prosegue comunque', async () => {
    const player = makePlayer({ mode: 'interactive' })
    player.start()
    await flush()
    speaker.last.handlers.onError?.('synthesis-failed')
    await flush()
    expect(board.drawn).toEqual(['A', 'B', 'C'])
    expect(player.state.status).toBe('waiting')
  })
})
