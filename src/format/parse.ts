// Lettura di una Lezione da JSON non fidato (risposta dell'IA, File di lezione importato).
// La struttura essenziale deve esserci; i campi secondari mancanti o sbagliati prendono un valore neutro.
import { FILL, INK } from '../board/ops.ts'
import { DRAWING_TYPES, TEXT_SIZES, type Drawing, type Lesson, type LessonStep, type UnitPoint } from './lesson.ts'

export class LessonFormatError extends Error {
  override name = 'LessonFormatError'
}

type Obj = Record<string, unknown>

const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v)
const str = (v: unknown, fallback = ''): string => (typeof v === 'string' ? v : fallback)
const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0)
const bool = (v: unknown): boolean => v === true
const oneOf = <T extends string>(v: unknown, allowed: readonly T[], fallback: T): T =>
  allowed.includes(v as T) ? (v as T) : fallback

const INK_COLORS = Object.keys(INK) as (keyof typeof INK)[]
const FILL_COLORS = ['none', ...Object.keys(FILL)] as Drawing['fill'][]
const SIZES = Object.keys(TEXT_SIZES) as Drawing['size'][]

/** Molti modelli racchiudono il JSON in un blocco ```json: lo tolgo prima di leggerlo. */
export function parseLessonText(text: string): Lesson {
  const trimmed = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')
  let data: unknown
  try {
    data = JSON.parse(trimmed)
  } catch {
    throw new LessonFormatError('La risposta non è JSON valido.')
  }
  return parseLesson(data)
}

export function parseLesson(data: unknown): Lesson {
  if (!isObj(data)) throw new LessonFormatError('La lezione non è un oggetto JSON.')
  if (!Array.isArray(data.steps) || data.steps.length === 0) throw new LessonFormatError('La lezione non ha passi.')
  return {
    title: str(data.title, 'Lezione'),
    steps: data.steps.map((s, i) => parseStep(s, i)),
  }
}

function parseStep(data: unknown, index: number): LessonStep {
  if (!isObj(data)) throw new LessonFormatError(`Il passo ${index + 1} non è un oggetto.`)
  const speech = str(data.speech).trim()
  if (!speech) throw new LessonFormatError(`Il passo ${index + 1} non ha parlato.`)
  const isKey = bool(data.isKey)
  return {
    title: str(data.title, `Passo ${index + 1}`),
    speech,
    endsWithQuestion: bool(data.endsWithQuestion),
    isKey,
    socraticQuestion: isKey ? str(data.socraticQuestion) : '',
    expectedAnswer: isKey ? str(data.expectedAnswer) : '',
    hint: isKey ? str(data.hint) : '',
    drawings: Array.isArray(data.drawings) ? data.drawings.filter(isObj).map(parseDrawing).filter((d) => d !== null) : [],
  }
}

function parseDrawing(d: Obj): Drawing | null {
  if (!DRAWING_TYPES.includes(d.type as Drawing['type'])) return null
  const points: UnitPoint[] = Array.isArray(d.points)
    ? d.points.filter(isObj).map((p) => ({ x: num(p.x), y: num(p.y) }))
    : []
  return {
    type: d.type as Drawing['type'],
    at: str(d.at),
    id: str(d.id),
    text: str(d.text),
    size: oneOf(d.size, SIZES, 'medium'),
    x: num(d.x),
    y: num(d.y),
    x2: num(d.x2),
    y2: num(d.y2),
    w: num(d.w),
    h: num(d.h),
    color: oneOf(d.color, INK_COLORS, 'black'),
    fill: oneOf(d.fill, FILL_COLORS, 'none'),
    target: str(d.target),
    points,
  }
}
