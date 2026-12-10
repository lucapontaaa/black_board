// Dalla Lezione (unità di lavagna) alla lezione riproducibile: operazioni in pixel per la Lavagna,
// ciascuna ancorata a una posizione nel parlato. Intanto controlla la qualità e raccoglie avvisi.
import {
  estimateTextBox,
  estimateTextWidth,
  labelArrowStart,
  braceTip,
  rectsOverlap,
  type Rect,
} from '../board/geometry.ts'
import { BOARD_HEIGHT, BOARD_WIDTH, type BoardOp, type Point } from '../board/ops.ts'
import { figureById, findPart, type Figure, type FigurePart } from '../figures/index.ts'
import { BOARD_UNITS, TEXT_SIZES, type Drawing, type Lesson } from './lesson.ts'

const PX_PER_UNIT = BOARD_WIDTH / BOARD_UNITS.width

/** Soglie di qualità chieste dal prompt: sotto queste la pagina avvisa. */
export const DENSITY = {
  minSteps: 5,
  minStepDrawings: 3,
  minTotalDrawings: 22,
  minKeySteps: 2,
  maxKeySteps: 4,
} as const

export interface AnchoredOp {
  /** Indice del carattere del parlato da cui il disegno parte. */
  anchor: number
  op: BoardOp
}

export interface KeyStepInfo {
  question: string
  expectedAnswer: string
  hint: string
}

export interface PlayableStep {
  title: string
  speech: string
  endsWithQuestion: boolean
  /** Presente solo nei Passi chiave. */
  key: KeyStepInfo | null
  ops: AnchoredOp[]
  /** Id delle Figure della Libreria disegnate in questo passo, per l'attribuzione. */
  figures: string[]
}

export interface PlayableLesson {
  title: string
  steps: PlayableStep[]
}

export interface FormatWarning {
  /** Indice del passo (da 0), o null per gli avvisi sull'intera lezione. */
  step: number | null
  message: string
}

const normalize = (s: string) => s.toLocaleLowerCase().replace(/[^\p{L}\p{N}+−-]/gu, '')

/**
 * Posizione della parola `at` nel parlato: prima la corrispondenza esatta, poi la parola uguale
 * a meno di maiuscole e punteggiatura (l'IA a volte non copia la virgola attaccata).
 */
export function findAnchor(speech: string, at: string): number | null {
  if (!at.trim()) return null
  const exact = speech.indexOf(at)
  if (exact >= 0) return exact
  const wanted = normalize(at)
  if (!wanted) return null
  for (const match of speech.matchAll(/\S+/g)) {
    if (normalize(match[0]) === wanted) return match.index
  }
  return null
}

export function toPlayable(lesson: Lesson): { lesson: PlayableLesson; warnings: FormatWarning[] } {
  const warnings: FormatWarning[] = []
  const ids = new Set<string>() // la lavagna non si cancella: un id resta valido nei passi successivi
  const placed: Rect[] = [] // scritte già sulla lavagna, per evitare sovrapposizioni
  const figures = new Map<string, PlacedFigure>() // Figure sulla lavagna, per nome dell'istanza

  const steps = lesson.steps.map((step, i): PlayableStep => {
    const warn = (message: string) => warnings.push({ step: i, message })
    const ops: AnchoredOp[] = []
    const stepFigures: string[] = []

    for (const d of step.drawings) {
      let anchor = findAnchor(step.speech, d.at)
      if (anchor === null) {
        warn(`"${d.at}" non è nel parlato: il disegno parte all'inizio del passo.`)
        anchor = 0
      }
      const add = (op: BoardOp) => ops.push({ anchor: anchor as number, op })
      for (const op of drawingToOps(d, { ids, placed, figures, stepFigures, warn })) add(op)
    }

    if (step.drawings.length < DENSITY.minStepDrawings) {
      warn(`Solo ${step.drawings.length} disegni (ne servono almeno ${DENSITY.minStepDrawings}).`)
    }
    ops.sort((a, b) => a.anchor - b.anchor)

    let key: KeyStepInfo | null = null
    if (step.isKey) {
      if (step.socraticQuestion.trim()) {
        key = { question: step.socraticQuestion, expectedAnswer: step.expectedAnswer, hint: step.hint }
      } else warn('È un passo chiave ma non ha la domanda socratica.')
    }
    const figureIds = [...new Set(stepFigures)]
    return { title: step.title, speech: step.speech, endsWithQuestion: step.endsWithQuestion, key, ops, figures: figureIds }
  })

  const lessonWarn = (message: string) => warnings.push({ step: null, message })
  const total = lesson.steps.reduce((n, s) => n + s.drawings.length, 0)
  const keySteps = steps.filter((s) => s.key).length
  if (lesson.steps.length < DENSITY.minSteps) lessonWarn(`Solo ${lesson.steps.length} passi (ne servono almeno ${DENSITY.minSteps}).`)
  if (total < DENSITY.minTotalDrawings) lessonWarn(`Lavagna povera: ${total} disegni in tutto (ne servono almeno ${DENSITY.minTotalDrawings}).`)
  if (keySteps < DENSITY.minKeySteps || keySteps > DENSITY.maxKeySteps) {
    lessonWarn(`${keySteps} passi chiave (ne servono da ${DENSITY.minKeySteps} a ${DENSITY.maxKeySteps}).`)
  }
  return { lesson: { title: lesson.title, steps }, warnings }
}

