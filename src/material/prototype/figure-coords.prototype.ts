// PROTOTIPO usa e getta per "Prova: coordinate delle figure del materiale" (#52).
// Domanda: i punti delle parti sulle figure del materiale sono abbastanza giusti?
// Secondo tentativo, dopo il 22% del primo (il modello metteva il punto sulla scritta):
// 1. sulla pagina intera Gemini trova solo le figure (riquadro, didascalia, senso nel testo);
// 2. ogni figura si ritaglia e si ingrandisce, e Gemini trova le parti sul ritaglio, con le regole
//    delle legende (zona dello stesso colore della scritta, linee guida, frecce);
// 3. il sito aggancia il punto alla zona del colore della scritta, guardando i pixel (punto blu).
// Lo Studente segna giusto o sbagliato sia il punto di Gemini (rosso) sia quello agganciato (blu).
import { geminiComplete } from '../../ai/adapters/gemini.ts'
import { PROVIDERS } from '../../ai/providers.ts'
import { renderPages, shrinkPhoto, countPages } from '../browser.ts'
import { parseRange } from '../plan.ts'
import type { Attachment } from '../../ai/types.ts'

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const status = (text: string) => ($('status').textContent = text)

for (const m of PROVIDERS.gemini.models) $('model').insertAdjacentHTML('beforeend', `<option>${m}</option>`)

type Box = [number, number, number, number]

const FIGURES_SCHEMA = {
  type: 'object',
  required: ['figures'],
  properties: {
    figures: {
      type: 'array',
      items: {
        type: 'object',
        required: ['caption', 'meaning', 'box_2d'],
        properties: {
          caption: { type: 'string' },
          meaning: { type: 'string', description: 'What the figure shows and which idea of the page text it supports.' },
          box_2d: { type: 'array', items: { type: 'integer' }, description: '[ymin, xmin, ymax, xmax] normalized to 0-1000 on the whole page, including the labels of the figure.' },
        },
      },
    },
  },
} as const

const FIGURES_SYSTEM = `You look at one page of a student's study material (slides, textbook, notes).
Find every FIGURE on the page (drawings, diagrams, schemes, photos or renderings of structures; not plain text, not logos, not tables of text).
For each figure give its caption (or a short title), what it shows and which idea of the page text it supports, and its bounding box "box_2d" [ymin, xmin, ymax, xmax] normalized to 0-1000 on the whole page, including its labels.`

const PARTS_SCHEMA = {
  type: 'object',
  required: ['parts'],
  properties: {
    parts: {
      type: 'array',
      items: {
        type: 'object',
        required: ['name', 'labelBox', 'labelColor', 'how', 'point'],
        properties: {
          name: { type: 'string' },
          labelBox: { type: 'array', items: { type: 'integer' }, description: '[ymin, xmin, ymax, xmax] 0-1000 of the printed label text in this image; [0,0,0,0] if there is no label.' },
          labelColor: { type: 'string', description: 'Colour of the label text as #rrggbb; "" if black, grey or white.' },
          how: { type: 'string', enum: ['same-colour-region', 'leader-line', 'arrow', 'label-on-structure', 'highlighted-region', 'other'], description: 'How the figure links the label to the structure.' },
          point: { type: 'array', items: { type: 'integer' }, description: '[y, x] 0-1000 in this image: a point ON the structure itself, never on the label text.' },
        },
      },
    },
  },
} as const

