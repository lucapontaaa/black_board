// Prompt e schemi delle richieste brevi: valutare una risposta socratica, preparare un Foglio volante.
import { LESSON_SCHEMA } from '../format/schema.ts'
import { SPOKEN_RULES, systemPrompt } from '../format/prompt.ts'

/** Riassunto della lezione da dare al modello come contesto. */
export interface LessonOutline {
  title: string
  steps: readonly { title: string; speech: string }[]
}

const outline = (lesson: LessonOutline) =>
  lesson.steps.map((s, i) => `${i + 1}. ${s.title}: ${s.speech}`).join('\n')

// --- valutazione della risposta socratica ---------------------------------------------------

export const EVALUATION_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['verdict', 'feedback', 'resumeFromStep'],
  properties: {
    verdict: { type: 'string', enum: ['correct', 'partial', 'wrong'] },
    feedback: { type: 'string', description: 'What the tutor says to the student: 1-3 short spoken sentences.' },
    resumeFromStep: {
      type: 'integer',
      description: 'Number of an EARLIER step to go back to if the answer shows the student did not understand it; 0 otherwise.',
    },
  },
} as const

export interface EvaluationInput {
  lesson: LessonOutline
  /** Indice (da 0) del Passo chiave. */
  stepIndex: number
  question: string
  expectedAnswer: string
  hint: string
  answer: string
  /** 1 per la prima risposta, 2 per la seconda. */
  attempt: number
  language: string
  /** Stile di insegnamento del Tutor. */
  tutorStyle?: string
}

export function evaluationPrompts(input: EvaluationInput) {
  const system = `You are a Socratic university tutor. The student is answering your question before you show the next step of the lesson.
Judge the answer against the expected answer, focusing on the concept, not on the exact words.
- "correct": the key idea is there. Confirm briefly and say what was right.
- "partial": part of the idea is there. Acknowledge the right part first, then point at what is missing.
- "wrong": the key idea is missing or wrong.
On a "partial" or "wrong" FIRST attempt, never give the solution: give the hint in your own words.
On a "partial" or "wrong" SECOND attempt, explain the solution clearly and kindly.
If the answer shows a misunderstanding of an earlier step of the lesson, set "resumeFromStep" to that step's number; otherwise 0.
Speak directly to the student, in ${input.language}, in at most three short sentences.
${input.tutorStyle ? `\nYOUR CHARACTER: ${input.tutorStyle}\n` : ''}${SPOKEN_RULES}`
  const prompt = `LESSON: ${input.lesson.title}
${outline(input.lesson)}

KEY STEP: ${input.stepIndex + 1}
QUESTION: ${input.question}
EXPECTED ANSWER: ${input.expectedAnswer}
HINT: ${input.hint}
ATTEMPT: ${input.attempt}
STUDENT'S ANSWER: ${input.answer}`
  return { system, prompt }
}

// --- lettura del materiale ------------------------------------------------------------------

export const MATERIAL_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['notes'],
  properties: {
    notes: { type: 'string', description: 'Detailed study notes extracted from the attached material.' },
  },
} as const

export interface MaterialInput {
  question: string
  language: string
  /** Quale parte del materiale è questo blocco, per esempio "slide.pdf, pagine 31–60 di 120". */
  part?: string
}

/** Un servizio legge PDF o foto e ne estrae appunti; un altro scrive poi la lezione. */
export function materialPrompts(input: MaterialInput) {
  const system = `You read study material (lecture slides, textbook pages, handwritten notes, photos of a whiteboard) for a tutor who will then explain it at a whiteboard.
Write detailed notes in ${input.language} with everything needed to teach the student's question from this material:
- the key facts, definitions, numbers, formulas (in plain text) and the order in which the material presents them;
- every relevant figure or diagram described precisely: its parts, their labels, where they are relative to each other, arrows and what they mean, axes and curve shapes;
- the material's own terminology, so the lesson matches the course.
Do not explain or add anything that is not in the material. Do not shorten useful details: the tutor will not see the files.${
    input.part
      ? `\nThis is ONE PART of a longer material (${input.part}): write the notes of this part only; the other parts are read separately and the notes are joined in order. With a question, still note briefly what this part contains even if it is not about the question.`
      : ''
  }`
  const prompt = `Student's question: ${input.question.trim() || '(none: cover the main content of the material)'}`
  return { system, prompt }
}

