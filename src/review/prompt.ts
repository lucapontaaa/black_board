// Prompt del Ripasso (in inglese, come gli altri; la risposta è nella lingua della Lezione).
import type { LessonOutline } from '../ai/prompts.ts'

const outline = (lesson: LessonOutline) => lesson.steps.map((s, i) => `${i + 1}. ${s.title}: ${s.speech}`).join('\n')

export interface ReviewInput {
  lesson: LessonOutline
  question: string
  language: string
  /** Domande già fatte: con "Altre domande" il nuovo quiz le evita. */
  avoid?: readonly string[]
  /** Appunti del materiale dello Studente, se la lezione ne aveva. */
  material?: string
}

const QUIZ_RULES = `QUIZ
- Test understanding of THIS lesson, at university level: mechanisms, causes, comparisons, applications. Not trivia about wording.
- Cover all the steps; set "step" to the lesson step each question comes from.
- Multiple choice: exactly 4 options, one correct; wrong options must be plausible misconceptions; vary the position of the correct one.
- Flashcards: short front, short back (one sentence or a term).
- Open questions: they need a short explanation in the student's words.`

export function reviewPrompts(input: ReviewInput) {
  const system = `You prepare the review of a whiteboard lesson for a university student, in ${input.language}.

NOTES
- A summary of two or three sentences.
- One section per lesson step, in order, with its title and 2-5 short key points (facts, definitions, formulas in plain text). The student will see the final board of each step next to its section.
- The key terms with a one-sentence definition.

${QUIZ_RULES}`
  return { system, prompt: lessonPrompt(input) }
}

export function moreQuizPrompts(input: ReviewInput) {
  const system = `You prepare a NEW quiz on a whiteboard lesson for a university student, in ${input.language}.

${QUIZ_RULES}
- Do NOT repeat or rephrase the questions the student already answered (listed below): ask about other aspects or from another angle.`
  return { system, prompt: lessonPrompt(input) }
}

function lessonPrompt(input: ReviewInput): string {
  const avoid = input.avoid?.length ? `\n\nALREADY ASKED (do not repeat):\n${input.avoid.map((q) => `- ${q}`).join('\n')}` : ''
  return `STUDENT'S QUESTION: ${input.question || '(not given)'}
LESSON: ${input.lesson.title}
${outline(input.lesson)}${avoid}${input.material ? `\n\nNOTES FROM THE STUDENT'S MATERIAL (stay within it):\n${input.material}` : ''}`
}