interface Context {
  ids: Set<string>
  placed: Rect[]
  figures: Map<string, PlacedFigure>
  stepFigures: string[]
  warn: (message: string) => void
}

/** Una Figura sulla lavagna: dove sta e quanto è grande (px per unità della Figura). */
interface PlacedFigure {
  figure: Figure
  x: number
  y: number
  scale: number
  /** Il rettangolo occupato sulla lavagna, in px. */
  box: Rect
}

const inside = (box: Rect, [x, y]: Point) => x >= box.x && x <= box.x + box.w && y >= box.y && y <= box.y + box.h

/** La Figura sotto un punto della lavagna, se c'è. */
const figureAt = (ctx: Context, point: Point) => [...ctx.figures.values()].find((f) => inside(f.box, point))

/** Durata del disegno di una Figura intera e tratto del pennarello. */
export const FIGURE_DRAW = { durationMs: 5000, width: 2.6, defaultWidthUnits: 7 } as const

const toBoard = (f: PlacedFigure, [x, y]: readonly [number, number]): Point => [f.x + x * f.scale, f.y + y * f.scale]

const pairs = (flat: readonly number[]): [number, number][] => {
  const out: [number, number][] = []
  for (let i = 0; i + 1 < flat.length; i += 2) out.push([flat[i], flat[i + 1]])
  return out
}

/**
 * La Parte chiamata `target`: "parte" nell'ultima Figura che la contiene, oppure "istanza.parte"
 * per scegliere la Figura quando sulla lavagna ce n'è più d'una.
 */
function resolvePart(target: string, ctx: Context): { placed: PlacedFigure; part: FigurePart } | null {
  const dot = target.indexOf('.')
  if (dot > 0) {
    const placed = ctx.figures.get(target.slice(0, dot).trim())
    const part = placed && findPart(placed.figure, target.slice(dot + 1))
    if (placed && part) return { placed, part }
  }
  for (const placed of [...ctx.figures.values()].reverse()) {
    const part = findPart(placed.figure, target)
    if (part) return { placed, part }
  }
  return null
}

