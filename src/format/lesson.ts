// La Lezione così come la genera l'IA e come viene salvata: coordinate in unità di lavagna (16 × 9).
import type { FillColor, InkColor } from '../board/ops.ts'

/** Versione della forma di `Lesson`: va salvata nei File di lezione e aumentata a ogni modifica incompatibile. */
export const FORMAT_VERSION = 2

/** Dimensioni della lavagna in unità. */
export const BOARD_UNITS = { width: 16, height: 9 } as const

export const DRAWING_TYPES = [
  'text',
  'label',
  'box',
  'underline',
  'arrow',
  'brace',
  'axes',
  'ellipse',
  'rect',
  'curve',
  'shape',
  'figure',
  'part',
] as const
export type DrawingType = (typeof DRAWING_TYPES)[number]

export const TEXT_SIZES = { small: 26, medium: 32, large: 40, title: 46 } as const
export type TextSize = keyof typeof TEXT_SIZES

export interface UnitPoint {
  x: number
  y: number
}

/**
 * Un disegno di un Passo. Tutti i campi sono sempre presenti (lo richiede la modalità strict dei
 * servizi IA); quelli che non servono al tipo valgono 0, "", "none" o [].
 */
export interface Drawing {
  type: DrawingType
  /** Parola del parlato: il disegno parte quando il Tutor la pronuncia. */
  at: string
  id: string
  text: string
  size: TextSize
  x: number
  y: number
  x2: number
  y2: number
  w: number
  h: number
  color: InkColor
  fill: FillColor | 'none'
  target: string
  points: UnitPoint[]
}

export interface LessonStep {
  /** Titolo breve per il piano della lezione. */
  title: string
  /** Cosa dice il Tutor. */
  speech: string
  /** Il passo finisce con una domanda e il Tutor aspetta lo Studente. */
  endsWithQuestion: boolean
  /** Passo chiave: con il Metodo socratico, prima di mostrarlo il Tutor pone la Domanda socratica. */
  isKey: boolean
  socraticQuestion: string
  expectedAnswer: string
  hint: string
  drawings: Drawing[]
}

export interface Lesson {
  title: string
  steps: LessonStep[]
}
