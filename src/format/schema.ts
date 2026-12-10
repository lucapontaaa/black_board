// Schema JSON della Lezione da dare ai servizi IA (output strutturato).
// Regole imposte dai servizi:
// - ogni oggetto ha additionalProperties: false e tutti i campi in `required` (strict);
// - niente minItems/maxItems su elenchi annidati: Gemini rifiuta lo schema ("too many states").
//   La densità la chiede il prompt e la controlla `toPlayable`.
import { FILL, INK } from '../board/ops.ts'
import { DRAWING_TYPES, TEXT_SIZES } from './lesson.ts'

const point = {
  type: 'object',
  additionalProperties: false,
  required: ['x', 'y'],
  properties: { x: { type: 'number' }, y: { type: 'number' } },
} as const

const drawing = {
  type: 'object',
  additionalProperties: false,
  required: ['type', 'at', 'id', 'text', 'size', 'x', 'y', 'x2', 'y2', 'w', 'h', 'color', 'fill', 'target', 'points'],
  properties: {
    type: {
      type: 'string',
      enum: DRAWING_TYPES,
      description:
        'text: writing at (x,y). label: writing at (x,y) plus an automatic arrow pointing at (x2,y2): use it to name the parts of a figure. ' +
        'box/underline: highlight a writing already on the board (target = its id). arrow: from (x,y) to (x2,y2). ' +
        'brace: vertical curly brace from (x,y) to (x,y2) grouping the lines on its left; "text" is written right of its tip. ' +
        'axes: cartesian axes with the origin at (x,y), length w to the right and h upwards; "text" = "X AXIS NAME|Y AXIS NAME". ' +
        'ellipse: centre (x,y), width w, height h. rect: corner (x,y), w, h. ' +
        'curve: smooth open line through the points (signals, paths). shape: closed outline through the points (organs, cells, structures). ' +
        'figure: a ready-made drawing from the FIGURE LIBRARY, "text" = its id, top-left corner at (x,y), width w (height follows its proportions), "id" = a name for it. ' +
        'part: highlights a part of a figure already on the board with a light fill, "target" = the part id.',
    },
    at: { type: 'string', description: 'A word copied EXACTLY from this step\'s "speech": the drawing starts when the tutor says it.' },
    id: { type: 'string', description: 'Short name if a box/underline will refer to it, otherwise "".' },
    text: {
      type: 'string',
      description: 'For text, label, brace and axes: in CAPITALS, short (max ~28 characters). For figure: the figure id from the library. Otherwise "".',
    },
    size: { type: 'string', enum: Object.keys(TEXT_SIZES) },
    x: { type: 'number' },
    y: { type: 'number' },
    x2: { type: 'number' },
    y2: { type: 'number' },
    w: { type: 'number' },
    h: { type: 'number' },
    color: { type: 'string', enum: Object.keys(INK) },
    fill: { type: 'string', enum: ['none', ...Object.keys(FILL)], description: 'Hatched fill for ellipse, rect, shape.' },
    target: {
      type: 'string',
      description:
        'For box/underline: the id of the writing to highlight. For part, and for a label naming a part of a figure: the part id ' +
        '(the arrow then points at the part by itself, x2/y2 are ignored). Otherwise "".',
    },
    points: { type: 'array', items: point, description: 'For curve and shape: 3 to 40 points. Otherwise [].' },
  },
} as const

const step = {
  type: 'object',
  additionalProperties: false,
  required: ['title', 'speech', 'endsWithQuestion', 'isKey', 'socraticQuestion', 'expectedAnswer', 'hint', 'drawings'],
  properties: {
    title: { type: 'string', description: 'Short step title for the lesson plan.' },
    speech: { type: 'string', description: 'What the tutor says in this step: 1-3 sentences, at most ~50 words, spoken language.' },
    endsWithQuestion: { type: 'boolean', description: 'true if the step ends with a question and the tutor waits for the student.' },
    isKey: { type: 'boolean', description: 'true for the 2-4 key steps the student should reason out before seeing them.' },
    socraticQuestion: { type: 'string', description: 'Key steps only: the question that leads the student to this step\'s content. Otherwise "".' },
    expectedAnswer: { type: 'string', description: 'Key steps only: the answer the student should reach, in one or two sentences. Otherwise "".' },
    hint: { type: 'string', description: 'Key steps only: a hint for a wrong first answer, without giving the solution away. Otherwise "".' },
    drawings: { type: 'array', items: drawing },
  },
} as const

export const LESSON_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['title', 'steps'],
  properties: {
    title: { type: 'string' },
    steps: { type: 'array', items: step },
  },
} as const
