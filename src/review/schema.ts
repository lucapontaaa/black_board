// Schemi JSON del Ripasso per i servizi IA (strict: additionalProperties false, tutti i campi richiesti).

const obj = (properties: Record<string, unknown>) =>
  ({ type: 'object', additionalProperties: false, required: Object.keys(properties), properties }) as const

const step = { type: 'integer', description: 'Number of the lesson step this comes from (1 = first step).' }
const strings = { type: 'array', items: { type: 'string' } }

export const NOTES_SCHEMA = obj({
  summary: { type: 'string', description: 'Two or three sentences: what the lesson explained.' },
  sections: {
    type: 'array',
    description: 'One section per lesson step, in order.',
    items: obj({ step, title: { type: 'string' }, points: { ...strings, description: '2-5 short key points.' } }),
  },
  terms: { type: 'array', description: 'The key terms with a one-sentence definition.', items: obj({ term: { type: 'string' }, definition: { type: 'string' } }) },
})

export const QUIZ_SCHEMA = obj({
  multipleChoice: {
    type: 'array',
    description: 'About 6 multiple-choice questions.',
    items: obj({
      step,
      question: { type: 'string' },
      options: { ...strings, description: 'Exactly 4 options, one correct, the others plausible.' },
      correct: { type: 'integer', description: 'Index (0-3) of the correct option.' },
      explanation: { type: 'string', description: 'One sentence: why the correct option is right.' },
    }),
  },
  flashcards: {
    type: 'array',
    description: 'About 10 flashcards.',
    items: obj({ step, front: { type: 'string', description: 'A question or a term.' }, back: { type: 'string', description: 'The short answer.' } }),
  },
  open: {
    type: 'array',
    description: 'Exactly 2 open questions that need reasoning, not recall.',
    items: obj({ step, question: { type: 'string' }, expectedAnswer: { type: 'string' } }),
  },
})

export const REVIEW_SCHEMA = obj({ notes: NOTES_SCHEMA, quiz: QUIZ_SCHEMA })
