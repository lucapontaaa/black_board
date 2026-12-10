// Operazioni di disegno sulla Lavagna, in pixel su una superficie di 1600 × 900.
// Sono dati puri (serializzabili): il modulo Formato le produce, la Lavagna le disegna.

export const BOARD_WIDTH = 1600
export const BOARD_HEIGHT = 900

/** Colori del pennarello. */
export const INK = {
  black: '#1d1d1d',
  red: '#d6302b',
  blue: '#2a3fa8',
  green: '#2f8a3a',
  orange: '#e08a2c',
} as const

/** Colori delle campiture tratteggiate. */
export const FILL = {
  orange: '#eaa865',
  grey: '#9a9a9a',
  pink: '#e58c97',
  lightBlue: '#8fb5e8',
  green: '#9fd39a',
  yellow: '#f2d36b',
} as const

export type InkColor = keyof typeof INK
export type FillColor = keyof typeof FILL
export type Point = readonly [x: number, y: number]

/** Stampatello a mano o pennarello grosso (titoli). */
export type BoardFont = 'hand' | 'marker'

interface Inked {
  color: InkColor
}

/** Scritta con la linea di base in (x, y), rivelata lettera per lettera. */
export interface TextOp extends Inked {
  type: 'text'
  /** Nome con cui un riquadro o una sottolineatura la richiamano. */
  id?: string
  x: number
  y: number
  text: string
  size: number
  font: BoardFont
}

/** Riquadro o sottolineatura attorno a una scritta già disegnata. */
export interface HighlightOp extends Inked {
  type: 'box' | 'underline'
  target: string
}

export interface ArrowOp extends Inked {
  type: 'arrow'
  from: Point
  to: Point
}

export interface EllipseOp extends Inked {
  type: 'ellipse'
  cx: number
  cy: number
  w: number
  h: number
  fill?: FillColor
}

export interface RectOp extends Inked {
  type: 'rect'
  x: number
  y: number
  w: number
  h: number
  fill?: FillColor
}

/** Linea morbida tra i punti; chiusa diventa una forma (organo, cellula) e può avere campitura. */
export interface CurveOp extends Inked {
  type: 'curve'
  points: readonly Point[]
  closed?: boolean
  fill?: FillColor
}

/** Graffa verticale da y1 a y2, aperta a sinistra, con la punta verso destra. */
export interface BraceOp extends Inked {
  type: 'brace'
  x: number
  y1: number
  y2: number
}

/**
 * Schizzo di una Figura: tanti contorni spezzati tracciati con un tremolio leggero, così la forma
 * resta fedele alla fonte. `durationMs` limita il tempo totale del disegno.
 */
export interface SketchOp extends Inked {
  type: 'sketch'
  strokes: readonly { points: readonly Point[]; closed: boolean }[]
  fill?: FillColor
  /** Spessore del tratto in px. */
  width: number
  durationMs: number
}

export type BoardOp = TextOp | HighlightOp | ArrowOp | EllipseOp | RectOp | CurveOp | BraceOp | SketchOp

/** Ciò che il Player chiede a una Lavagna: il modulo Board la implementa sul DOM, i test con un finto. */
export interface BoardSurface {
  /** Disegna un'operazione; con `instant` compare subito, senza animazione. */
  draw(op: BoardOp, options?: { instant?: boolean }): void
  pause(): void
  resume(): void
  clear(): void
  /** Si risolve quando tutti i disegni in corso sono finiti. */
  settled(): Promise<void>
}
