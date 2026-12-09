// Dalla Lezione (unità di lavagna) alla lezione riproducibile: operazioni in pixel per la Lavagna,
// ciascuna ancorata a una posizione nel parlato. Intanto controlla la qualità e raccoglie avvisi.
import {
  estimateTextBox,
  labelArrowStart,
  braceTip,
  rectsOverlap,
  type Rect,
} from '../board/geometry.ts'
import { BOARD_HEIGHT, BOARD_WIDTH, type BoardOp, type Point } from '../board/ops.ts'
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

  const steps = lesson.steps.map((step, i): PlayableStep => {
    const warn = (message: string) => warnings.push({ step: i, message })
    const ops: AnchoredOp[] = []

    for (const d of step.drawings) {
      let anchor = findAnchor(step.speech, d.at)
      if (anchor === null) {
        warn(`"${d.at}" non è nel parlato: il disegno parte all'inizio del passo.`)
        anchor = 0
      }
      const add = (op: BoardOp) => ops.push({ anchor: anchor as number, op })
      for (const op of drawingToOps(d, { ids, placed, warn })) add(op)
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
    return { title: step.title, speech: step.speech, endsWithQuestion: step.endsWithQuestion, key, ops }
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
  warn: (message: string) => void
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
        const to: Point = [X(d.x2), Y(d.y2)]
        if (d.id) ctx.ids.add(d.id)
        return [
          { type: 'text', id: d.id || undefined, x, y, text, size, font: 'hand', color },
          { type: 'arrow', from: labelArrowStart(x, y, text, size, to), to, color },
        ]
      }
      case 'box':
      case 'underline':
        if (!ctx.ids.has(d.target)) {
          ctx.warn(`${d.type === 'box' ? 'Riquadro' : 'Sottolineatura'} su "${d.target}", che non esiste: saltato.`)
          return []
        }
        return [{ type: d.type, target: d.target, color }]
      case 'arrow':
        return [{ type: 'arrow', from: [X(d.x), Y(d.y)], to: [X(d.x2), Y(d.y2)], color }]
      case 'brace': {
        const [x, y1, y2] = [X(d.x), Y(d.y), Y(d.y2)]
        const ops: BoardOp[] = [{ type: 'brace', x, y1, y2, color }]
        if (text) {
          const [tx, ty] = braceTip(x, y1, y2)
          ops.push({ type: 'text', x: tx + 14, y: ty + size * 0.3, text, size, font: 'hand', color })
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
        return [{ type: 'ellipse', cx: X(d.x), cy: Y(d.y), w: d.w * PX_PER_UNIT, h: d.h * PX_PER_UNIT, fill, color }]
      case 'rect':
        return [{ type: 'rect', x: X(d.x), y: Y(d.y), w: d.w * PX_PER_UNIT, h: d.h * PX_PER_UNIT, fill, color }]
      case 'curve':
      case 'shape': {
        const closed = d.type === 'shape'
        if (d.points.length < (closed ? 3 : 2)) {
          ctx.warn(`${closed ? 'Forma' : 'Curva'} con troppi pochi punti: saltata.`)
          return []
        }
        const points = d.points.map((p): Point => [X(p.x), Y(p.y)])
        return [{ type: 'curve', points, closed, fill: closed ? fill : undefined, color }]
      }
    }
  })()

  if (outOfBounds) ctx.warn(`Un disegno (${d.type}) esce dalla lavagna: riportato dentro.`)
  return ops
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
