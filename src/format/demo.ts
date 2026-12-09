// Pagina di prova del Formato (solo sviluppo): la lezione d'esempio disegnata per intero, con gli avvisi.
import '@fontsource/architects-daughter'
import '@fontsource/permanent-marker'
import { Board, BOARD_HEIGHT, BOARD_WIDTH } from '../board/index.ts'
import { SAMPLE_LESSON, toPlayable } from './index.ts'

const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
svg.setAttribute('viewBox', `0 0 ${BOARD_WIDTH} ${BOARD_HEIGHT}`)
svg.style.cssText = 'width:100%;max-width:1400px;background:#fbfaf6;border-radius:10px'
const info = document.createElement('pre')
document.body.style.cssText = 'margin:0;padding:16px;background:#e9e7e1'
document.body.append(svg, info)

const { lesson, warnings } = toPlayable(SAMPLE_LESSON)
await document.fonts.ready
const board = new Board(svg)
for (const step of lesson.steps) for (const { op } of step.ops) board.draw(op, { instant: true })
info.textContent = warnings.length ? warnings.map((w) => `passo ${w.step ?? '-'}: ${w.message}`).join('\n') : 'Nessun avviso.'
