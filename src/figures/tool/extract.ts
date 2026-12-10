// Estrazione dei contorni da un SVG nel browser: campiona ogni forma con getPointAtLength,
// porta i punti nelle coordinate della radice, li semplifica e li normalizza a larghezza 1000.
import { pointInPolygon, polygonArea, type FigureStroke } from '../figure.ts'

export interface ExtractOptions {
  /** Tolleranza della semplificazione, in unità del riquadro finale (larghezza 1000). */
  tolerance: number
  /** Contorni più corti di così (unità finali) si scartano: ombre, puntini, trattini. */
  minLength: number
  /** Selettori CSS da ignorare nella sorgente (testo, legende…). */
  ignore: string[]
}

export const FRAME_WIDTH = 1000

type Pt = [number, number]

/** Ramer–Douglas–Peucker. */
export function simplify(points: Pt[], tolerance: number): Pt[] {
  if (points.length < 3) return points
  const keep = new Uint8Array(points.length)
  keep[0] = keep[points.length - 1] = 1
  const stack: [number, number][] = [[0, points.length - 1]]
  while (stack.length) {
    const [a, b] = stack.pop()!
    const [ax, ay] = points[a]
    const [bx, by] = points[b]
    const len = Math.hypot(bx - ax, by - ay)
    let max = 0
    let index = -1
    for (let i = a + 1; i < b; i++) {
      const [px, py] = points[i]
      // con estremi coincidenti (contorno chiuso) conta la distanza dal punto, non dalla retta
      const d = len < 1e-9 ? Math.hypot(px - ax, py - ay) : Math.abs((bx - ax) * (ay - py) - (ax - px) * (by - ay)) / len
      if (d > max) [max, index] = [d, i]
    }
    if (max > tolerance && index > 0) {
      keep[index] = 1
      stack.push([a, index], [index, b])
    }
  }
  return points.filter((_, i) => keep[i])
}

const lengthOf = (pts: Pt[]) => pts.slice(1).reduce((sum, p, i) => sum + Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]), 0)

/** Contorni (in coordinate della radice) di tutte le forme visibili dell'SVG già inserito nel DOM. */
export function sampleShapes(root: SVGSVGElement, ignore: string[]): Pt[][] {
  const vb = root.viewBox.baseVal
  const size = vb && vb.width ? Math.hypot(vb.width, vb.height) : Math.hypot(root.getBBox().width, root.getBBox().height)
  const step = size / 900
  const rootInverse = root.getScreenCTM()!.inverse()
  const skip = ['defs', 'clipPath', 'mask', 'pattern', 'marker', 'symbol', 'text', ...ignore].join(',')
  const shapes: Pt[][] = []
  for (const el of root.querySelectorAll<SVGGeometryElement>('path, polygon, polyline, circle, ellipse, rect, line')) {
    if (el.closest(skip)) continue
    const style = getComputedStyle(el)
    if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) continue
    const total = el.getTotalLength()
    if (!(total > 0)) continue
    const m = rootInverse.multiply(el.getScreenCTM()!)
    const n = Math.min(4000, Math.max(8, Math.ceil(total / step)))
    let current: Pt[] = []
    let last: Pt | null = null
    for (let i = 0; i <= n; i++) {
      const p = el.getPointAtLength((total * i) / n).matrixTransform(m)
      const pt: Pt = [p.x, p.y]
      // un salto lungo è l'inizio di un nuovo sotto-percorso (M dentro lo stesso path)
      if (last && Math.hypot(pt[0] - last[0], pt[1] - last[1]) > step * 6 * Math.max(1, total / step / n)) {
        if (current.length > 1) shapes.push(current)
        current = []
      }
      current.push(pt)
      last = pt
    }
    if (current.length > 1) shapes.push(current)
  }
  return shapes
}

/** Dai contorni grezzi ai tratti della Figura: normalizzati, semplificati, senza doppioni, dal più grande. */
export function toStrokes(shapes: Pt[][], options: ExtractOptions): { strokes: FigureStroke[]; width: number; height: number } {
  const all = shapes.flat()
  const minX = Math.min(...all.map((p) => p[0]))
  const minY = Math.min(...all.map((p) => p[1]))
  const maxX = Math.max(...all.map((p) => p[0]))
  const maxY = Math.max(...all.map((p) => p[1]))
  const scale = FRAME_WIDTH / (maxX - minX)
  const height = Math.round((maxY - minY) * scale)
  const seen: string[] = []
  const strokes: (FigureStroke & { size: number })[] = []
  for (const shape of shapes) {
    const pts = shape.map(([x, y]): Pt => [(x - minX) * scale, (y - minY) * scale])
    if (lengthOf(pts) < options.minLength) continue
    const first = pts[0]
    const last = pts[pts.length - 1]
    const closed = Math.hypot(first[0] - last[0], first[1] - last[1]) < Math.max(4, lengthOf(pts) * 0.02)
    let simple = simplify(pts, options.tolerance)
    if (closed && simple.length > 3) simple = simple.slice(0, -1)
    if (simple.length < 2) continue
    const flat = simple.flatMap(([x, y]) => [Math.round(x), Math.round(y)])
    // la stessa forma disegnata due volte (riempimento e contorno) si tiene una volta sola
    const xs = flat.filter((_, i) => i % 2 === 0)
    const ys = flat.filter((_, i) => i % 2 === 1)
    const key = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)].map((v) => Math.round(v / 6)).join(',')
    if (seen.includes(key)) continue
    seen.push(key)
    const size = (Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys))
    strokes.push({ points: flat, closed, size })
  }
  strokes.sort((a, b) => b.size - a.size)
  return { strokes: strokes.map(({ points, closed }) => ({ points, closed })), width: FRAME_WIDTH, height }
}

/** La regione di una Parte: il contorno chiuso più piccolo che contiene la sua ancora. */
export function regionFor(strokes: readonly FigureStroke[], anchor: Pt): number[] | null {
  let best: number[] | null = null
  let bestArea = Infinity
  for (const s of strokes) {
    if (!s.closed || s.points.length < 6) continue
    if (!pointInPolygon(anchor[0], anchor[1], s.points)) continue
    const area = polygonArea(s.points)
    if (area < bestArea) [best, bestArea] = [s.points, area]
  }
  return best
}
