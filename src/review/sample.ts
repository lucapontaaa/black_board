// Ripasso della lezione d'esempio sul potenziale d'azione: per i test e per provare il Ripasso senza IA.
import { EMPTY_PROGRESS, type Review } from './review.ts'

export const SAMPLE_REVIEW: Review = {
  notes: {
    summary:
      'Il potenziale d’azione è un rapido cambio di voltaggio della membrana del neurone: parte quando uno stimolo supera la soglia, sale per l’ingresso del sodio e torna giù per l’uscita del potassio.',
    sections: [
      {
        step: 0,
        title: 'Il neurone a riposo',
        points: ['A riposo l’interno è negativo rispetto all’esterno: circa −70 mV.', 'Questo valore si chiama potenziale di riposo.'],
      },
      {
        step: 1,
        title: 'La soglia',
        points: [
          'Uno stimolo depolarizza un poco la membrana.',
          'Se arriva alla soglia, circa −55 mV, il potenziale d’azione parte.',
          'Sotto la soglia non succede nulla: è “tutto o nulla”.',
        ],
      },
      {
        step: 2,
        title: 'Depolarizzazione',
        points: [
          'Si aprono i canali del sodio voltaggio-dipendenti.',
          'Il sodio entra seguendo il gradiente e l’interno diventa positivo, fino a circa +30 mV.',
        ],
      },
      {
        step: 3,
        title: 'Ripolarizzazione',
        points: [
          'I canali del sodio si chiudono e si aprono quelli del potassio.',
          'Il potassio esce e la membrana torna negativa.',
          'Per un attimo scende sotto il riposo: iperpolarizzazione.',
        ],
      },
      { step: 4, title: 'Domanda per te', points: ['Bloccare i canali del sodio impedisce la depolarizzazione: niente potenziale d’azione.'] },
    ],
    terms: [
      { term: 'Potenziale di riposo', definition: 'Voltaggio della membrana a riposo, circa −70 mV.' },
      { term: 'Soglia', definition: 'Voltaggio, circa −55 mV, oltre il quale parte il potenziale d’azione.' },
      { term: 'Depolarizzazione', definition: 'Fase in cui l’interno diventa meno negativo e poi positivo per l’ingresso del sodio.' },
      { term: 'Iperpolarizzazione', definition: 'Breve discesa sotto il potenziale di riposo dopo la ripolarizzazione.' },
    ],
  },
  quiz: {
    multipleChoice: [
      {
        step: 0,
        question: 'Qual è circa il potenziale di riposo di un neurone?',
        options: ['+30 mV', '−55 mV', '−70 mV', '0 mV'],
        correct: 2,
        explanation: 'A riposo l’interno è negativo, circa −70 mV.',
      },
      {
        step: 1,
        question: 'Cosa succede se uno stimolo non raggiunge la soglia?',
        options: ['Parte un potenziale d’azione più piccolo', 'Non parte nessun potenziale d’azione', 'Il neurone si iperpolarizza', 'Si aprono i canali del potassio'],
        correct: 1,
        explanation: 'Il potenziale d’azione è tutto o nulla: sotto soglia non parte.',
      },
      {
        step: 2,
        question: 'Quale ione entra durante la depolarizzazione?',
        options: ['Potassio', 'Cloro', 'Calcio', 'Sodio'],
        correct: 3,
        explanation: 'Si aprono i canali del sodio e il sodio entra.',
      },
      {
        step: 3,
        question: 'Perché la membrana torna negativa?',
        options: ['Il sodio esce', 'Il potassio esce', 'Il potassio entra', 'Il cloro esce'],
        correct: 1,
        explanation: 'Durante la ripolarizzazione il potassio esce dalla cellula.',
      },
    ],
    flashcards: [
      { step: 0, front: 'Potenziale di riposo', back: 'Circa −70 mV, interno negativo.' },
      { step: 1, front: 'Valore della soglia', back: 'Circa −55 mV.' },
      { step: 2, front: 'Picco del potenziale d’azione', back: 'Circa +30 mV.' },
      { step: 2, front: 'Ione della depolarizzazione', back: 'Sodio, che entra.' },
      { step: 3, front: 'Ione della ripolarizzazione', back: 'Potassio, che esce.' },
      { step: 3, front: 'Iperpolarizzazione', back: 'Breve discesa sotto il riposo.' },
    ],
    open: [
      {
        step: 4,
        question: 'Un farmaco blocca i canali del sodio: cosa succede al potenziale d’azione e perché?',
        expectedAnswer: 'Non parte: senza ingresso di sodio la membrana non si depolarizza oltre la soglia.',
      },
      {
        step: 1,
        question: 'Perché si dice che il potenziale d’azione è “tutto o nulla”?',
        expectedAnswer: 'Perché parte sempre uguale se si supera la soglia, e non parte affatto se non la si raggiunge.',
      },
    ],
  },
  progress: { ...EMPTY_PROGRESS },
}
