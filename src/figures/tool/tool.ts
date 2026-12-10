// Strumento per preparare le Figure (solo sviluppo: /black_board/figure-tool.html).
// Per ogni Figura: scarica fonte e licenza da Commons, estrae i contorni, mostra l'anteprima
// con le Parti e salva il file nella Libreria (src/figures/library/<id>.json).
import '@fontsource/architects-daughter'
import { Board, BOARD_HEIGHT, BOARD_WIDTH, type Point } from '../../board/index.ts'
import { checkFigure, isAllowedLicense, type Figure, type FigureSource, type FigureStroke } from '../figure.ts'
import { FRAME_WIDTH, regionFor, sampleShapes, toStrokes, type ExtractOptions } from './extract.ts'
import { SPECS, type FigureSpec } from './specs.ts'

const DEFAULTS: ExtractOptions = { tolerance: 1.6, minLength: 14, ignore: [] }
const API = 'https://commons.wikimedia.org/w/api.php'

const stripHtml = (html: string) => {
  const div = document.createElement('div')
  div.innerHTML = html
  return (div.textContent ?? '').replace(/\s+/g, ' ').trim()
}

/** Fonte e indirizzo del file, letti dall'API di Commons (extmetadata). */
async function fetchSource(file: string): Promise<{ svgUrl: string; source: FigureSource }> {
  const url = `${API}?action=query&format=json&origin=*&prop=imageinfo&iiprop=url|extmetadata&titles=${encodeURIComponent(file)}`
  const data = await (await fetch(url)).json()
  const page = Object.values(data.query.pages)[0] as { imageinfo: { url: string; descriptionurl: string; extmetadata: Record<string, { value: string }> }[] }
  const info = page.imageinfo[0]
  const meta = info.extmetadata
  const license = stripHtml(meta.LicenseShortName?.value ?? '')
  return {
    svgUrl: info.url,
    source: {
      url: info.descriptionurl,
      author: stripHtml(meta.Artist?.value ?? '').replace(/^Derivative work.*?:\s*/i, ''),
      license,
      licenseUrl: meta.LicenseUrl?.value ?? '',
      modified: 'contorni estratti e semplificati, senza testo né colori',
    },
  }
}

export async function build(spec: FigureSpec): Promise<{ figure: Figure; problems: string[] }> {
  const options = { ...DEFAULTS, ...spec.options }
  const { svgUrl, source } = await fetchSource(spec.file)
  const svgText = await (await fetch(svgUrl)).text()
  const holder = document.createElement('div')
  holder.style.cssText = 'position:absolute;left:-20000px;top:0;width:1200px'
  holder.innerHTML = svgText.replace(/<script[\s\S]*?<\/script>/gi, '')
  document.body.appendChild(holder)
  const root = holder.querySelector('svg')!
  root.setAttribute('width', '1200')
  root.removeAttribute('height')
  const shapes = sampleShapes(root, options.ignore)
  holder.remove()
  const extracted = toStrokes(shapes, options)
  const kept = extracted.strokes.filter((_, i) => !spec.drop?.includes(i))
  // con `refit` la cornice si stringe sui contorni rimasti; le ancore restano scritte nella cornice d'origine
  const fit = spec.refit ? refit(kept) : { strokes: kept, width: extracted.width, height: extracted.height, map: (p: [number, number]) => p }
  const strokes = fit.strokes
  const parts = spec.parts.map((p) => ({
    id: p.id,
    name: p.name,
    anchor: fit.map(p.anchor),
    region: p.region === null ? null : p.region !== undefined ? (strokes[p.region]?.points ?? null) : regionFor(strokes, p.anchor),
  }))
  const figure: Figure = {
    id: spec.id,
    title: spec.title,
    aliases: spec.aliases,
    width: fit.width,
    height: fit.height,
    strokes,
    parts,
    source,
  }
  const problems = checkFigure(figure)
  if (!isAllowedLicense(source.license)) problems.push(`licenza ${source.license}: non usarla`)
  return { figure, problems }
}