const PARTS_SYSTEM = `You look at ONE figure cropped from a student's study material (an anatomy rendering, a diagram, a scheme).
List the parts a tutor would point at while explaining it (up to 12): every labelled structure, then other clearly highlighted structures.
For each part find WHERE THE STRUCTURE IS, not where its label is. Figures link labels to structures in these ways:
- same-colour-region: the label text is coloured and the structure is painted in the same colour (for example a brown label and a brown region): the point goes inside that coloured region;
- leader-line or arrow: a line or arrow starts at the label: the point goes where it ends;
- label-on-structure: the text is written on the structure: the point goes on the structure under the text, not on a letter;
- highlighted-region: a region is coloured or shaded without a label.
A sulcus is a groove: put the point on its dark line. A gyrus is a ridge: put the point in its middle.
Give "labelBox" (where the label text is), "labelColor" (#rrggbb of the label text, "" if black or grey), "how" and "point" [y, x], all normalized to 0-1000 on THIS image.
Give the label colour precisely: similar shades (purple, magenta, pink, violet) mark DIFFERENT structures.
The point must never be inside the label box. If you cannot find the structure, leave the part out.`

interface Fig { caption: string; meaning: string; box_2d: Box }
interface Part { name: string; labelBox: Box; labelColor: string; how: string; point: [number, number] }

// --- immagini ---------------------------------------------------------------------------------

const load = async (src: string) => {
  const img = new Image()
  img.src = src
  await img.decode()
  return img
}

/** La figura ritagliata dalla pagina (con margine) e ingrandita fino a 1600 px di lato lungo. */
async function crop(page: HTMLImageElement, box: Box): Promise<HTMLCanvasElement> {
  const [y0, x0, y1, x1] = box
  const pad = 15
  const sx = (Math.max(0, x0 - pad) / 1000) * page.naturalWidth
  const sy = (Math.max(0, y0 - pad) / 1000) * page.naturalHeight
  const sw = (Math.min(1000, x1 + pad) / 1000) * page.naturalWidth - sx
  const sh = (Math.min(1000, y1 + pad) / 1000) * page.naturalHeight - sy
  const k = Math.max(1, 1600 / Math.max(sw, sh))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(sw * k)
  canvas.height = Math.round(sh * k)
  const ctx = canvas.getContext('2d')!
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(page, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height)
  return canvas
}

const toAttachment = (canvas: HTMLCanvasElement): Attachment => ({
  mimeType: 'image/jpeg',
  data: canvas.toDataURL('image/jpeg', 0.9).split(',')[1],
})

// --- aggancio fatto dal sito -------------------------------------------------------------------
// Il modello sbaglia di poco i colori (due viola diversi diventano lo stesso) e a volte il riquadro
// della scritta. Quindi il sito: 1) ritrova le lettere colorate vicino al riquadro e ne misura il
// colore vero; 2) assegna ogni pixel colorato della figura alla scritta di colore più vicino, così due
// sfumature vicine non si confondono; 3) per i solchi (linee, spesso con scritta grigia) aggancia il
// punto alla linea scura più vicina.

function hsv(r: number, g: number, b: number): [number, number, number] {
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const d = max - min
  let h = 0
  if (d) h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  return [(h * 60 + 360) % 360, max ? d / max : 0, max / 255]
}
const hueGap = (a: number, b: number) => Math.min(Math.abs(a - b), 360 - Math.abs(a - b))
const hexOf = (h: number, s: number, v: number) => {
  const f = (n: number) => {
    const k = (n + h / 60) % 6
    return Math.round(255 * (v - v * s * Math.max(0, Math.min(k, 4 - k, 1))))
  }
  return '#' + [f(5), f(3), f(1)].map((c) => c.toString(16).padStart(2, '0')).join('')
}

export const isLine = (p: { name: string }) => /sulc|fissur|solc|scissur|groove/i.test(p.name)

export interface Snap {
  at: [number, number] | null
  how: 'colore' | 'linea' | null
  colour: string | null // colore della scritta misurato sui pixel
  labelBox: Box | null // riquadro della scritta ritrovato dal sito
}

