import { describe, expect, it } from 'vitest'
import { FILL, INK } from '../board/ops.ts'
import { estimateTextBox, rectsOverlap } from '../board/geometry.ts'
import { figureById } from '../figures/index.ts'
import {
  DRAWING_TYPES,
  LESSON_SCHEMA,
  LessonFormatError,
  SAMPLE_LESSON,
  TEXT_SIZES,
  findAnchor,
  parseLesson,
  parseLessonText,
  systemPrompt,
  toPlayable,
  type Drawing,
  type Lesson,
  type LessonStep,
} from './index.ts'

// --- aiuti -----------------------------------------------------------------------------
const drawing = (fields: Partial<Drawing>): Drawing => ({
  type: 'text', at: 'Ciao', id: '', text: 'X', size: 'medium', x: 1, y: 1, x2: 0, y2: 0, w: 0, h: 0,
  color: 'black', fill: 'none', target: '', points: [], ...fields,
})
const step = (fields: Partial<LessonStep>): LessonStep => ({
  title: 'Passo', speech: 'Ciao a tutti.', endsWithQuestion: false, isKey: false,
  socraticQuestion: '', expectedAnswer: '', hint: '', drawings: [], ...fields,
})
const lesson = (...steps: LessonStep[]): Lesson => ({ title: 'Prova', steps })
const messages = (l: Lesson) => toPlayable(l).warnings.map((w) => w.message)

type SchemaNode = { [k: string]: unknown }
function* objectsIn(node: unknown): Generator<SchemaNode> {
  if (typeof node !== 'object' || node === null) return
  const obj = node as SchemaNode
  if (obj.type === 'object') yield obj
  for (const value of Object.values(obj)) yield* objectsIn(value)
}

// --- schema ------------------------------------------------------------------------------
describe('schema per i servizi IA', () => {
  it('è compatibile con la modalità strict: ogni oggetto chiuso e con tutti i campi obbligatori', () => {
    const objects = [...objectsIn(LESSON_SCHEMA)]
    expect(objects.length).toBe(4)
    for (const o of objects) {
      expect(o.additionalProperties).toBe(false)
      expect([...(o.required as string[])].sort()).toEqual(Object.keys(o.properties as object).sort())
    }
  })

  it('non usa minItems/maxItems, che Gemini rifiuta', () => {
    const json = JSON.stringify(LESSON_SCHEMA)
    expect(json).not.toContain('minItems')
    expect(json).not.toContain('maxItems')
  })

  it('elenca gli stessi tipi, colori e dimensioni del codice', () => {
    const d = LESSON_SCHEMA.properties.steps.items.properties.drawings.items.properties
    expect(d.type.enum).toEqual(DRAWING_TYPES)
    expect(d.color.enum).toEqual(Object.keys(INK))
    expect(d.fill.enum).toEqual(['none', ...Object.keys(FILL)])
    expect(d.size.enum).toEqual(Object.keys(TEXT_SIZES))
  })
})

// --- prompt ------------------------------------------------------------------------------
describe('prompt di sistema', () => {
  it('chiede la lingua scelta e i passi chiave', () => {
    const prompt = systemPrompt('English')
    expect(prompt).toContain('Language of the speech and of everything written on the board: English.')
    expect(prompt).toContain('isKey')
  })

  it("contiene una lezione d'esempio valida, con le ancore tutte nel parlato", () => {
    const json = systemPrompt('italiano').split('in your answer they must all be present):\n')[1].split('\n\nSPOKEN LANGUAGE')[0]
    const example = parseLesson(JSON.parse(json))
    expect(example.steps).toHaveLength(3)
    expect(example.steps.filter((s) => s.isKey)).toHaveLength(1)
    const anchorWarnings = toPlayable(example).warnings.filter((w) => w.message.includes('non è nel parlato'))
    expect(anchorWarnings).toEqual([])
  })
})

