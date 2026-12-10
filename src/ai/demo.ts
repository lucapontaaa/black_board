// Pagina di prova dei Servizi IA (solo sviluppo): genera una lezione vera con la chiave dello Studente
// e la riproduce con voce e lavagna. La chiave resta solo in memoria in questa pagina.
import '@fontsource/architects-daughter'
import '@fontsource/permanent-marker'
import { Board, BOARD_HEIGHT, BOARD_WIDTH } from '../board/index.ts'
import { toPlayable } from '../format/index.ts'
import { Player } from '../player/index.ts'
import { WebSpeaker, rankVoices } from '../voice/index.ts'
import { AiError, PROVIDERS, createAi, fileToAttachment, type ProviderId } from './index.ts'

document.body.style.cssText = 'margin:0;padding:16px;background:#e9e7e1;font-family:system-ui;display:grid;gap:10px;max-width:1400px'
document.body.insertAdjacentHTML(
  'beforeend',
  `<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
    <select id="provider">${Object.values(PROVIDERS).map((p) => `<option value="${p.id}">${p.name}</option>`).join('')}</select>
    <input id="key" type="password" placeholder="chiave" autocomplete="off" style="width:220px">
    <input id="model" placeholder="modello (facoltativo)" style="width:180px">
    <select id="lang"><option value="it-IT|italiano">italiano</option><option value="en-US|English">English</option></select>
    <input id="file" type="file" accept="application/pdf,image/*">
  </div>
  <textarea id="question" rows="2">Come funziona il potenziale d'azione di un neurone?</textarea>
  <div><button id="go">Genera lezione</button> <button id="play" disabled>▶ Riproduci</button> <button id="pause">⏸</button> <button id="resume">⏵</button></div>
  <pre id="status" style="white-space:pre-wrap;margin:0"></pre>`,
)
const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
svg.setAttribute('viewBox', `0 0 ${BOARD_WIDTH} ${BOARD_HEIGHT}`)
svg.style.cssText = 'width:100%;background:#fbfaf6;border-radius:10px'
document.body.append(svg)
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const status = $('status')
const board = new Board(svg)
const speaker = new WebSpeaker()
let player: Player | null = null

$('go').onclick = async () => {
  const [langCode, language] = $<HTMLSelectElement>('lang').value.split('|')
  const ai = createAi({
    provider: $<HTMLSelectElement>('provider').value as ProviderId,
    apiKey: $<HTMLInputElement>('key').value,
    model: $<HTMLInputElement>('model').value,
  })
  status.textContent = 'Preparo la lezione…'
  try {
    const file = $<HTMLInputElement>('file').files?.[0]
    const question = $<HTMLTextAreaElement>('question').value
    const material = file
      ? (await ai.readMaterial({ question, language, attachments: [await fileToAttachment(file)] })).value
      : undefined
    const result = await ai.generateLesson(
      { question, language, material },
      {
        onProgress: (p) => {
          status.textContent =
            p.kind === 'trying' ? `Il tutor prepara la lezione con ${p.model}…`
            : p.kind === 'waiting' ? `${p.model} occupato, riprovo tra ${p.seconds} s…`
            : `${p.from} non disponibile, passo a ${p.to}…`
        },
      },
    )
    const { lesson, warnings } = toPlayable(result.value)
    const u = result.usage
    status.textContent =
      `Generata con ${result.model} in ${result.seconds} s` +
      (u ? ` · token ${u.input} in / ${u.output} out${u.thinking ? ` / ${u.thinking} ragionamento` : ''}` : '') +
      ` · ${lesson.steps.length} passi, ${lesson.steps.filter((s) => s.key).length} chiave` +
      (warnings.length ? `\nAvvisi:\n- ${warnings.map((w) => `${w.step === null ? '' : `passo ${w.step + 1}: `}${w.message}`).join('\n- ')}` : '')
    player?.dispose()
    player = new Player(board, lesson, { speaker, lang: langCode, voice: rankVoices(speaker.voices(), langCode)[0] ?? null })
    board.clear()
    $<HTMLButtonElement>('play').disabled = false
  } catch (error) {
    status.textContent = error instanceof AiError ? `${error.message}\n\n${error.detail ?? ''}` : String(error)
  }
}
$('play').onclick = async () => {
  await document.fonts.ready
  player?.start()
}
$('pause').onclick = () => player?.pause()
$('resume').onclick = () => player?.resume()