/** Zone contigue (4-vicini) dei pixel per cui `inside` è vero. */
function components(W: number, H: number, inside: (i: number) => boolean, from = [0, 0, W, H]): number[][] {
  const [x0, y0, x1, y1] = from.map(Math.round)
  const seen = new Uint8Array(W * H)
  const out: number[][] = []
  for (let y = Math.max(0, y0); y < Math.min(H, y1); y++)
    for (let x = Math.max(0, x0); x < Math.min(W, x1); x++) {
      const start = y * W + x
      if (seen[start] || !inside(start)) continue
      const cells: number[] = []
      const stack = [start]
      seen[start] = 1
      while (stack.length) {
        const c = stack.pop()!
        cells.push(c)
        const cx = c % W
        const cy = Math.floor(c / W)
        for (const [nx, ny] of [[cx - 1, cy], [cx + 1, cy], [cx, cy - 1], [cx, cy + 1]]) {
          if (nx < x0 || nx >= x1 || ny < y0 || ny >= y1 || nx < 0 || ny < 0 || nx >= W || ny >= H) continue
          const n = ny * W + nx
          if (seen[n] || !inside(n)) continue
          seen[n] = 1
          stack.push(n)
        }
      }
      out.push(cells)
    }
  return out
}

export function snapAll(canvas: HTMLCanvasElement, parts: Part[]): Snap[] {
  const W = 500
  const H = Math.round((W * canvas.height) / canvas.width)
  const small = document.createElement('canvas')
  small.width = W
  small.height = H
  const ctx = small.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(canvas, 0, 0, W, H)
  const data = ctx.getImageData(0, 0, W, H).data
  const hh = new Float32Array(W * H)
  const ss = new Float32Array(W * H)
  const vv = new Float32Array(W * H)
  for (let i = 0; i < W * H; i++) [hh[i], ss[i], vv[i]] = hsv(data[4 * i], data[4 * i + 1], data[4 * i + 2])
  const X = (c: number) => c % W
  const Y = (c: number) => Math.floor(c / W)
  const toGrid = (b: Box) => [(b[1] / 1000) * W, (b[0] / 1000) * H, (b[3] / 1000) * W, (b[2] / 1000) * H] // x0 y0 x1 y1
  const toBox = (x0: number, y0: number, x1: number, y1: number): Box => [Math.round((1000 * y0) / H), Math.round((1000 * x0) / W), Math.round((1000 * y1) / H), Math.round((1000 * x1) / W)]
  const letter = W * H * 0.004 // una lettera è più piccola di così; una zona del disegno è più grande

  // 1. le lettere della scritta: colore misurato e riquadro vero
  const labels = parts.map((p) => {
    const hex = p.labelColor.match(/^#?([0-9a-f]{6})$/i)?.[1]
    const hint = hex ? hsv(parseInt(hex.slice(0, 2), 16), parseInt(hex.slice(2, 4), 16), parseInt(hex.slice(4, 6), 16)) : null
    const [x0, y0, x1, y1] = toGrid(p.labelBox)
    if (!hint || hint[1] < 0.2 || x1 <= x0) return { colour: null, box: x1 > x0 ? [x0, y0, x1, y1] : null }
    // si cerca intorno al riquadro del modello, che può essere spostato
    const m = Math.max((x1 - x0) * 1.5, (y1 - y0) * 3, W * 0.15)
    const near = components(W, H, (i) => ss[i] > 0.2 && vv[i] > 0.2 && hueGap(hh[i], hint[0]) < 35, [x0 - m, y0 - m, x1 + m, y1 + m])
      .filter((c) => c.length < letter && c.length > 2)
    if (!near.length) return { colour: null, box: [x0, y0, x1, y1] }
    // si parte dalla lettera più vicina al riquadro del modello e si aggiungono le lettere accanto
    // dello stesso colore (una scritta può andare a capo; quella di un altro colore no)
    const cx = (x0 + x1) / 2
    const cy = (y0 + y1) / 2
    const info = near.map((c) => {
      const xs = c.map(X)
      const ys = c.map(Y)
      const hue = c.reduce((s, i) => s + (((hh[i] - hint[0] + 540) % 360) - 180), 0) / c.length
      return { c, hue, x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs) + 1, y1: Math.max(...ys) + 1 }
    })
    const gapTo = (a: (typeof info)[0], x: number, y: number) => Math.hypot(Math.max(a.x0 - x, 0, x - a.x1), Math.max(a.y0 - y, 0, y - a.y1))
    info.sort((a, b) => gapTo(a, cx, cy) - gapTo(b, cx, cy))
    const seed = info[0]
    const lh = Math.max(seed.y1 - seed.y0, 4)
    const word = [seed]
    for (let grew = true; grew; ) {
      grew = false
      for (const a of info) {
        if (word.includes(a) || Math.abs(a.hue - seed.hue) > 10) continue
        const gap = (b: typeof a) => Math.hypot(Math.max(a.x0 - b.x1, b.x0 - a.x1, 0), Math.max(a.y0 - b.y1, b.y0 - a.y1, 0))
        if (word.some((b) => gap(b) < lh * 1.2)) {
          word.push(a)
          grew = true
        }
      }
    }
    const cells = word.flatMap((w) => w.c)
    // colore: i pixel più saturi (i bordi delle lettere sono sbiaditi dal bianco)
    const sat = [...cells].sort((a, b) => ss[b] - ss[a]).slice(0, Math.max(3, Math.round(cells.length * 0.4)))
    const dh = sat.reduce((s, i) => s + (((hh[i] - hint[0] + 540) % 360) - 180), 0) / sat.length
    const colour = [(hint[0] + dh + 360) % 360, sat.reduce((s, i) => s + ss[i], 0) / sat.length, sat.reduce((s, i) => s + vv[i], 0) / sat.length]
    const xs = cells.map(X)
    const ys = cells.map(Y)
    return { colour, box: [Math.min(...xs), Math.min(...ys), Math.max(...xs) + 1, Math.max(...ys) + 1] }
  })
  const inLabel = (i: number) =>
    labels.some((l) => l.box && X(i) >= l.box[0] - 3 && X(i) <= l.box[2] + 3 && Y(i) >= l.box[1] - 3 && Y(i) <= l.box[3] + 3)

  // 2. ogni pixel colorato va alla scritta di colore più vicino (o a nessuna)
  const owner = new Int16Array(W * H).fill(-1)
  for (let i = 0; i < W * H; i++) {
    if (ss[i] < 0.2 || vv[i] < 0.15 || inLabel(i)) continue
    let best = 1
    labels.forEach((l, k) => {
      if (!l.colour) return
      const d = hueGap(hh[i], l.colour[0]) / 22 + Math.abs(ss[i] - l.colour[1]) / 0.4
      if (d < best) [best, owner[i]] = [d, k]
    })
  }

  // 3. linee scure (solchi disegnati), fuori dalle scritte
  const dark = (i: number) => vv[i] < 0.3 && ss[i] < 0.45 && !inLabel(i)
  const lines = components(W, H, dark).filter((c) => c.length > W * H * 0.0006)

  const nearestTo = (cells: number[], x: number, y: number) => cells.reduce((a, c) => (Math.hypot(X(c) - x, Y(c) - y) < Math.hypot(X(a) - x, Y(a) - y) ? c : a))
  const dist = (cells: number[], x: number, y: number) => Math.hypot(X(nearestTo(cells, x, y)) - x, Y(nearestTo(cells, x, y)) - y)
  const at = (c: number): [number, number] => [Math.round((1000 * (Y(c) + 0.5)) / H), Math.round((1000 * (X(c) + 0.5)) / W)]

  return parts.map((p, k) => {
    const l = labels[k]
    const px = (p.point[1] / 1000) * W
    const py = (p.point[0] / 1000) * H
    const labelBox = l.box ? toBox(l.box[0], l.box[1], l.box[2], l.box[3]) : null
    const colour = l.colour ? hexOf(l.colour[0], l.colour[1], l.colour[2]) : null
    if (l.colour) {
      const zones = components(W, H, (i) => owner[i] === k).filter((c) => c.length > W * H * 0.0015)
      if (zones.length) {
        const zone = zones.reduce((a, b) => (dist(b, px, py) < dist(a, px, py) ? b : a))
        if (isLine(p)) return { at: at(nearestTo(zone, px, py)), how: 'colore' as const, colour, labelBox }
        // zona: il suo pixel più vicino al baricentro (una zona curva può averlo fuori)
        const gx = zone.reduce((s, c) => s + X(c), 0) / zone.length
        const gy = zone.reduce((s, c) => s + Y(c), 0) / zone.length
        return { at: at(nearestTo(zone, gx, gy)), how: 'colore' as const, colour, labelBox }
      }
    }
    if (isLine(p) && lines.length) {
      const line = lines.reduce((a, b) => (dist(b, px, py) < dist(a, px, py) ? b : a))
      if (dist(line, px, py) < Math.max(W, H) * 0.15) return { at: at(nearestTo(line, px, py)), how: 'linea' as const, colour, labelBox }
    }
    return { at: null, how: null, colour, labelBox }
  })
}