/** Riporta i contorni a larghezza FRAME_WIDTH partendo da 0,0. */
function refit(strokes: FigureStroke[]) {
  const xs = strokes.flatMap((s) => s.points.filter((_, i) => i % 2 === 0))
  const ys = strokes.flatMap((s) => s.points.filter((_, i) => i % 2 === 1))
  const [x0, y0] = [Math.min(...xs), Math.min(...ys)]
  const k = FRAME_WIDTH / (Math.max(...xs) - x0)
  const round = (v: number) => Math.round(v * 10) / 10
  return {
    strokes: strokes.map((s) => ({ ...s, points: s.points.map((v, i) => round((v - (i % 2 === 0 ? x0 : y0)) * k)) })),
    width: FRAME_WIDTH,
    height: Math.round((Math.max(...ys) - y0) * k),
    map: ([x, y]: [number, number]): [number, number] => [Math.round((x - x0) * k), Math.round((y - y0) * k)],
  }
}

/** JSON leggibile nelle diff: un contorno per riga. */
export function serialize(f: Figure): string {
  const line = (v: unknown) => JSON.stringify(v)
  return `{
  "id": ${line(f.id)},
  "title": ${line(f.title)},
  "aliases": ${line(f.aliases)},
  "width": ${f.width},
  "height": ${f.height},
  "source": ${JSON.stringify(f.source, null, 4).replace(/\n/g, '\n  ')},
  "parts": [
${f.parts.map((p) => `    ${line(p)}`).join(',\n')}
  ],
  "strokes": [
${f.strokes.map((s) => `    ${line(s)}`).join(',\n')}
  ]
}
`
}

async function save(f: Figure): Promise<string> {
  const res = await fetch('/__figures/save', { method: 'POST', body: JSON.stringify({ id: f.id, content: serialize(f) }) })
  return res.ok ? `salvata: src/figures/library/${f.id}.json` : `errore ${res.status}: ${await res.text()}`
}

/** Anteprima: la Figura sulla lavagna, con contorni numerati (facoltativi) e ancore delle Parti. */
function preview(svg: SVGSVGElement, f: Figure, numbers: boolean, grid = false) {
  const board = new Board(svg)
  board.clear()
  svg.querySelectorAll('.overlay').forEach((n) => n.remove())
  const scale = Math.min((BOARD_WIDTH - 80) / f.width, (BOARD_HEIGHT - 80) / f.height)
  const tx = (x: number) => 40 + x * scale
  const ty = (y: number) => 40 + y * scale
  const pts = (flat: number[]) => {
    const out: Point[] = []
    for (let i = 0; i < flat.length; i += 2) out.push([tx(flat[i]), ty(flat[i + 1])])
    return out
  }
  board.draw({ type: 'sketch', color: 'black', width: 2.4, durationMs: 0, strokes: f.strokes.map((s) => ({ points: pts(s.points), closed: s.closed })) }, { instant: true })
  for (const p of f.parts) {
    if (p.region) board.draw({ type: 'sketch', color: 'blue', fill: 'yellow', width: 2, durationMs: 0, strokes: [{ points: pts(p.region), closed: true }] }, { instant: true })
  }
  const overlay = (tag: string, attrs: Record<string, string | number>, text?: string) => {
    const el = document.createElementNS('http://www.w3.org/2000/svg', tag)
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v))
    el.classList.add('overlay')
    if (text) el.textContent = text
    svg.appendChild(el)
  }
  if (grid) {
    for (let x = 0; x <= f.width; x += 50) {
      overlay('line', { x1: tx(x), y1: ty(0), x2: tx(x), y2: ty(f.height), stroke: x % 100 ? '#eee' : '#bbb' })
      if (x % 100 === 0) overlay('text', { x: tx(x) + 2, y: ty(0) - 4, 'font-size': 13, fill: '#888' }, String(x))
    }
    for (let y = 0; y <= f.height; y += 50) {
      overlay('line', { x1: tx(0), y1: ty(y), x2: tx(f.width), y2: ty(y), stroke: y % 100 ? '#eee' : '#bbb' })
      if (y % 100 === 0) overlay('text', { x: tx(0) - 34, y: ty(y) + 4, 'font-size': 13, fill: '#888' }, String(y))
    }
  }
  if (numbers) {
    f.strokes.forEach((s, i) => overlay('text', { x: tx(s.points[0]), y: ty(s.points[1]), 'font-size': 14, fill: '#a0a' }, String(i)))
  }
  for (const p of f.parts) {
    overlay('circle', { cx: tx(p.anchor[0]), cy: ty(p.anchor[1]), r: 6, fill: '#d6302b' })
    overlay('text', { x: tx(p.anchor[0]) + 9, y: ty(p.anchor[1]) - 6, 'font-size': 18, fill: '#d6302b' }, p.id)
  }
  // cliccando si leggono le coordinate nel riquadro della Figura, per scrivere le ancore
  svg.onclick = (e) => {
    const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM()!.inverse())
    status(`punto: [${Math.round((pt.x - 40) / scale)}, ${Math.round((pt.y - 40) / scale)}]`)
  }
}