function drawingToOps(d: Drawing, ctx: Context): BoardOp[] {
  let outOfBounds = false
  const px = (v: number, max: number) => {
    if (v < 0 || v > max) outOfBounds = true
    return Math.min(max, Math.max(0, v)) * PX_PER_UNIT
  }
  const X = (v: number) => px(v, BOARD_UNITS.width)
  const Y = (v: number) => px(v, BOARD_UNITS.height)
  const color = d.color
  const fill = d.fill === 'none' ? undefined : d.fill
  const size = TEXT_SIZES[d.size]
  const text = d.text.toLocaleUpperCase()

  const ops = ((): BoardOp[] => {
    switch (d.type) {
      case 'text': {
        if (!text) return []
        const y = placeText(X(d.x), Y(d.y), text, size, ctx)
        if (d.id) ctx.ids.add(d.id)
        const font = d.size === 'title' ? 'marker' : 'hand'
        return [{ type: 'text', id: d.id || undefined, x: X(d.x), y, text, size, font, color }]
      }
      case 'label': {
        if (!text) return []
        const x = X(d.x)
        const y = placeText(x, Y(d.y), text, size, ctx)
        let to: Point | null = [X(d.x2), Y(d.y2)]
        // una Parte di una Figura: la freccia la punta il sito, non l'IA. Senza "target" si prova il testo.
        const found = d.target.trim() ? resolvePart(d.target, ctx) : ctx.figures.size > 0 ? resolvePart(d.text, ctx) : null
        if (found) to = toBoard(found.placed, found.part.anchor)
        else {
          if (d.target.trim()) ctx.warn(`Etichetta "${text}": la parte "${d.target}" non c'è in nessuna figura sulla lavagna.`)
          if (figureAt(ctx, to)) {
            // l'IA non vede la figura: una freccia tirata a occhio punterebbe nel posto sbagliato
            ctx.warn(`Etichetta "${text}": la freccia puntava a caso dentro una figura, tolta.`)
            to = null
          }
        }
        if (d.id) ctx.ids.add(d.id)
        const label: BoardOp = { type: 'text', id: d.id || undefined, x, y, text, size, font: 'hand', color }
        return to ? [label, { type: 'arrow', from: labelArrowStart(x, y, text, size, to), to, color }] : [label]
      }
      case 'box':
      case 'underline':
        if (!ctx.ids.has(d.target)) {
          ctx.warn(`${d.type === 'box' ? 'Riquadro' : 'Sottolineatura'} su "${d.target}", che non esiste: saltato.`)
          return []
        }
        return [{ type: d.type, target: d.target, color }]
      case 'arrow': {
        const to: Point = [X(d.x2), Y(d.y2)]
        if (figureAt(ctx, to)) return dropOnFigure('Freccia', ctx)
        return [{ type: 'arrow', from: [X(d.x), Y(d.y)], to, color }]
      }
      case 'brace': {
        const [x, y1, y2] = [X(d.x), Y(d.y), Y(d.y2)]
        const ops: BoardOp[] = [{ type: 'brace', x, y1, y2, color }]
        if (text) {
          // la scritta va dopo la punta; se lì copre altro, prima della graffa
          const [tx, ty] = braceTip(x, y1, y2)
          const baseline = ty + size * 0.3
          const left = x - 14 - estimateTextWidth(text, size)
          const spot = [tx + 14, left].find((cx) => cx >= 0 && !ctx.placed.some((r) => rectsOverlap(r, estimateTextBox(cx, baseline, text, size))))
          const tx2 = spot ?? tx + 14
          const ty2 = spot === undefined ? placeText(tx2, baseline, text, size, ctx) : (ctx.placed.push(estimateTextBox(tx2, baseline, text, size)), baseline)
          ops.push({ type: 'text', x: tx2, y: ty2, text, size, font: 'hand', color })
        }
        return ops
      }
      case 'axes': {
        const [ox, oy] = [X(d.x), Y(d.y)]
        const [w, h] = [d.w * PX_PER_UNIT, d.h * PX_PER_UNIT]
        const [xName = '', yName = ''] = text.split('|').map((s) => s.trim())
        const ops: BoardOp[] = [
          { type: 'arrow', from: [ox, oy], to: [ox + w, oy], color },
          { type: 'arrow', from: [ox, oy], to: [ox, oy - h], color },
        ]
        const axisSize = TEXT_SIZES.small
        if (xName) ops.push({ type: 'text', x: ox + w - xName.length * axisSize * 0.62, y: oy + 34, text: xName, size: axisSize, font: 'hand', color })
        if (yName) ops.push({ type: 'text', x: ox + 12, y: oy - h + 8, text: yName, size: axisSize, font: 'hand', color })
        return ops
      }
      case 'ellipse':
        if (figureAt(ctx, [X(d.x), Y(d.y)])) return dropOnFigure('Ellisse', ctx)
        return [{ type: 'ellipse', cx: X(d.x), cy: Y(d.y), w: d.w * PX_PER_UNIT, h: d.h * PX_PER_UNIT, fill, color }]
      case 'rect': {
        const [w, h] = [d.w * PX_PER_UNIT, d.h * PX_PER_UNIT]
        if (figureAt(ctx, [X(d.x) + w / 2, Y(d.y) + h / 2])) return dropOnFigure('Rettangolo', ctx)
        return [{ type: 'rect', x: X(d.x), y: Y(d.y), w, h, fill, color }]
      }
      case 'curve':
      case 'shape': {
        const closed = d.type === 'shape'
        if (d.points.length < (closed ? 3 : 2)) {
          ctx.warn(`${closed ? 'Forma' : 'Curva'} con troppi pochi punti: saltata.`)
          return []
        }
        const points = d.points.map((p): Point => [X(p.x), Y(p.y)])
        // una linea che attraversa la figura conta come disegnata sopra: basta il punto medio
        const middle = points[Math.floor(points.length / 2)]
        const center: Point = [points.reduce((s, p) => s + p[0], 0) / points.length, points.reduce((s, p) => s + p[1], 0) / points.length]
        if (figureAt(ctx, center) || figureAt(ctx, middle)) return dropOnFigure(closed ? 'Forma' : 'Curva', ctx)
        return [{ type: 'curve', points, closed, fill: closed ? fill : undefined, color }]
      }
      case 'figure': {
        const figure = figureById(d.text)
        if (!figure) {
          ctx.warn(`La figura "${d.text}" non è nella Libreria: saltata.`)
          return []
        }
        // larghezza in unità, ridotta se la Figura non entra nella lavagna
        const maxW = BOARD_UNITS.width - 0.2
        const maxH = BOARD_UNITS.height - 0.2
        let w = d.w > 0 ? d.w : FIGURE_DRAW.defaultWidthUnits
        w = Math.min(w, maxW, (maxH * figure.width) / figure.height)
        const h = (w * figure.height) / figure.width
        const x = Math.min(Math.max(d.x, 0.1), BOARD_UNITS.width - 0.1 - w)
        const y = Math.min(Math.max(d.y, 0.1), BOARD_UNITS.height - 0.1 - h)
        if (Math.abs(x - d.x) > 0.05 || Math.abs(y - d.y) > 0.05 || w < (d.w > 0 ? d.w : FIGURE_DRAW.defaultWidthUnits)) {
          ctx.warn(`La figura "${figure.id}" usciva dalla lavagna: riportata dentro.`)
        }
        const box: Rect = { x: x * PX_PER_UNIT, y: y * PX_PER_UNIT, w: w * PX_PER_UNIT, h: h * PX_PER_UNIT }
        const placedFigure: PlacedFigure = { figure, x: box.x, y: box.y, scale: box.w / figure.width, box }
        ctx.figures.set(d.id.trim() || figure.id, placedFigure)
        ctx.placed.push(box) // le scritte non ci vanno sopra
        ctx.stepFigures.push(figure.id)
        const strokes = figure.strokes.map((s) => ({ points: pairs(s.points).map((p) => toBoard(placedFigure, p)), closed: s.closed }))
        return [{ type: 'sketch', strokes, width: FIGURE_DRAW.width, durationMs: FIGURE_DRAW.durationMs, color }]
      }
      case 'part': {
        const found = resolvePart(d.target || d.text, ctx)
        if (!found) {
          ctx.warn(`La parte "${d.target || d.text}" non c'è in nessuna figura sulla lavagna: saltata.`)
          return []
        }
        const { placed: where, part } = found
        const partFill = fill ?? 'yellow'
        if (part.region) {
          const points = pairs(part.region).map((p) => toBoard(where, p))
          return [{ type: 'sketch', strokes: [{ points, closed: true }], fill: partFill, width: FIGURE_DRAW.width, durationMs: 900, color }]
        }
        const [cx, cy] = toBoard(where, part.anchor)
        const side = (d.w > 0 ? d.w : 0.9) * PX_PER_UNIT
        return [{ type: 'ellipse', cx, cy, w: side, h: (d.h > 0 ? d.h : 0.9) * PX_PER_UNIT, fill: partFill, color }]
      }
    }
  })()

  if (outOfBounds) ctx.warn(`Un disegno (${d.type}) esce dalla lavagna: riportato dentro.`)
  return ops
}