// --- lettura ------------------------------------------------------------------------------
describe('lettura del JSON', () => {
  it('rifiuta ciò che non è una lezione', () => {
    expect(() => parseLesson(null)).toThrow(LessonFormatError)
    expect(() => parseLesson({ title: 'x', steps: [] })).toThrow('non ha passi')
    expect(() => parseLesson({ steps: [{ title: 'a' }] })).toThrow('Il passo 1 non ha parlato')
    expect(() => parseLessonText('non è json')).toThrow('non è JSON valido')
  })

  it('toglie il blocco ```json che alcuni modelli aggiungono', () => {
    const text = '```json\n{"title":"T","steps":[{"speech":"Ciao."}]}\n```'
    expect(parseLessonText(text).steps[0].speech).toBe('Ciao.')
  })

  it('completa i campi mancanti e scarta i disegni di tipo sconosciuto', () => {
    const l = parseLesson({
      steps: [{ speech: 'Ciao.', drawings: [{ type: 'text', at: 'Ciao.', text: 'A', color: 'viola' }, { type: 'stella' }] }],
    })
    expect(l.title).toBe('Lezione')
    expect(l.steps[0].title).toBe('Passo 1')
    expect(l.steps[0].drawings).toHaveLength(1)
    expect(l.steps[0].drawings[0]).toMatchObject({ color: 'black', size: 'medium', fill: 'none', points: [] })
  })

  it('tiene i campi socratici solo nei passi chiave', () => {
    const l = parseLesson({
      steps: [
        { speech: 'A.', isKey: false, socraticQuestion: 'Q?', hint: 'H' },
        { speech: 'B.', isKey: true, socraticQuestion: 'Q?', expectedAnswer: 'R', hint: 'H' },
      ],
    })
    expect(l.steps[0]).toMatchObject({ socraticQuestion: '', hint: '' })
    expect(l.steps[1]).toMatchObject({ socraticQuestion: 'Q?', expectedAnswer: 'R', hint: 'H' })
  })
})

// --- ancore -------------------------------------------------------------------------------
describe('ancore nel parlato', () => {
  const speech = "Il sodio entra, poi il potassio esce: è l'iperpolarizzazione."

  it('trova la parola esatta', () => {
    expect(findAnchor(speech, 'entra,')).toBe(speech.indexOf('entra,'))
  })

  it('tollera maiuscole e punteggiatura diverse', () => {
    expect(findAnchor(speech, 'Entra')).toBe(speech.indexOf('entra'))
    expect(findAnchor(speech, 'esce')).toBe(speech.indexOf('esce'))
  })

  it('restituisce null per una parola assente o vuota', () => {
    expect(findAnchor(speech, 'calcio')).toBeNull()
    expect(findAnchor(speech, ' ')).toBeNull()
  })
})

// --- conversione -----------------------------------------------------------------------------
describe("lezione d'esempio", () => {
  const { lesson: playable, warnings } = toPlayable(SAMPLE_LESSON)

  it('rispetta tutte le soglie di qualità', () => {
    expect(warnings).toEqual([])
  })

  it('ha i passi chiave con domanda, risposta attesa e indizio', () => {
    const keys = playable.steps.filter((s) => s.key)
    expect(keys).toHaveLength(2)
    for (const s of keys) expect(s.key).toEqual({ question: expect.any(String), expectedAnswer: expect.any(String), hint: expect.any(String) })
    expect(playable.steps.at(-1)?.endsWithQuestion).toBe(true)
  })

  it('ordina i disegni di ogni passo secondo il parlato', () => {
    for (const s of playable.steps) {
      const anchors = s.ops.map((o) => o.anchor)
      expect(anchors).toEqual([...anchors].sort((a, b) => a - b))
    }
  })
})

