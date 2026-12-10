// Collega Lavagna, Voce e Player al ciclo di vita di React.
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { Board } from '../board/index.ts'
import type { PlayableLesson } from '../format/index.ts'
import { Player, type PlayerMode, type PlayerState } from '../player/index.ts'
import { voicesForTutor, type Tutor } from '../tutors/index.ts'
import { WebSpeaker, rankVoices, shouldSuggestPremium } from '../voice/index.ts'

export interface LessonPlayer {
  state: PlayerState | null
  voices: SpeechSynthesisVoice[]
  voiceName: string
  suggestPremium: boolean
  start(): Promise<void>
  pause(): void
  resume(): void
  next(): void
  jumpTo(step: number): Promise<void>
  setMode(mode: PlayerMode): void
  setVoice(name: string): void
  setSocratic(on: boolean): void
  /** Mostra il Passo chiave dopo la Domanda socratica (zittisce prima il Tutor). */
  revealKeyStep(): Promise<void>
  /** Il Tutor dice una frase fuori dal parlato del passo (domanda, indizio, commento). */
  say(text: string): void
}

/** @param lang codice della lingua della lezione, per esempio "it-IT" */
export function useLessonPlayer(
  svgRef: RefObject<SVGSVGElement | null>,
  lesson: PlayableLesson,
  lang: string,
  tutor: Tutor,
  socratic = false,
): LessonPlayer {
  const speaker = useMemo(() => new WebSpeaker(), [])
  const playerRef = useRef<Player | null>(null)
  const [state, setState] = useState<PlayerState | null>(null)
  const voicesFor = useCallback(() => voicesForTutor(tutor, rankVoices(speaker.voices(), lang), lang), [tutor, speaker, lang])
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>(voicesFor)
  const [voiceName, setVoiceName] = useState(() => voices[0]?.name ?? '')

  // le voci di sistema arrivano in ritardo in alcuni browser
  useEffect(() => {
    const refresh = () => {
      const ranked = voicesFor()
      setVoices(ranked)
      setVoiceName((current) => (ranked.some((v) => v.name === current) ? current : (ranked[0]?.name ?? '')))
    }
    refresh()
    return speaker.onVoicesChanged(refresh)
  }, [speaker, voicesFor])

  const selectedVoice = voices.find((v) => v.name === voiceName) ?? null
  const voiceRef = useRef(selectedVoice)
  const socraticRef = useRef(socratic)
  useEffect(() => {
    voiceRef.current = selectedVoice
    socraticRef.current = socratic
  })

  useEffect(() => {
    const svg = svgRef.current
    if (!svg) return
    const board = new Board(svg)
    const player = new Player(board, lesson, {
      speaker,
      lang,
      voice: voiceRef.current,
      rate: tutor.rate,
      socratic: socraticRef.current,
      onState: setState,
    })
    playerRef.current = player
    setState(player.state)
    return () => {
      player.dispose()
      board.clear()
      playerRef.current = null
    }
  }, [svgRef, lesson, lang, speaker, tutor.rate])

  useEffect(() => {
    playerRef.current?.setVoice(lang, selectedVoice)
  }, [lang, selectedVoice])

  // le scritte vanno misurate con i font giusti (riquadri e sottolineature)
  const fontsReady = useCallback(() => document.fonts?.ready.then(() => undefined) ?? Promise.resolve(), [])

  return {
    state,
    voices,
    voiceName,
    suggestPremium: shouldSuggestPremium(speaker.voices(), lang),
    start: async () => {
      await fontsReady()
      playerRef.current?.start()
    },
    pause: () => playerRef.current?.pause(),
    resume: () => playerRef.current?.resume(),
    next: () => playerRef.current?.next(),
    jumpTo: async (step) => {
      await fontsReady()
      playerRef.current?.jumpTo(step)
    },
    setMode: (mode) => playerRef.current?.setMode(mode),
    setVoice: setVoiceName,
    setSocratic: (on) => playerRef.current?.setSocratic(on),
    revealKeyStep: async () => {
      await speaker.cancel()
      await fontsReady()
      playerRef.current?.revealKeyStep()
    },
    say: (text) => {
      void speaker.cancel().then(() =>
        speaker.speak(text, { lang, voice: voiceRef.current, rate: tutor.rate }, { onBoundary: () => undefined, onEnd: () => undefined }),
      )
    },
  }
}
