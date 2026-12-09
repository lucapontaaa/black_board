// Pagina di prova del Player (solo sviluppo): la lezione d'esempio con voce vera e lavagna.
import '@fontsource/architects-daughter'
import '@fontsource/permanent-marker'
import { Board, BOARD_HEIGHT, BOARD_WIDTH } from '../board/index.ts'
import { SAMPLE_LESSON, toPlayable } from '../format/index.ts'
import { WebSpeaker, rankVoices } from '../voice/index.ts'
import { Player, type PlayerMode } from './index.ts'

document.body.style.cssText = 'margin:0;padding:16px;background:#e9e7e1;font-family:system-ui;display:grid;gap:10px'
const bar = document.createElement('div')
bar.innerHTML = `<button id="start">▶ Inizia</button> <button id="pause">⏸</button> <button id="resume">⏵</button>
  <button id="next">Avanti →</button> <button id="reveal">Mostra passo chiave</button>
  <select id="mode"><option value="continuous">Continua</option><option value="interactive">Interattiva</option></select>
  <label><input type="checkbox" id="socratic"> Metodo socratico</label> <select id="voice"></select>`
const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
svg.setAttribute('viewBox', `0 0 ${BOARD_WIDTH} ${BOARD_HEIGHT}`)
svg.style.cssText = 'width:100%;max-width:1400px;background:#fbfaf6;border-radius:10px'
const caption = document.createElement('div')
caption.style.cssText = 'font-size:20px;max-width:1400px'
const state = document.createElement('code')
document.body.append(bar, svg, caption, state)
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T

const lesson = toPlayable(SAMPLE_LESSON).lesson
const speaker = new WebSpeaker()
const player = new Player(new Board(svg), lesson, {
  speaker,
  lang: 'it-IT',
  onState: (s) => {
    const step = lesson.steps[s.step]
    if (step) {
      const said = step.speech.slice(0, s.charIndex)
      caption.innerHTML = `<b>${said}</b>${step.speech.slice(s.charIndex)}`
      if (s.status === 'socratic') caption.textContent = `❓ ${step.key?.question}`
    }
    state.textContent = `passo ${s.step + 1}/${lesson.steps.length} · ${s.status} · parola: ${s.word || '—'} · sync: ${s.sync}`
  },
})
;(window as unknown as { player: Player }).player = player

function fillVoices() {
  const voices = rankVoices(speaker.voices(), 'it-IT')
  $<HTMLSelectElement>('voice').innerHTML = voices.map((v) => `<option>${v.name}</option>`).join('')
  player.setVoice('it-IT', voices[0] ?? null)
}
speaker.onVoicesChanged(fillVoices)
fillVoices()

$('start').onclick = async () => {
  await document.fonts.ready
  player.start()
}
$('pause').onclick = () => player.pause()
$('resume').onclick = () => player.resume()
$('next').onclick = () => player.next()
$('reveal').onclick = () => player.revealKeyStep()
$<HTMLSelectElement>('mode').onchange = (e) => player.setMode((e.target as HTMLSelectElement).value as PlayerMode)
$<HTMLInputElement>('socratic').onchange = (e) => player.setSocratic((e.target as HTMLInputElement).checked)
$<HTMLSelectElement>('voice').onchange = (e) =>
  player.setVoice('it-IT', rankVoices(speaker.voices(), 'it-IT').find((v) => v.name === (e.target as HTMLSelectElement).value) ?? null)
