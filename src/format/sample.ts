// Lezione d'esempio scritta a mano nel formato della Lezione: serve a provare il sito senza chiave
// e come riferimento nei test.
import type { Drawing, Lesson } from './lesson.ts'

const d = (fields: Partial<Drawing> & Pick<Drawing, 'type' | 'at'>): Drawing => ({
  id: '',
  text: '',
  size: 'medium',
  x: 0,
  y: 0,
  x2: 0,
  y2: 0,
  w: 0,
  h: 0,
  color: 'black',
  fill: 'none',
  target: '',
  points: [],
  ...fields,
})
const pts = (...xy: [number, number][]) => xy.map(([x, y]) => ({ x, y }))
const notKey = { isKey: false, socraticQuestion: '', expectedAnswer: '', hint: '' }

export const SAMPLE_LESSON: Lesson = {
  title: "Il potenziale d'azione",
  steps: [
    {
      title: 'Il neurone a riposo',
      endsWithQuestion: false,
      ...notKey,
      speech: "Un neurone a riposo ha l'interno negativo rispetto all'esterno: circa meno settanta millivolt.",
      drawings: [
        d({ type: 'text', at: 'neurone', id: 't', text: "IL POTENZIALE D'AZIONE", size: 'title', x: 0.7, y: 1.1 }),
        d({ type: 'box', at: 'riposo', target: 't', color: 'red' }),
        d({ type: 'axes', at: 'interno', text: 'tempo|mV', x: 1.5, y: 7.6, w: 7.9, h: 5.4 }),
        d({ type: 'curve', at: 'settanta', color: 'blue', points: pts([1.7, 6.5], [3.0, 6.5]) }),
        d({ type: 'label', at: 'millivolt.', text: 'RIPOSO −70', size: 'small', color: 'red', x: 0.6, y: 8.5, x2: 2.2, y2: 6.6 }),
      ],
    },
    {
      title: 'La soglia',
      endsWithQuestion: false,
      ...notKey,
      speech: "Se uno stimolo porta la membrana oltre la soglia, circa meno cinquantacinque, parte il potenziale d'azione.",
      drawings: [
        d({ type: 'curve', at: 'soglia,', color: 'red', points: pts([1.7, 5.9], [9.0, 5.9]) }),
        d({ type: 'text', at: 'cinquantacinque,', text: 'SOGLIA −55', color: 'red', size: 'small', x: 9.5, y: 6.0 }),
        d({ type: 'curve', at: 'stimolo', color: 'blue', points: pts([3.0, 6.5], [3.4, 6.2], [3.7, 5.9]) }),
        d({ type: 'label', at: 'stimolo', text: 'STIMOLO', size: 'small', color: 'green', x: 2.0, y: 4.9, x2: 3.3, y2: 6.2 }),
      ],
    },
    {
      title: 'Depolarizzazione',
      endsWithQuestion: false,
      isKey: true,
      socraticQuestion: "Fuori dal neurone c'è molto più sodio che dentro. Se si aprono i canali del sodio, cosa succede alla carica dell'interno?",
      expectedAnswer: "Il sodio, positivo, entra seguendo il gradiente e l'interno diventa positivo: è la depolarizzazione.",
      hint: 'Pensa a dove il sodio è più concentrato e a che carica porta con sé.',
      speech: "I canali del sodio si aprono, il sodio entra e l'interno diventa positivo: è la depolarizzazione.",
      drawings: [
        d({ type: 'curve', at: 'aprono,', color: 'blue', points: pts([3.7, 5.9], [3.9, 4.5], [4.05, 3.2], [4.15, 2.9]) }),
        d({ type: 'label', at: 'entra', text: 'NA+ ENTRA', color: 'blue', x: 10.5, y: 3.0, x2: 4.0, y2: 3.6 }),
        d({ type: 'label', at: 'depolarizzazione.', text: 'PICCO +30', color: 'red', size: 'small', x: 5.0, y: 2.3, x2: 4.2, y2: 2.85 }),
        d({ type: 'text', at: 'depolarizzazione.', id: 'depol', text: 'DEPOLARIZZAZIONE', color: 'blue', size: 'small', x: 10.5, y: 3.6 }),
      ],
    },
    {
      title: 'Ripolarizzazione',
      endsWithQuestion: false,
      isKey: true,
      socraticQuestion: "Ora l'interno è positivo e dentro c'è tanto potassio. Quale ione potrebbe riportare la membrana a valori negativi, e come?",
      expectedAnswer: "Il potassio: i suoi canali si aprono, il potassio esce e porta via cariche positive, così la membrana torna negativa.",
      hint: 'Serve uno ione positivo che esca dalla cellula: quale è più concentrato dentro?',
      speech: "Poi si aprono i canali del potassio, il potassio esce e la membrana torna negativa, anzi un po' troppo: è l'iperpolarizzazione.",
      drawings: [
        d({ type: 'curve', at: 'potassio,', color: 'blue', points: pts([4.15, 2.9], [4.3, 3.3], [4.5, 4.8], [4.7, 6.3], [4.9, 6.95]) }),
        d({ type: 'label', at: 'esce', text: 'K+ ESCE', color: 'green', x: 10.5, y: 4.6, x2: 4.6, y2: 4.8 }),
        d({ type: 'brace', at: 'esce', text: 'CANALI', x: 13.6, y: 2.4, y2: 4.8 }),
        d({ type: 'curve', at: 'troppo:', color: 'blue', points: pts([4.9, 6.95], [5.3, 6.9], [5.9, 6.6], [7.0, 6.5], [8.8, 6.5]) }),
        d({ type: 'arrow', at: "l'iperpolarizzazione.", color: 'green', x: 6.2, y: 8.2, x2: 5.1, y2: 7.05 }),
        d({ type: 'text', at: "l'iperpolarizzazione.", text: 'IPERPOLARIZZAZIONE', color: 'green', size: 'small', x: 6.3, y: 8.4 }),
      ],
    },
    {
      title: 'Domanda per te',
      endsWithQuestion: true,
      ...notKey,
      speech: 'Ora pensa tu: se un farmaco blocca i canali del sodio, quale tratto della curva sparisce, e perché?',
      drawings: [
        d({ type: 'text', at: 'farmaco', id: 'q', text: 'BLOCCO I CANALI NA+ → ?', color: 'green', x: 9.5, y: 7.6 }),
        d({ type: 'box', at: 'sparisce,', target: 'q', color: 'green' }),
        d({ type: 'underline', at: 'curva', target: 'depol', color: 'red' }),
      ],
    },
  ],
}
