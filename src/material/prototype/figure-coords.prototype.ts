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

// --- aggancio al colore -----------------------------------------------------------------------

function hsv(r: number, g: number, b: number): [number, number, number] {
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const d = max - min
  let h = 0
  if (d) h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  return [(h * 60 + 360) % 360, max ? d / max : 0, max / 255]
}

/**
 * Il punto dentro la zona dello stesso colore della scritta: pixel di tinta simile (le zone 3D hanno
 * ombre, quindi conta la tinta, non la luminosità), fuori dalla scritta, raggruppati in zone contigue;
 * vince la zona abbastanza grande più vicina al punto del modello. null se non ce n'è.
 */
function snapToColour(canvas: HTMLCanvasElement, part: Part): [number, number] | null {
  const hex = part.labelColor.match(/^#?([0-9a-f]{6})$/i)?.[1]
  if (!hex) return null
  const [lh, ls] = hsv(parseInt(hex.slice(0, 2), 16), parseInt(hex.slice(2, 4), 16), parseInt(hex.slice(4, 6), 16))
  if (ls < 0.25) return null // scritta grigia o nera: il colore non dice niente
  // si lavora su una griglia ridotta, basta e va veloce
  const W = 400
  const H = Math.round((W * canvas.height) / canvas.width)
  const small = document.createElement('canvas')
  small.width = W
  small.height = H
  const ctx = small.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(canvas, 0, 0, W, H)
  const px = ctx.getImageData(0, 0, W, H).data
  const [ly0, lx0, ly1, lx1] = part.labelBox.map((v, i) => (v / 1000) * (i % 2 ? W : H))
  const margin = 4
  const inLabel = (x: number, y: number) => x >= lx0 - margin && x <= lx1 + margin && y >= ly0 - margin && y <= ly1 + margin
  const match = new Uint8Array(W * H)
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4
      const [h, s, v] = hsv(px[i], px[i + 1], px[i + 2])
      const dh = Math.min(Math.abs(h - lh), 360 - Math.abs(h - lh))
      if (dh < 18 && s > 0.3 && v > 0.15 && !inLabel(x, y)) match[y * W + x] = 1
    }
  // zone contigue
  const seen = new Uint8Array(W * H)
  const [py, pxm] = [(part.point[0] / 1000) * H, (part.point[1] / 1000) * W]
  let best: { d: number; at: [number, number] } | null = null
  for (let start = 0; start < W * H; start++) {
    if (!match[start] || seen[start]) continue
    const cells: number[] = []
    const stack = [start]
    seen[start] = 1
    while (stack.length) {
      const c = stack.pop()!
      cells.push(c)
      const x = c % W
      for (const n of [c - 1, c + 1, c - W, c + W]) {
        if (n < 0 || n >= W * H || seen[n] || !match[n]) continue
        if ((n === c - 1 && x === 0) || (n === c + 1 && x === W - 1)) continue
        seen[n] = 1
        stack.push(n)
      }
    }
    if (cells.length < W * H * 0.002) continue // lettere, puntini: troppo piccoli per essere una zona
    const cx = cells.reduce((s, c) => s + (c % W), 0) / cells.length
    const cy = cells.reduce((s, c) => s + Math.floor(c / W), 0) / cells.length
    // il pixel della zona più vicino al suo baricentro (una zona curva può avere il baricentro fuori)
    let inside = cells[0]
    for (const c of cells) if (Math.hypot((c % W) - cx, Math.floor(c / W) - cy) < Math.hypot((inside % W) - cx, Math.floor(inside / W) - cy)) inside = c
    const d = Math.min(...cells.map((c) => Math.hypot((c % W) - pxm, Math.floor(c / W) - py)))
    if (!best || d < best.d) best = { d, at: [(1000 * Math.floor(inside / W)) / H, (1000 * (inside % W)) / W] }
  }
  return best?.at ?? null
}

// --- pagina ------------------------------------------------------------------------------------

const verdicts = { model: new Map<string, boolean>(), colour: new Map<string, boolean>() }
const score = () => {
  const line = (name: string, m: Map<string, boolean>) => {
    const v = [...m.values()]
    const ok = v.filter(Boolean).length
    return v.length ? `${name}: ${ok} su ${v.length} (${Math.round((100 * ok) / v.length)}%)` : ''
  }
  $('score').innerHTML = [line('Punti rossi (Gemini sul ritaglio)', verdicts.model), line('Punti blu (agganciati al colore)', verdicts.colour)]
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

function showFigure(section: HTMLElement, id: string, f: Fig, canvas: HTMLCanvasElement, parts: Part[], snapped: ([number, number] | null)[]) {
  const div = document.createElement('div')
  div.className = 'figure'
  div.innerHTML = `
    <div class="stage" style="aspect-ratio:${canvas.width} / ${canvas.height}">
      <img src="${canvas.toDataURL('image/jpeg', 0.9)}" />
      ${parts
        .map((p, i) => {
          const [y0, x0, y1, x1] = p.labelBox
          const box = y1 > y0 ? `<div style="position:absolute; left:${x0 / 10}%; top:${y0 / 10}%; width:${(x1 - x0) / 10}%; height:${(y1 - y0) / 10}%; border:1px solid #888"></div>` : ''
          return box + marker(p.point, '#e53935', String(i + 1)) + (snapped[i] ? marker(snapped[i]!, '#1e63d6', String(i + 1)) : '')
        })
        .join('')}
    </div>
    <div>
      <b>${f.caption}</b><p>${f.meaning}</p>
      <ol class="parts">${parts
        .map(
          (p, i) => `<li>${p.name} <small>(${p.how}${p.labelColor ? `, <span style="color:${p.labelColor}">■ ${p.labelColor}</span>` : ''})</small><br>
            <span style="color:#e53935">rosso</span> ${buttons('model', `${id}-${i}`)}
            ${snapped[i] ? `· <span style="color:#1e63d6">blu</span> ${buttons('colour', `${id}-${i}`)}` : '<small>· nessuna zona di quel colore</small>'}</li>`,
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
          return { f, canvas, parts, snapped: parts.map((p) => snapToColour(canvas, p)) }
        }),
      )
      results.forEach((r, k) => showFigure(section, `${n}-${k}`, r.f, r.canvas, r.parts, r.snapped))
    }
    status('Fatto: segna ogni punto rosso e blu giusto o sbagliato.')
  } catch (error) {
    status(`Errore: ${error instanceof Error ? error.message : String(error)}`)
  }
})
