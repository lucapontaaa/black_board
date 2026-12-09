// Geometria pura della Lavagna: nessun DOM, quindi testabile.
import type { Point } from './ops.ts'

export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

/** Velocità della mano che traccia, in px/ms, e limiti di durata di un tratto. */
const HAND_SPEED = 0.9
const MIN_STROKE_MS = 120
const MAX_STROKE_MS = 1400

/** Ms per scrivere una lettera. */
export const CHAR_MS = 45

/** Larghezza media di un carattere in stampatello, in proporzione alla dimensione del font. */
const CHAR_WIDTH = 0.62

export function strokeDuration(lengthPx: number): number {
  return Math.max(MIN_STROKE_MS, Math.min(MAX_STROKE_MS, lengthPx / HAND_SPEED))
}

/** Stima della larghezza di una scritta, prima che sia sulla lavagna. */
export function estimateTextWidth(text: string, size: number): number {
  return text.length * size * CHAR_WIDTH
}

/** Riquadro stimato di una scritta con la linea di base in (x, y). */
export function estimateTextBox(x: number, y: number, text: string, size: number): Rect {
  return { x, y: y - size * 0.8, w: estimateTextWidth(text, size), h: size }
}

/** I due estremi delle alette di una freccia che arriva in `to`. */
export function arrowHead(from: Point, to: Point, length = 18, spread = 2.6): [Point, Point] {
  const angle = Math.atan2(to[1] - from[1], to[0] - from[0])
  const wing = (a: number): Point => [to[0] + length * Math.cos(a), to[1] + length * Math.sin(a)]
  return [wing(angle + spread), wing(angle - spread)]
}

/** Path SVG di una graffa verticale da y1 a y2 in x, aperta a sinistra, con la punta a destra. */
export function bracePath(x: number, y1: number, y2: number, depth = 16): string {
  const top = Math.min(y1, y2)
  const bottom = Math.max(y1, y2)
  const mid = (top + bottom) / 2
  const curl = Math.min(22, (bottom - top) / 4)
  const w = depth
  return [
    `M ${x} ${top}`,
    `Q ${x + w} ${top} ${x + w} ${top + curl}`,
    `L ${x + w} ${mid - curl}`,
    `Q ${x + w} ${mid} ${x + 2 * w} ${mid}`,
    `Q ${x + w} ${mid} ${x + w} ${mid + curl}`,
    `L ${x + w} ${bottom - curl}`,
    `Q ${x + w} ${bottom} ${x} ${bottom}`,
  ].join(' ')
}

/** Punta della graffa, dove si scrive la sua etichetta. */
export function braceTip(x: number, y1: number, y2: number, depth = 16): Point {
  return [x + 2 * depth, (y1 + y2) / 2]
}

/** Riquadro disegnato attorno a un elemento, con un po' di margine. */
export function boxAround(box: Rect, padX = 14, padY = 8): Rect {
  return { x: box.x - padX, y: box.y - padY, w: box.w + 2 * padX, h: box.h + 2 * padY }
}

/** Sottolineatura leggermente inclinata, come fatta a mano. */
export function underlineFor(box: Rect): [Point, Point] {
  return [
    [box.x, box.y + box.h + 6],
    [box.x + box.w, box.y + box.h + 2],
  ]
}

/**
 * Punto da cui parte la freccia di un'etichetta: il lato della scritta più vicino al punto indicato.
 * (x, y) è la linea di base della scritta.
 */
export function labelArrowStart(x: number, y: number, text: string, size: number, target: Point): Point {
  const width = estimateTextWidth(text, size)
  const [tx, ty] = target
  if (tx > x + width) return [x + width + 10, y - size * 0.35]
  if (tx < x) return [x - 10, y - size * 0.35]
  if (ty < y) return [x + width / 2, y - size - 6]
  return [x + width / 2, y + 10]
}

/**
 * Path SVG di una curva morbida chiusa (Catmull-Rom → Bézier) che passa per tutti i punti,
 * senza spigolo nel punto di chiusura.
 */
export function closedSplinePath(points: readonly Point[]): string {
  const n = points.length
  if (n < 3) return ''
  const at = (i: number) => points[(i + n) % n]
  const f = (v: number) => Math.round(v * 10) / 10
  let d = `M ${f(at(0)[0])} ${f(at(0)[1])}`
  for (let i = 0; i < n; i++) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)]
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6]
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6]
    d += ` C ${f(c1[0])} ${f(c1[1])} ${f(c2[0])} ${f(c2[1])} ${f(p2[0])} ${f(p2[1])}`
  }
  return `${d} Z`
}

export function rectsOverlap(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
}