// --- Foglio volante ---------------------------------------------------------------------------

export const SIDE_SHEET_SCHEMA = {
  ...LESSON_SCHEMA,
  required: [...LESSON_SCHEMA.required, 'resumeFromStep'],
  properties: {
    ...LESSON_SCHEMA.properties,
    resumeFromStep: {
      type: 'integer',
      description: 'Number of the lesson step to resume from after the side sheet: the current one, or an earlier one if the problem starts there.',
    },
  },
} as const

export interface SideSheetInput {
  lesson: LessonOutline
  /** Indice (da 0) del passo che lo Studente non ha capito. */
  stepIndex: number
  /** Cosa non torna, con le parole dello Studente. */
  message: string
  language: string
  /** Stile di insegnamento del Tutor. */
  tutorStyle?: string
  /** Appunti del materiale dello Studente, se la lezione ne aveva. */
  material?: string
}

export function sideSheetPrompts(input: SideSheetInput) {
  const system = `${systemPrompt(input.language, input.tutorStyle)}

SIDE SHEET (this request is not a full lesson)
- The student did not understand a step of a lesson and told you why. Prepare a SIDE SHEET: a mini-lesson of 1 to 3 steps, drawn on a fresh small board, that explains the same point in a DIFFERENT way (another example, an analogy, a simpler diagram) and answers exactly the student's doubt.
- The density rules above are scaled down: 3 to 6 drawings per step, still with a real figure.
- No key steps ("isKey": false and empty socratic fields) and "endsWithQuestion": false.
- Set "resumeFromStep" to the number of the lesson step to resume from: the current step, or an earlier one if the doubt shows the problem starts there.`
  const prompt = `LESSON: ${input.lesson.title}
${outline(input.lesson)}

STEP NOT UNDERSTOOD: ${input.stepIndex + 1}
THE STUDENT SAYS: ${input.message}${input.material ? `\n\nNOTES FROM THE STUDENT'S MATERIAL (use its terminology):\n${input.material}` : ''}`
  return { system, prompt }
}

// --- Appunti del materiale: argomenti e condensazione -------------------------------------------

export const TOPICS_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['topics'],
  properties: {
    topics: {
      type: 'array',
      description: '5 to 12 topics, in the order of the material.',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['title', 'parts'],
        properties: {
          title: { type: 'string', description: 'Short topic title, in the language of the notes.' },
          parts: { type: 'array', items: { type: 'integer' }, description: 'Numbers of the PARTS that cover this topic.' },
        },
      },
    },
  },
} as const

export interface NotesInput {
  /** Appunti per parte, nell'ordine del materiale. */
  parts: readonly { label: string; notes: string }[]
  question: string
  language: string
}

const numbered = (parts: NotesInput['parts']) => parts.map((p, i) => `PART ${i + 1} (${p.label})\n${p.notes}`).join('\n\n')

/** Gli Argomenti di un materiale lungo, per lo Studente che non ha scritto una domanda. */
export function topicsPrompts(input: NotesInput) {
  const system = `You receive the study notes of a long course material, split into numbered parts.
List the 5 to 12 main topics a student could ask a whiteboard lesson about, in the order of the material, in ${input.language}.
Each topic must fit one lesson of 4 to 8 steps, and lists the numbers of the parts that cover it.`
  return { system, prompt: numbered(input.parts) }
}

export const CONDENSED_SCHEMA = MATERIAL_SCHEMA

/** Appunti troppo lunghi per la lezione: si condensano intorno alla domanda. */
export function condensePrompts(input: NotesInput) {
  const system = `You receive the study notes of a long course material, split into numbered parts, and the student's question.
Condense them into notes for ONE whiteboard lesson on the question, in ${input.language}: keep every fact, definition, number, formula and figure description the lesson needs, with the course terminology; drop what is not about the question.
Start each paragraph with the part it comes from, for example "(PART 3)".`
  const prompt = `Student's question: ${input.question.trim() || '(none: keep the main content)'}\n\n${numbered(input.parts)}`
  return { system, prompt }
}
