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
        required: ['name', 'labelBox', 'labelColor', 'how', 'panelBox', 'point'],
        properties: {
          name: { type: 'string' },
          labelBox: { type: 'array', items: { type: 'integer' }, description: '[ymin, xmin, ymax, xmax] 0-1000 of the printed label text in this image; [0,0,0,0] if there is no label.' },
          labelColor: { type: 'string', description: 'Colour of the label text as #rrggbb; "" if black, grey or white.' },
          how: { type: 'string', enum: ['same-colour-region', 'leader-line', 'arrow', 'label-on-structure', 'highlighted-region', 'other'], description: 'How the figure links the label to the structure.' },
          panelBox: { type: 'array', items: { type: 'integer' }, description: '[ymin, xmin, ymax, xmax] 0-1000 of the single drawing (view) of this image where the structure is shown, without the labels around it.' },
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
The image may contain several drawings (for example a lateral view and a medial view of the brain). A label refers to the drawing it sits next to, never to another drawing, even if that one has a similar colour. Use your anatomical knowledge to decide which drawing shows the structure and roughly where (for example the lateral sulcus is seen in a lateral view; the calcarine sulcus, the parahippocampal gyrus and the collateral sulcus in a medial or ventral view), and give that drawing's box as "panelBox".
Give "labelBox" (where the label text is), "labelColor" (#rrggbb of the label text, "" if black or grey), "how" and "point" [y, x], all normalized to 0-1000 on THIS image.
Give the label colour precisely: similar shades (purple, magenta, pink, violet) mark DIFFERENT structures.
The point must never be inside the label box. If you cannot find the structure, leave the part out.`

interface Fig { caption: string; meaning: string; box_2d: Box }
interface Part { name: string; labelBox: Box; labelColor: string; how: string; panelBox?: Box; point: [number, number] }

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
// Il modello sbaglia di poco i colori e i riquadri delle scritte. Quindi il sito:
// 1) ritrova le lettere della scritta vicino al riquadro di Gemini e ne misura il colore vero;
// 2) assegna ogni pixel colorato della figura alla scritta di colore più vicino, contando anche
//    chiaro/scuro (viola scuro e rosa lilla hanno quasi la stessa tinta ma sono zone diverse);
// 3) per i solchi senza zona colorata cerca le linee nere, guardando l'immagine a piena risoluzione
//    (ridotta, una linea sottile sbiadisce nel grigio);
// 4) mette il punto nel mezzo della zona (il punto più lontano dai suoi bordi).

/** Colore CIELAB: le distanze somigliano a quelle che vede l'occhio. */
function lab(r: number, g: number, b: number): [number, number, number] {
  const lin = (c: number) => ((c /= 255) <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
  const [R, G, B] = [lin(r), lin(g), lin(b)]
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116)
  const x = f((0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.95047)
  const y = f(0.2126 * R + 0.7152 * G + 0.0722 * B)
  const z = f((0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.08883)
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)]
}
type Lab = [number, number, number]
/** Distanza tra colori; il chiaro/scuro conta metà, perché le zone 3D hanno luci e ombre. */
const gap = (p: Lab, q: Lab) => Math.hypot((p[0] - q[0]) * 0.5, p[1] - q[1], p[2] - q[2])
const chroma = (p: Lab) => Math.hypot(p[1], p[2])

export const isLine = (p: { name: string }) => /sulc|fissur|solc|scissur|groove/i.test(p.name)

export interface Snap {
  at: [number, number] | null
  how: 'colore' | 'linea' | null
  colour: string | null // colore della scritta misurato sui pixel
  labelBox: Box | null // riquadro della scritta ritrovato dal sito
  panel: Box | null // il disegno della figura a cui la parte appartiene
}

/** Zone contigue (4-vicini) dei pixel per cui `inside` è vero, dentro il rettangolo `from`. */
function components(W: number, H: number, inside: (i: number) => boolean, from = [0, 0, W, H]): number[][] {
  const [x0, y0, x1, y1] = [Math.max(0, Math.round(from[0])), Math.max(0, Math.round(from[1])), Math.min(W, Math.round(from[2])), Math.min(H, Math.round(from[3]))]
  const seen = new Uint8Array(W * H)
  const out: number[][] = []
  for (let y = y0; y < y1; y++)
    for (let x = x0; x < x1; x++) {
      const start = y * W + x
      if (seen[start] || !inside(start)) continue
      const cells: number[] = []
      const stack = [start]
      seen[start] = 1
      while (stack.length) {
        const c = stack.pop()!
        cells.push(c)
        const cx = c % W
        const cy = (c - cx) / W
        for (const [nx, ny] of [[cx - 1, cy], [cx + 1, cy], [cx, cy - 1], [cx, cy + 1]]) {
          if (nx < x0 || nx >= x1 || ny < y0 || ny >= y1) continue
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

/** Il pixel della zona più lontano dai suoi bordi: il "mezzo", anche per zone curve o a C. */
function middle(cells: number[], W: number): number {
  const xs = cells.map((c) => c % W)
  const ys = cells.map((c) => Math.floor(c / W))
  const x0 = Math.min(...xs) - 1
  const y0 = Math.min(...ys) - 1
  const w = Math.max(...xs) - x0 + 2
  const h = Math.max(...ys) - y0 + 2
  const d = new Float32Array(w * h) // 0 fuori dalla zona
  cells.forEach((_, k) => (d[(ys[k] - y0) * w + (xs[k] - x0)] = 1e9))
  const pass = (order: number[], steps: [number, number, number][]) => {
    for (const i of order) {
      if (!d[i]) continue
      const x = i % w
      const y = (i - x) / w
      for (const [dx, dy, cost] of steps) {
        const nx = x + dx
        const ny = y + dy
        const v = nx < 0 || ny < 0 || nx >= w || ny >= h ? 0 : d[ny * w + nx]
        if (v + cost < d[i]) d[i] = v + cost
      }
    }
  }
  const forward = [...Array(w * h).keys()]
  pass(forward, [[-1, 0, 1], [0, -1, 1], [-1, -1, 1.4], [1, -1, 1.4]])
  pass(forward.reverse(), [[1, 0, 1], [0, 1, 1], [1, 1, 1.4], [-1, 1, 1.4]])
  // tra i punti quasi più interni, quello più vicino al baricentro: in una striscia sottile
  // tutta la linea mediana è "interna", e si vuole il suo centro, non un'estremità
  let top = 0
  for (let i = 0; i < w * h; i++) top = Math.max(top, d[i])
  const cx = xs.reduce((a, b) => a + b, 0) / xs.length - x0
  const cy = ys.reduce((a, b) => a + b, 0) / ys.length - y0
  let best = -1
  for (let i = 0; i < w * h; i++)
    if (d[i] >= top * 0.75 && (best < 0 || Math.hypot((i % w) - cx, Math.floor(i / w) - cy) < Math.hypot((best % w) - cx, Math.floor(best / w) - cy))) best = i
  return (y0 + Math.floor(best / w)) * W + x0 + (best % w)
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
  const px: Lab[] = Array.from({ length: W * H }, (_, i) => lab(data[4 * i], data[4 * i + 1], data[4 * i + 2]))
  // linee nere: a piena risoluzione, poi una cella è "nera" se contiene anche un solo pixel nero
  const full = canvas.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, canvas.width, canvas.height).data
  const black = new Uint8Array(W * H)
  for (let y = 0; y < canvas.height; y++)
    for (let x = 0; x < canvas.width; x++) {
      const i = 4 * (y * canvas.width + x)
      const [r, g, b] = [full[i], full[i + 1], full[i + 2]]
      if (Math.max(r, g, b) < 60 && Math.max(r, g, b) - Math.min(r, g, b) < 30)
        black[Math.floor((y * H) / canvas.height) * W + Math.floor((x * W) / canvas.width)] = 1
    }

  const X = (c: number) => c % W
  const Y = (c: number) => Math.floor(c / W)
  const toGrid = (b: Box) => [(b[1] / 1000) * W, (b[0] / 1000) * H, (b[3] / 1000) * W, (b[2] / 1000) * H] // x0 y0 x1 y1
  const toBox = (b: number[]): Box => [Math.round((1000 * b[1]) / H), Math.round((1000 * b[0]) / W), Math.round((1000 * b[3]) / H), Math.round((1000 * b[2]) / W)]

  // 1. le lettere della scritta: colore misurato e riquadro vero. Si cercano sull'immagine a piena
  // risoluzione: rimpicciolite, le scritte piccole sopra il cervello si sfaldano o si fondono con le zone.
  const FW = canvas.width
  const FH = canvas.height
  const k = W / FW
  const flab = new Float32Array(FW * FH * 3)
  for (let i = 0; i < FW * FH; i++) flab.set(lab(full[4 * i], full[4 * i + 1], full[4 * i + 2]), 3 * i)
  const fl = (i: number): Lab => [flab[3 * i], flab[3 * i + 1], flab[3 * i + 2]]
  const fmean = (cells: number[]): Lab => [0, 1, 2].map((j) => cells.reduce((s, c) => s + flab[3 * c + j], 0) / cells.length) as Lab
  const hexOf = (rgb: number[]) => '#' + rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')
  const fletter = FW * FH * 0.004

  const labels = parts.map((p) => {
    const hex = p.labelColor.match(/^#?([0-9a-f]{6})$/i)?.[1]
    const hintRgb = hex ? [0, 2, 4].map((j) => parseInt(hex.slice(j, j + 2), 16)) : null
    const hint = hintRgb ? lab(hintRgb[0], hintRgb[1], hintRgb[2]) : null
    const [x0, y0, x1, y1] = toGrid(p.labelBox)
    const given = x1 > x0 ? [x0, y0, x1, y1] : null
    // scritta grigia o nera: nessun colore (il solco sarà una linea nera)
    if (!hint || chroma(hint) < 10) return { colour: null as Lab | null, rgb: '', box: given, found: null as number[] | null }
    // se le lettere non si trovano, vale il colore detto da Gemini
    const fallback = { colour: hint, rgb: hexOf(hintRgb!), box: given, found: null as number[] | null }
    if (!given) return fallback
    // si cerca intorno al riquadro del modello, che può essere spostato (coordinate a piena risoluzione)
    const [fx0, fy0, fx1, fy1] = given.map((v) => v / k)
    const m = Math.max((fx1 - fx0) * 1.5, (fy1 - fy0) * 3, FW * 0.15)
    const near = components(FW, FH, (i) => chroma(fl(i)) > 8 && fl(i)[0] < 95 && gap(fl(i), hint) < 70, [fx0 - m, fy0 - m, fx1 + m, fy1 + m])
      .filter((c) => c.length < fletter && c.length > 6)
      .map((c) => {
        const xs = c.map((i) => i % FW)
        const ys = c.map((i) => Math.floor(i / FW))
        return { c, colour: fmean(c), x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs) + 1, y1: Math.max(...ys) + 1 }
      })
      // lettere davvero colorate: il grigio del cervello vicino alla scritta non conta
      .filter((a) => chroma(a.colour) >= Math.max(12, chroma(hint) * 0.4))
    if (!near.length) return fallback
    // la lettera da cui partire: conta soprattutto la posizione (Gemini sbaglia il colore più spesso del posto)
    const cx = (fx0 + fx1) / 2
    const cy = (fy0 + fy1) / 2
    const away = (a: (typeof near)[0]) => Math.hypot(Math.max(a.x0 - cx, 0, cx - a.x1), Math.max(a.y0 - cy, 0, cy - a.y1)) / (FW * 0.03) + gap(a.colour, hint) / 30
    near.sort((a, b) => away(a) - away(b))
    // una parola parte da una lettera e prende le lettere accanto dello stesso colore (può andare a capo)
    const grow = (seed: (typeof near)[0]) => {
      const lh = Math.max(seed.y1 - seed.y0, 6)
      const word = [seed]
      for (let grew = true; grew; ) {
        grew = false
        for (const a of near) {
          if (word.includes(a) || gap(a.colour, seed.colour) > 14) continue
          const g = (b: typeof a) => Math.hypot(Math.max(a.x0 - b.x1, b.x0 - a.x1, 0), Math.max(a.y0 - b.y1, b.y0 - a.y1, 0))
          if (word.some((b) => g(b) < lh * 1.2)) {
            word.push(a)
            grew = true
          }
        }
      }
      return word
    }
    // sembra testo? almeno tre lettere, quasi tutte della stessa altezza, e vicino al riquadro di Gemini.
    // I pezzetti di una zona colorata spezzata dalle pieghe del cervello non lo sembrano.
    const textLike = (word: (typeof near)[0][]) => {
      if (word.length < 3) return false
      const hs = word.map((w) => w.y1 - w.y0).sort((a, b) => a - b)
      const h = hs[Math.floor(hs.length / 2)]
      if (hs.filter((v) => v >= h * 0.5 && v <= h * 1.7).length < word.length * 0.7) return false
      const bx = [Math.min(...word.map((w) => w.x0)), Math.min(...word.map((w) => w.y0)), Math.max(...word.map((w) => w.x1)), Math.max(...word.map((w) => w.y1))]
      const ex = (fx1 - fx0) * 0.5
      const ey = Math.max(fy1 - fy0, h * 2)
      return bx[0] < fx1 + ex && fx0 - ex < bx[2] && bx[1] < fy1 + ey && fy0 - ey < bx[3]
    }
    const word = near.slice(0, 8).map(grow).find(textLike)
    if (!word) return fallback
    const cells = word.flatMap((w) => w.c)
    // colore: i pixel più carichi (i bordi delle lettere sono sbiaditi dal bianco)
    const strong = [...cells].sort((a, b) => chroma(fl(b)) - chroma(fl(a))).slice(0, Math.max(3, Math.round(cells.length * 0.4)))
    const rgb = hexOf([0, 1, 2].map((j) => strong.reduce((s, c) => s + full[4 * c + j], 0) / strong.length))
    const found = [Math.min(...word.map((w) => w.x0)), Math.min(...word.map((w) => w.y0)), Math.max(...word.map((w) => w.x1)), Math.max(...word.map((w) => w.y1))]
    return { colour: fmean(strong), rgb, box: found.map((v) => v * k), found }
  })
  // due scritte non possono essere le stesse lettere: le tiene quella il cui riquadro di Gemini è più
  // vicino; l'altra torna al colore e al riquadro di Gemini
  const centre = (b: number[]) => [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]
  const overlap = (a: number[], b: number[]) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3]
  labels.forEach((a, i) =>
    labels.forEach((b, j) => {
      if (i >= j || !a.found || !b.found || !overlap(a.found, b.found)) return
      const giv = (n: number) => toGrid(parts[n].labelBox)
      const d = (n: number, l: typeof a) => Math.hypot(centre(giv(n))[0] - centre(l.box!)[0], centre(giv(n))[1] - centre(l.box!)[1])
      const [loserIdx] = d(i, a) <= d(j, b) ? [j] : [i]
      const p = parts[loserIdx]
      const hex = p.labelColor.replace('#', '')
      const rgb = [0, 2, 4].map((q) => parseInt(hex.slice(q, q + 2), 16))
      labels[loserIdx] = { colour: lab(rgb[0], rgb[1], rgb[2]), rgb: hexOf(rgb), box: giv(loserIdx), found: null }
    }),
  )
  const inLabel = (i: number) =>
    labels.some((l) => l.box && X(i) >= l.box[0] - 3 && X(i) <= l.box[2] + 3 && Y(i) >= l.box[1] - 3 && Y(i) <= l.box[3] + 3)

  // 2. i disegni della figura (per esempio vista laterale e vista mediale): zone grandi di pixel non
  // bianchi. Ogni parte appartiene a un solo disegno: quello che Gemini indica con la sua conoscenza
  // dell'anatomia, se combacia con uno trovato; altrimenti quello accanto alla scritta.
  const fromLabel = (i: number, b: number[] | null) =>
    b ? Math.hypot(Math.max(b[0] - X(i), 0, X(i) - b[2]), Math.max(b[1] - Y(i), 0, Y(i) - b[3])) : 0
  const drawn = (i: number) => px[i][0] < 92 || chroma(px[i]) > 8
  const blob = new Int16Array(W * H).fill(-1)
  const blobs = components(W, H, drawn).filter((c) => c.length > W * H * 0.03)
  blobs.forEach((c, b) => c.forEach((i) => (blob[i] = b)))
  const panelOf = parts.map((p, k) => {
    if (!blobs.length) return -1
    if (p.panelBox && p.panelBox[2] > p.panelBox[0]) {
      const [x0, y0, x1, y1] = toGrid(p.panelBox)
      const count = blobs.map(() => 0)
      for (let y = Math.max(0, Math.floor(y0)); y < Math.min(H, y1); y++)
        for (let x = Math.max(0, Math.floor(x0)); x < Math.min(W, x1); x++) if (blob[y * W + x] >= 0) count[blob[y * W + x]]++
      const best = count.indexOf(Math.max(...count))
      if (count[best] > blobs[best].length * 0.4) return best
    }
    const near = (c: number[]) => Math.min(...c.map((i) => fromLabel(i, labels[k].box)))
    return blobs.indexOf(blobs.reduce((a, b) => (near(b) < near(a) ? b : a)))
  })
  const inPanel = (i: number, k: number) => panelOf[k] < 0 || blob[i] === panelOf[k]

  // 3. ogni pixel colorato va alla scritta del suo disegno con il colore più simile; se due scritte
  // hanno colori quasi uguali, a quella più vicina
  const owner = new Int16Array(W * H).fill(-1)
  for (let i = 0; i < W * H; i++) {
    if (chroma(px[i]) < 12 || inLabel(i)) continue
    // decide il colore; la distanza dalla scritta decide solo tra colori quasi uguali
    const cand = labels.map((l, k) => (l.colour && inPanel(i, k) ? gap(px[i], l.colour) : Infinity))
    const d0 = Math.min(...cand)
    if (d0 > 30) continue
    let best = Infinity
    cand.forEach((d, k) => {
      if (d > d0 + 8) return
      const far = fromLabel(i, labels[k].box)
      if (far < best) [best, owner[i]] = [far, k]
    })
  }

  // 4. linee nere lunghe (i solchi disegnati), non le lettere
  const lines = components(W, H, (i) => black[i] === 1 && !inLabel(i)).filter((c) => {
    const xs = c.map(X)
    const ys = c.map(Y)
    return Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) > W * 0.06
  })

  const nearestTo = (cells: number[], x: number, y: number) => cells.reduce((a, c) => (Math.hypot(X(c) - x, Y(c) - y) < Math.hypot(X(a) - x, Y(a) - y) ? c : a))
  const dist = (cells: number[], x: number, y: number) => {
    const c = nearestTo(cells, x, y)
    return Math.hypot(X(c) - x, Y(c) - y)
  }
  const at = (c: number): [number, number] => [Math.round((1000 * (Y(c) + 0.5)) / H), Math.round((1000 * (X(c) + 0.5)) / W)]
  const panelBoxOf = (b: number): Box | null => {
    if (b < 0) return null
    const xs = blobs[b].map(X)
    const ys = blobs[b].map(Y)
    return toBox([Math.min(...xs), Math.min(...ys), Math.max(...xs) + 1, Math.max(...ys) + 1])
  }

  return parts.map((p, k) => {
    const l = labels[k]
    const gx = (p.point[1] / 1000) * W
    const gy = (p.point[0] / 1000) * H
    const labelBox = l.box ? toBox(l.box) : null
    const colour = l.colour ? l.rgb : null
    const panel = panelBoxOf(panelOf[k])
    if (l.colour) {
      // una zona colorata può essere spezzata dalle pieghe del cervello in tanti pezzetti: si uniscono
      // i pezzi a meno di 3 celle l'uno dall'altro, poi si tengono solo le celle davvero colorate
      const mineCells = new Uint8Array(W * H)
      for (let i = 0; i < W * H; i++) if (owner[i] === k) mineCells[i] = 1
      const grown = new Uint8Array(W * H)
      for (let i = 0; i < W * H; i++)
        if (mineCells[i])
          for (let dy = -3; dy <= 3; dy++)
            for (let dx = -3; dx <= 3; dx++) {
              const x = X(i) + dx
              const y = Y(i) + dy
              if (x >= 0 && y >= 0 && x < W && y < H) grown[y * W + x] = 1
            }
      const zones = components(W, H, (i) => grown[i] === 1)
        .map((c) => ({ all: c, cells: c.filter((i) => mineCells[i]) }))
        .filter((z) => z.cells.length > W * H * 0.0015)
      if (zones.length) {
        // nel disegno giusto, la zona più vicina al punto di Gemini (che lì di solito è indicativo),
        // ma una zona minuscola conta meno
        const score = (z: (typeof zones)[0]) => dist(z.cells, gx, gy) / Math.sqrt(z.cells.length / (W * H * 0.0015))
        const zone = zones.reduce((a, b) => (score(b) < score(a) ? b : a))
        const mid = middle(zone.all, W)
        return { at: at(nearestTo(zone.cells, X(mid), Y(mid))), how: 'colore' as const, colour, labelBox, panel }
      }
      return { at: null, how: null, colour, labelBox, panel }
    }
    // la linea nera solo per i solchi con la scritta grigia: quelli con la scritta colorata sono zone colorate
    const mine = lines.map((c) => c.filter((i) => inPanel(i, k))).filter((c) => c.length > 10)
    if (isLine(p) && mine.length) {
      const line = mine.reduce((a, b) => (dist(b, gx, gy) < dist(a, gx, gy) ? b : a))
      // il mezzo della linea: il suo pixel più vicino al baricentro
      const cx = line.reduce((s, c) => s + X(c), 0) / line.length
      const cy = line.reduce((s, c) => s + Y(c), 0) / line.length
      return { at: at(nearestTo(line, cx, cy)), how: 'linea' as const, colour, labelBox, panel }
    }
    return { at: null, how: null, colour, labelBox, panel }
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
  `<div class="dot" style="position:absolute; left:${point[1] / 10}%; top:${point[0] / 10}%; transform:translate(-50%,-50%); width:10px; height:10px; border-radius:50%; background:${colour}; border:2px solid #fff; box-shadow:0 0 0 1px ${colour}"></div>` +
  `<div class="num" style="position:absolute; left:${point[1] / 10}%; top:${point[0] / 10}%; font:700 13px system-ui; line-height:1; padding:1px 3px; border-radius:3px; background:rgba(255,255,255,.85); color:${colour}">${label}</div>`

/** Ogni numero accanto al suo punto, nella prima posizione libera da punti e altri numeri. */
function spreadNumbers(stage: HTMLElement) {
  const dots = [...stage.querySelectorAll<HTMLElement>('.dot')].map((d) => d.getBoundingClientRect())
  const placed: DOMRect[] = []
  const hits = (a: DOMRect, b: DOMRect) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom
  for (const num of stage.querySelectorAll<HTMLElement>('.num')) {
    const tries = [[7, -18], [7, 3], [-20, -18], [-20, 3], [-6, -24], [-6, 9], [14, -8], [-28, -8], [14, -30], [-28, -30], [14, 14], [-28, 14]]
    for (const [i, [dx, dy]] of tries.entries()) {
      num.style.transform = `translate(${dx}px,${dy}px)`
      const r = num.getBoundingClientRect()
      if (i === tries.length - 1 || ![...dots, ...placed].some((o) => hits(r, o))) break
    }
    placed.push(num.getBoundingClientRect())
  }
}

/** Dove sta il disegno scelto per la parte, a parole. */
const where = (b: Box | null) => {
  if (!b) return ''
  const x = (b[1] + b[3]) / 2
  return `, disegno ${x < 400 ? 'a sinistra' : x > 600 ? 'a destra' : 'al centro'}`
}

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
          (p, i) => `<li>${p.name} <small>(${p.how}${p.labelColor ? `, Gemini <span style="color:${p.labelColor}">■ ${p.labelColor}</span>` : ''}${snapped[i].colour ? `, misurato <span style="color:${snapped[i].colour}">■ ${snapped[i].colour}</span>` : ''}${where(snapped[i].panel)})</small><br>
            <span style="color:#e53935">rosso</span> ${buttons('model', `${id}-${i}`)}
            ${snapped[i].at ? `· <span style="color:#1e63d6">blu (${snapped[i].how})</span> ${buttons('colour', `${id}-${i}`)}` : '<small>· nessun aggancio</small>'}</li>`,
        )
        .join('')}</ol>
    </div>`
  section.appendChild(div)
  const stage = div.querySelector<HTMLElement>('.stage')!
  stage.querySelector('img')!.addEventListener('load', () => spreadNumbers(stage))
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