describe('conversione in disegni', () => {
  const convert = (d: Partial<Drawing>, speech = 'Ciao a tutti.') =>
    toPlayable(lesson(step({ speech, drawings: [drawing(d)] })))

  it('converte le unità in pixel (1 unità = 100 px)', () => {
    const op = convert({ type: 'rect', x: 2, y: 3, w: 1.5, h: 0.5, fill: 'yellow' }).lesson.steps[0].ops[0].op
    expect(op).toEqual({ type: 'rect', x: 200, y: 300, w: 150, h: 50, fill: 'yellow', color: 'black' })
  })

  it('un titolo usa il pennarello grosso e il testo va in maiuscolo', () => {
    const op = convert({ type: 'text', text: 'neurone', size: 'title' }).lesson.steps[0].ops[0].op
    expect(op).toMatchObject({ type: 'text', text: 'NEURONE', font: 'marker', size: 46 })
  })

  it("un'etichetta diventa scritta più freccia verso il punto indicato", () => {
    const ops = convert({ type: 'label', text: 'SOMA', x: 2, y: 2, x2: 8, y2: 5 }).lesson.steps[0].ops.map((o) => o.op)
    expect(ops.map((o) => o.type)).toEqual(['text', 'arrow'])
    expect(ops[1]).toMatchObject({ to: [800, 500] })
  })

  it('una graffa con testo scrive il testo dopo la punta', () => {
    const ops = convert({ type: 'brace', text: 'funzioni', x: 10, y: 2, y2: 4 }).lesson.steps[0].ops.map((o) => o.op)
    expect(ops[0]).toEqual({ type: 'brace', x: 1000, y1: 200, y2: 400, color: 'black' })
    expect(ops[1]).toMatchObject({ type: 'text', text: 'FUNZIONI' })
    expect((ops[1] as { x: number }).x).toBeGreaterThan(1032)
  })

  it('gli assi diventano due frecce e i nomi degli assi', () => {
    const ops = convert({ type: 'axes', text: 'tempo|mV', x: 1, y: 8, w: 6, h: 5 }).lesson.steps[0].ops.map((o) => o.op)
    expect(ops.map((o) => o.type)).toEqual(['arrow', 'arrow', 'text', 'text'])
    expect(ops[0]).toMatchObject({ from: [100, 800], to: [700, 800] })
    expect(ops[1]).toMatchObject({ from: [100, 800], to: [100, 300] })
  })

  it('una forma è una curva chiusa con campitura, una curva no', () => {
    const p = [{ x: 1, y: 1 }, { x: 2, y: 1 }, { x: 2, y: 2 }]
    expect(convert({ type: 'shape', points: p, fill: 'pink' }).lesson.steps[0].ops[0].op).toMatchObject({ closed: true, fill: 'pink' })
    expect(convert({ type: 'curve', points: p, fill: 'pink' }).lesson.steps[0].ops[0].op).toMatchObject({ closed: false, fill: undefined })
  })

  it("ancora ogni disegno al carattere della sua parola", () => {
    const ops = convert({ type: 'arrow', at: 'tutti.' }).lesson.steps[0].ops
    expect(ops[0].anchor).toBe('Ciao a tutti.'.indexOf('tutti.'))
  })
})

describe('avvisi', () => {
  it("segnala un'ancora assente e fa partire il disegno all'inizio", () => {
    const { lesson: l, warnings } = toPlayable(lesson(step({ drawings: [drawing({ at: 'mela' })] })))
    expect(l.steps[0].ops[0].anchor).toBe(0)
    expect(warnings.some((w) => w.step === 0 && w.message.includes('"mela" non è nel parlato'))).toBe(true)
  })

  it('salta un riquadro su un id inesistente, ma accetta id di passi precedenti', () => {
    const l = lesson(
      step({ drawings: [drawing({ id: 'titolo' })] }),
      step({ drawings: [drawing({ type: 'box', target: 'titolo' }), drawing({ type: 'underline', target: 'boh' })] }),
    )
    const { lesson: p, warnings } = toPlayable(l)
    expect(p.steps[1].ops.map((o) => o.op.type)).toEqual(['box'])
    expect(warnings.some((w) => w.message.includes('"boh", che non esiste'))).toBe(true)
  })

  it('riporta dentro la lavagna i disegni che escono', () => {
    const { lesson: p, warnings } = toPlayable(lesson(step({ drawings: [drawing({ type: 'arrow', x: -2, y: 1, x2: 20, y2: 12 })] })))
    expect(p.steps[0].ops[0].op).toMatchObject({ from: [0, 100], to: [1600, 900] })
    expect(warnings.some((w) => w.message.includes('esce dalla lavagna'))).toBe(true)
  })

  it('segnala lavagna povera, pochi passi e passi chiave fuori misura', () => {
    const m = messages(lesson(step({ drawings: [drawing({})] })))
    expect(m).toContain('Solo 1 disegni (ne servono almeno 3).')
    expect(m).toContain('Solo 1 passi (ne servono almeno 5).')
    expect(m).toContain('Lavagna povera: 1 disegni in tutto (ne servono almeno 22).')
    expect(m).toContain('0 passi chiave (ne servono da 2 a 4).')
  })

  it('segnala un passo chiave senza domanda socratica', () => {
    const { lesson: p, warnings } = toPlayable(lesson(step({ isKey: true })))
    expect(p.steps[0].key).toBeNull()
    expect(warnings.some((w) => w.message.includes('non ha la domanda socratica'))).toBe(true)
  })
})