/** Un disegno a mano libera sopra una Figura: l'IA non vede dove stanno le cose, quindi si toglie. */
function dropOnFigure(what: string, ctx: Context): BoardOp[] {
  ctx.warn(`${what} disegnata sopra una figura della Libreria: tolta (si usano solo le parti della figura).`)
  return []
}

/**
 * Sistema una scritta senza coprirne altre: se si sovrappone, la sposta di una riga in basso o in alto
 * (fino a tre righe). Restituisce la y della linea di base.
 */
function placeText(x: number, y: number, text: string, size: number, ctx: Context): number {
  const step = size * 1.15
  for (const dy of [0, 1, -1, 2, -2, 3, -3].map((k) => k * step)) {
    const candidate = estimateTextBox(x, y + dy, text, size)
    const inside = candidate.y >= 0 && candidate.y + candidate.h <= BOARD_HEIGHT + size * 0.3
    if (!inside) continue
    if (!ctx.placed.some((r) => rectsOverlap(r, candidate))) {
      ctx.placed.push(candidate)
      if (dy !== 0) ctx.warn(`"${text}" copriva un'altra scritta: spostata.`)
      return y + dy
    }
  }
  ctx.placed.push(estimateTextBox(x, y, text, size))
  ctx.warn(`"${text}" si sovrappone a un'altra scritta.`)
  return y
}