// --- pagina ------------------------------------------------------------------------------------

const verdicts = { model: new Map<string, boolean>(), colour: new Map<string, boolean>() }
const score = () => {
  const line = (name: string, m: Map<string, boolean>) => {
    const v = [...m.values()]
    const ok = v.filter(Boolean).length
    return v.length ? `${name}: ${ok} su ${v.length} (${Math.round((100 * ok) / v.length)}%)` : ''
  }
  $('score').innerHTML = [line('Punti rossi (Gemini sul ritaglio)', verdicts.model), line('Punti blu (agganciati dal sito: colore o linea)', verdicts.colour)]
    .filter(Boolean)
    .join('<br>')
}

async function pagesOf(file: File, range: string): Promise<{ n: number; image: Attachment }[]> {
  if (file.type !== 'application/pdf') return [{ n: 1, image: await shrinkPhoto(file) }]
  const bytes = new Uint8Array(await file.arrayBuffer())
  const total = await countPages(bytes)
  const [from, to] = parseRange(range) ?? [1, Math.min(total, 10)]
  const images = await renderPages(bytes, Math.min(from, total), Math.min(to, total))
  return images.map((image, i) => ({ n: from + i, image }))
}

const marker = (point: [number, number], colour: string, label: string) =>
  `<div style="position:absolute; left:${point[1] / 10}%; top:${point[0] / 10}%; transform:translate(-50%,-50%); width:14px; height:14px; border-radius:50%; background:${colour}; border:2px solid #fff; box-shadow:0 0 0 1px ${colour}"></div>` +
  `<div style="position:absolute; left:${point[1] / 10}%; top:${point[0] / 10}%; transform:translate(9px,-22px); font:700 14px system-ui; color:${colour}; text-shadow:0 0 3px #fff,0 0 3px #fff">${label}</div>`

