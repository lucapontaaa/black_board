// Pagina di prova della Lavagna (solo sviluppo): disegna tutte le primitive, animate.
import '@fontsource/architects-daughter'
import '@fontsource/permanent-marker'
import { Board, BOARD_HEIGHT, BOARD_WIDTH, type BoardOp } from './index.ts'

const OPS: BoardOp[] = [
  { type: 'text', id: 'title', x: 70, y: 110, text: 'LAVAGNA DI PROVA', size: 46, font: 'marker', color: 'black' },
  { type: 'box', target: 'title', color: 'red' },
  { type: 'text', id: 'key', x: 70, y: 200, text: 'CONCETTO CHIAVE', size: 32, font: 'hand', color: 'blue' },
  { type: 'underline', target: 'key', color: 'red' },
  { type: 'arrow', from: [420, 190], to: [620, 260], color: 'green' },
  { type: 'ellipse', cx: 780, cy: 300, w: 260, h: 150, fill: 'pink', color: 'black' },
  { type: 'rect', x: 1000, y: 220, w: 220, h: 140, fill: 'lightBlue', color: 'black' },
  {
    type: 'curve',
    closed: true,
    fill: 'yellow',
    color: 'black',
    points: [[220, 520], [300, 440], [420, 430], [500, 500], [480, 610], [360, 660], [250, 620]],
  },
  {
    type: 'curve',
    color: 'blue',
    points: [[620, 700], [700, 700], [740, 690], [770, 560], [800, 450], [830, 560], [870, 740], [930, 720], [1050, 700]],
  },
  { type: 'text', x: 1260, y: 520, text: 'RICEVE', size: 30, font: 'hand', color: 'green' },
  { type: 'text', x: 1260, y: 570, text: 'INTEGRA', size: 30, font: 'hand', color: 'green' },
  { type: 'text', x: 1260, y: 620, text: 'TRASMETTE', size: 30, font: 'hand', color: 'green' },
  { type: 'brace', x: 1440, y1: 490, y2: 635, color: 'green' },
  { type: 'text', x: 1485, y: 572, text: 'FUNZIONI', size: 24, font: 'hand', color: 'green' },
  { type: 'rect', x: 1000, y: 700, w: 120, h: 80, fill: 'grey', color: 'black' },
  { type: 'ellipse', cx: 1250, cy: 760, w: 110, h: 70, fill: 'orange', color: 'red' },
  { type: 'rect', x: 1340, y: 710, w: 120, h: 80, fill: 'green', color: 'orange' },
]

document.body.style.cssText = 'margin:0;background:#e9e7e1;font-family:system-ui;display:grid;gap:12px;padding:16px'
const bar = document.createElement('div')
bar.innerHTML = `<button id="play">▶ Disegna</button> <button id="pause">⏸</button> <button id="resume">⏵</button>
  <button id="instant">Tutto subito</button> <span id="status"></span>`
document.body.append(bar)

const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
svg.setAttribute('viewBox', `0 0 ${BOARD_WIDTH} ${BOARD_HEIGHT}`)
svg.style.cssText = 'width:100%;max-width:1400px;background:#fbfaf6;border-radius:10px;box-shadow:0 1px 6px #0002'
document.body.append(svg)

const board = new Board(svg)
const status = document.getElementById('status')!
const $ = (id: string) => document.getElementById(id)!

async function play(instant: boolean) {
  await document.fonts.ready
  board.clear()
  status.textContent = 'disegna…'
  for (const op of OPS) {
    board.draw(op, { instant })
    if (!instant) await board.settled()
  }
  status.textContent = 'fatto'
}

$('play').onclick = () => play(false)
$('instant').onclick = () => play(true)
$('pause').onclick = () => board.pause()
$('resume').onclick = () => board.resume()
play(false)