describe('scritte sovrapposte', () => {
  it('sposta la seconda scritta di una riga e lo segnala', () => {
    const { lesson: p, warnings } = toPlayable(
      lesson(step({ drawings: [drawing({ text: 'PRIMA', x: 2, y: 4 }), drawing({ type: 'label', text: 'SECONDA', x: 2.2, y: 4, x2: 8, y2: 8 })] })),
    )
    const [first, second] = p.steps[0].ops.filter((o) => o.op.type === 'text').map((o) => o.op as { y: number })
    expect(first.y).toBe(400)
    expect(second.y).not.toBe(400)
    expect(Math.abs(second.y - 400)).toBeCloseTo(32 * 1.15)
    expect(warnings.some((w) => w.message.includes('"SECONDA" copriva'))).toBe(true)
  })

  it('lascia stare le scritte che non si toccano', () => {
    const { warnings } = toPlayable(
      lesson(step({ drawings: [drawing({ text: 'A', x: 1, y: 2 }), drawing({ text: 'B', x: 9, y: 6 })] })),
    )
    expect(warnings.filter((w) => w.message.includes('copriva') || w.message.includes('sovrappone'))).toEqual([])
  })
})

// --- Figure della Libreria -----------------------------------------------------------------
describe('figure e parti', () => {
  const speech = 'Ecco il neurone con il suo soma.'
  const figureStep = (...more: Partial<Drawing>[]) =>
    step({ speech, drawings: [drawing({ type: 'figure', at: 'neurone', text: 'neuron', x: 2, y: 2, w: 8 }), ...more.map(drawing)] })

  it('una figura diventa un tratto a mano nella sua posizione e scala', () => {
    const { lesson: playable, warnings } = toPlayable(lesson(figureStep()))
    const op = playable.steps[0].ops[0].op
    expect(op.type).toBe('sketch')
    if (op.type !== 'sketch') return
    const xs = op.strokes.flatMap((s) => s.points.map((p) => p[0]))
    expect(Math.min(...xs)).toBeCloseTo(200, 0)
    expect(Math.max(...xs)).toBeGreaterThan(990)
    expect(Math.max(...xs)).toBeLessThanOrEqual(1000)
    expect(playable.steps[0].figures).toEqual(['neuron'])
    expect(warnings.filter((w) => w.step === 0 && /figura/.test(w.message))).toEqual([])
  })

  it('una figura che non c’è viene saltata con un avviso', () => {
    const l = lesson(step({ speech, drawings: [drawing({ type: 'figure', at: 'neurone', text: 'heart', w: 5 })] }))
    expect(toPlayable(l).lesson.steps[0].ops).toEqual([])
    expect(messages(l)).toContain('La figura "heart" non è nella Libreria: saltata.')
  })

  it('una figura troppo grande o fuori posto torna dentro la lavagna', () => {
    const l = lesson(step({ speech, drawings: [drawing({ type: 'figure', at: 'neurone', text: 'brain-sagittal', x: 12, y: 3, w: 12 })] }))
    const op = toPlayable(l).lesson.steps[0].ops[0].op
    if (op.type !== 'sketch') throw new Error('atteso un tratto')
    const all = op.strokes.flatMap((s) => s.points)
    expect(Math.max(...all.map((p) => p[1]))).toBeLessThanOrEqual(900)
    expect(Math.max(...all.map((p) => p[0]))).toBeLessThanOrEqual(1600)
    expect(messages(l)).toContain('La figura "brain-sagittal" usciva dalla lavagna: riportata dentro.')
  })

  it("un'etichetta con target punta all'ancora della Parte, non a x2/y2", () => {
    const l = lesson(figureStep({ type: 'label', at: 'soma.', text: 'NUCLEO', target: 'nucleus', x: 1, y: 8, x2: 15, y2: 1 }))
    const arrow = toPlayable(l).lesson.steps[0].ops.map((o) => o.op).find((o) => o.type === 'arrow')
    if (arrow?.type !== 'arrow') throw new Error('attesa una freccia')
    // nucleo del neurone: ancora [326, 278] su 1000 → 2 + 326·8/1000 unità
    expect(arrow.to[0]).toBeCloseTo((2 + (326 * 8) / 1000) * 100, 0)
    expect(arrow.to[1]).toBeCloseTo((2 + (278 * 8) / 1000) * 100, 0)
  })

  it('la Parte si trova anche per nome, e "istanza.parte" sceglie la figura', () => {
    const l = lesson(
      step({
        speech,
        drawings: [
          drawing({ type: 'figure', at: 'neurone', id: 'a', text: 'neuron', x: 0.5, y: 1, w: 5 }),
          drawing({ type: 'figure', at: 'neurone', id: 'b', text: 'neuron', x: 9, y: 1, w: 5 }),
          drawing({ type: 'label', at: 'soma.', text: 'A', target: 'a.Nucleo', x: 1, y: 8 }),
          drawing({ type: 'label', at: 'soma.', text: 'B', target: 'nucleus', x: 10, y: 8 }),
        ],
      }),
    )
    const arrows = toPlayable(l).lesson.steps[0].ops.map((o) => o.op).filter((o) => o.type === 'arrow')
    expect(arrows[0].type === 'arrow' && arrows[0].to[0]).toBeLessThan(800)
    expect(arrows[1].type === 'arrow' && arrows[1].to[0]).toBeGreaterThan(800) // l'ultima figura
  })

  it('una Parte con regione si campisce, una senza regione diventa un’ellisse', () => {
    const l = lesson(figureStep({ type: 'part', at: 'soma.', target: 'nucleus' }, { type: 'part', at: 'soma.', target: 'soma', fill: 'pink' }))
    const ops = toPlayable(l).lesson.steps[0].ops.map((o) => o.op)
    expect(ops[1]).toMatchObject({ type: 'sketch', fill: 'yellow' })
    expect(ops[2]).toMatchObject({ type: 'ellipse', fill: 'pink' })
  })

  it('una Parte o un target che non esistono danno un avviso', () => {
    const l = lesson(figureStep({ type: 'part', at: 'soma.', target: 'thalamus' }, { type: 'label', at: 'soma.', text: 'X', target: 'thalamus', x: 1, y: 8, x2: 3, y2: 3 }))
    const m = messages(l)
    expect(m).toContain('La parte "thalamus" non c\'è in nessuna figura sulla lavagna: saltata.')
    expect(m).toContain('Etichetta "X": la parte "thalamus" non c\'è in nessuna figura sulla lavagna.')
  })

  it('il prompt elenca la Libreria', () => {
    expect(systemPrompt('italiano')).toContain('- brain-sagittal: Brain, midsagittal section')
  })
})