const buttons = (kind: 'model' | 'colour', key: string) =>
  `<button data-kind="${kind}" data-k="${key}" data-v="1">✓</button><button data-kind="${kind}" data-k="${key}" data-v="0">✗</button> <span id="v-${kind}-${key}"></span>`

function showFigure(section: HTMLElement, id: string, f: Fig, canvas: HTMLCanvasElement, parts: Part[], snapped: Snap[]) {
  const div = document.createElement('div')
  div.className = 'figure'
  div.innerHTML = `
    <div class="stage" style="aspect-ratio:${canvas.width} / ${canvas.height}">
      <img src="${canvas.toDataURL('image/jpeg', 0.9)}" />
      ${parts
        .map((p, i) => {
          const frame = ([y0, x0, y1, x1]: Box, style: string) =>
            y1 > y0 ? `<div style="position:absolute; left:${x0 / 10}%; top:${y0 / 10}%; width:${(x1 - x0) / 10}%; height:${(y1 - y0) / 10}%; border:${style}"></div>` : ''
          const s = snapped[i]
          return frame(p.labelBox, '1px solid #aaa') + (s.labelBox && s.colour ? frame(s.labelBox, '2px dashed #1e63d6') : '') +
            marker(p.point, '#e53935', String(i + 1)) + (s.at ? marker(s.at, '#1e63d6', String(i + 1)) : '')
        })
        .join('')}
    </div>
    <div>
      <b>${f.caption}</b><p>${f.meaning}</p>
      <ol class="parts">${parts
        .map(
          (p, i) => `<li>${p.name} <small>(${p.how}${p.labelColor ? `, Gemini <span style="color:${p.labelColor}">■ ${p.labelColor}</span>` : ''}${snapped[i].colour ? `, misurato <span style="color:${snapped[i].colour}">■ ${snapped[i].colour}</span>` : ''})</small><br>
            <span style="color:#e53935">rosso</span> ${buttons('model', `${id}-${i}`)}
            ${snapped[i].at ? `· <span style="color:#1e63d6">blu (${snapped[i].how})</span> ${buttons('colour', `${id}-${i}`)}` : '<small>· nessun aggancio</small>'}</li>`,
        )
        .join('')}</ol>
    </div>`
  section.appendChild(div)
}