const status = (text: string) => {
  document.querySelector('#status')!.textContent = text
}

function page() {
  document.body.innerHTML = `
    <style>body{font-family:system-ui;margin:16px} svg{width:100%;max-width:1200px;border:1px solid #ccc;background:#fff;cursor:crosshair} pre{white-space:pre-wrap}</style>
    <h1>Strumento delle figure</h1>
    <p><select id="spec">${SPECS.map((s) => `<option>${s.id}</option>`).join('')}</select>
    <button id="build">Estrai</button> <label><input type="checkbox" id="numbers"> numeri dei contorni</label> <label><input type="checkbox" id="grid"> griglia</label>
    <button id="save" disabled>Salva nella Libreria</button></p>
    <p id="status"></p><pre id="info"></pre>
    <svg id="board" viewBox="0 0 ${BOARD_WIDTH} ${BOARD_HEIGHT}"></svg>`
  const svg = document.querySelector<SVGSVGElement>('#board')!
  let current: Figure | null = null
  document.querySelector('#build')!.addEventListener('click', async () => {
    const spec = SPECS.find((s) => s.id === document.querySelector<HTMLSelectElement>('#spec')!.value)!
    status('scarico ed estraggo…')
    const { figure, problems } = await build(spec)
    current = figure
    preview(svg, figure, document.querySelector<HTMLInputElement>('#numbers')!.checked, document.querySelector<HTMLInputElement>('#grid')!.checked)
    const points = figure.strokes.reduce((n, s) => n + s.points.length / 2, 0)
    document.querySelector('#info')!.textContent =
      `${figure.strokes.length} contorni, ${points} punti, ${figure.width}×${figure.height}\n` +
      `fonte: ${figure.source.author} · ${figure.source.license} · ${figure.source.url}\n` +
      (problems.length ? `PROBLEMI: ${problems.join('; ')}` : 'nessun problema')
    document.querySelector<HTMLButtonElement>('#save')!.disabled = false
    status('')
  })
  document.querySelector('#save')!.addEventListener('click', async () => current && status(await save(current)))
}

/** Estrae e mostra una Figura; con `andSave` la salva anche nella Libreria. */
async function show(id: string, options: { numbers?: boolean; grid?: boolean; andSave?: boolean } = {}) {
  const spec = SPECS.find((s) => s.id === id)
  if (!spec) throw new Error(`figura "${id}" non trovata`)
  const { figure, problems } = await build(spec)
  const svg = document.querySelector<SVGSVGElement>('#board')!
  preview(svg, figure, options.numbers ?? false, options.grid ?? true)
  svg.scrollIntoView()
  const points = figure.strokes.reduce((n, s) => n + s.points.length / 2, 0)
  const saved = options.andSave && problems.length === 0 ? await save(figure) : null
  return { strokes: figure.strokes.length, points, size: [figure.width, figure.height], source: figure.source, problems, saved }
}

page()
// per l'uso da script (anche da un agente): await window.figureTool.show('neuron', { andSave: true })
Object.assign(window, { figureTool: { SPECS, build, serialize, save, preview, show } })