// --- Le schermate segnalate: frecce a occhio sul cervello e scritte sovrapposte ------------------
describe('niente disegni a occhio sopra le figure', () => {
  const speech = 'Ecco il lobo frontale e il solco centrale.'
  // cervello laterale a destra: x 7–15 unità, y ≈ 2.6–8.2
  const brainStep = (...more: Partial<Drawing>[]) =>
    step({ speech, drawings: [drawing({ type: 'figure', at: 'lobo', text: 'brain-lateral', x: 7, y: 2.6, w: 8 }), ...more.map(drawing)] })
  const ops = (...more: Partial<Drawing>[]) => toPlayable(lesson(brainStep(...more))).lesson.steps[0].ops.map((o) => o.op)
  const brainPoint = (x: number, y: number) => [(7 + (x * 8) / 1000) * 100, (2.6 + (y * 8) / 1000) * 100]

  it('un’etichetta senza target trova la parte dal suo testo, anche con un altro nome della parte', () => {
    const arrows = ops(
      { type: 'label', at: 'solco', text: 'CENTRAL SULCUS', x: 1, y: 1, x2: 13, y2: 1 },
      { type: 'label', at: 'solco', text: 'PRIMARY MOTOR CORTEX', x: 1, y: 3, x2: 9, y2: 6 },
      { type: 'label', at: 'solco', text: "AREA DI BROCA", x: 1, y: 6, x2: 8, y2: 5 },
    ).filter((o) => o.type === 'arrow')
    const parts = figureById('brain-lateral')!.parts
    const anchor = (id: string) => brainPoint(...(parts.find((p) => p.id === id)!.anchor as [number, number]))
    expect(arrows.map((a) => a.type === 'arrow' && a.to.map(Math.round))).toEqual(
      ['central-sulcus', 'precentral-gyrus', 'broca-area'].map((id) => anchor(id).map(Math.round)),
    )
  })

  it('frecce, linee ed ellissi tirate a occhio dentro la figura si tolgono; quelle fuori restano', () => {
    const l = lesson(
      brainStep(
        { type: 'arrow', at: 'solco', x: 14, y: 0.5, x2: 10, y2: 4 },
        { type: 'curve', at: 'solco', points: [{ x: 10.5, y: 3 }, { x: 10, y: 6 }, { x: 9.8, y: 8.4 }] },
        { type: 'ellipse', at: 'solco', x: 8.5, y: 5, w: 1, h: 1 },
        { type: 'arrow', at: 'solco', x: 1, y: 1, x2: 4, y2: 1 },
      ),
    )
    const kinds = toPlayable(l).lesson.steps[0].ops.map((o) => o.op.type)
    expect(kinds).toEqual(['sketch', 'arrow'])
    expect(messages(l).filter((m) => m.includes('sopra una figura'))).toHaveLength(3)
  })

  it('un’etichetta senza parte che punta dentro la figura resta scritta, senza freccia', () => {
    const l = lesson(brainStep({ type: 'label', at: 'solco', text: 'CORTECCIA INSULARE', x: 1, y: 4, x2: 9, y2: 5 }))
    expect(toPlayable(l).lesson.steps[0].ops.map((o) => o.op.type)).toEqual(['sketch', 'text'])
    expect(messages(l)).toContain('Etichetta "CORTECCIA INSULARE": la freccia puntava a caso dentro una figura, tolta.')
  })

  it('la scritta della graffa non copre l’elenco: se dopo la punta c’è testo, va prima della graffa', () => {
    const l = lesson(
      step({
        speech: 'Le funzioni esecutive.',
        drawings: [
          drawing({ at: 'funzioni', text: 'WORKING MEMORY', x: 2.5, y: 2 }),
          drawing({ at: 'funzioni', text: 'DECISION MAKING', x: 2.5, y: 3 }),
          drawing({ at: 'funzioni', text: 'ABSTRACT REASONING', x: 2.5, y: 4 }),
          drawing({ type: 'brace', at: 'esecutive.', text: 'EXECUTIVE', x: 2, y: 1.6, y2: 4.4 }),
        ],
      }),
    )
    const texts = toPlayable(l).lesson.steps[0].ops.map((o) => o.op).filter((o) => o.type === 'text')
    const executive = texts.find((t) => t.type === 'text' && t.text === 'EXECUTIVE')!
    if (executive.type !== 'text') throw new Error()
    const box = estimateTextBox(executive.x, executive.y, executive.text, executive.size)
    for (const t of texts) {
      if (t === executive || t.type !== 'text') continue
      expect(rectsOverlap(box, estimateTextBox(t.x, t.y, t.text, t.size)), t.text).toBe(false)
    }
  })
})

describe('Tutor e parlato nel prompt', () => {
  it('aggiunge il personaggio del Tutor e le regole del parlato', () => {
    const p = systemPrompt('italiano', 'You are Leo, an INTUITIVE tutor.')
    expect(p).toContain('YOUR CHARACTER: You are Leo, an INTUITIVE tutor.')
    expect(p).toContain('SPOKEN LANGUAGE')
    expect(systemPrompt('italiano')).not.toContain('YOUR CHARACTER')
  })
})