$('out').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest('button')
  if (!b?.dataset.k) return
  const kind = b.dataset.kind as 'model' | 'colour'
  const ok = b.dataset.v === '1'
  verdicts[kind].set(b.dataset.k, ok)
  const span = document.getElementById(`v-${kind}-${b.dataset.k}`)!
  span.textContent = ok ? 'giusto' : 'sbagliato'
  span.className = ok ? 'ok' : 'ko'
  score()
})

$('go').addEventListener('click', async () => {
  const apiKey = $<HTMLInputElement>('key').value.trim()
  const model = $<HTMLSelectElement>('model').value
  const file = $<HTMLInputElement>('file').files?.[0]
  if (!apiKey || !file) return status('Servono la chiave e un file.')
  $('out').innerHTML = ''
  verdicts.model.clear()
  verdicts.colour.clear()
  score()
  const ask = async <T>(system: string, prompt: string, image: Attachment, schema: Readonly<Record<string, unknown>>, name: string) =>
    JSON.parse((await geminiComplete({ apiKey, model, system, prompt, attachments: [image], schema, schemaName: name })).text) as T
  try {
    status('Preparo le pagine…')
    for (const { n, image } of await pagesOf(file, $<HTMLInputElement>('pages').value)) {
      status(`Cerco le figure nella pagina ${n}…`)
      const { figures = [] } = await ask<{ figures?: Fig[] }>(FIGURES_SYSTEM, `Page ${n} of the material.`, image, FIGURES_SCHEMA, 'figures')
      const section = document.createElement('section')
      section.className = 'page'
      section.innerHTML = `<h2>Pagina ${n}: ${figures.length} figure</h2>`
      $('out').appendChild(section)
      const page = await load(`data:image/jpeg;base64,${image.data}`)
      // le figure della pagina insieme: una richiesta ciascuna
      const results = await Promise.all(
        figures.map(async (f) => {
          const canvas = await crop(page, f.box_2d)
          const { parts = [] } = await ask<{ parts?: Part[] }>(PARTS_SYSTEM, `Figure: ${f.caption}. ${f.meaning}`, toAttachment(canvas), PARTS_SCHEMA, 'parts')
          return { f, canvas, parts, snapped: snapAll(canvas, parts) }
        }),
      )
      results.forEach((r, k) => showFigure(section, `${n}-${k}`, r.f, r.canvas, r.parts, r.snapped))
    }
    status('Fatto: segna ogni punto rosso e blu giusto o sbagliato.')
  } catch (error) {
    status(`Errore: ${error instanceof Error ? error.message : String(error)}`)
  }
})
