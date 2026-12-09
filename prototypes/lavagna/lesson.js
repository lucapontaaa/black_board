// PROTOTIPO — lezione scritta a mano, nessuna IA.
// Ogni passo: cosa dire (say) + cosa disegnare (ops). `at` = parola del testo
// a cui il disegno parte (sincronizzato con la voce).

const R = '#d6302b', B = '#2a3fa8', G = '#2f8a3a', K = '#1d1d1d';
const yT = 370, yB = 590, rx = 38;                 // tubo: bordo alto/basso
const seg = (x1, x2) =>                            // un anello del tubo
  `M ${x1} ${yT} L ${x2} ${yT} A ${rx} 110 0 0 1 ${x2} ${yB} L ${x1} ${yB} A ${rx} 110 0 0 0 ${x1} ${yT} Z`;

export const lesson = {
  title: 'La parete degli organi cavi',
  steps: [
    {
      title: 'Che cos\'è un organo cavo',
      say: 'Oggi vediamo come è fatta la parete degli organi cavi, cioè gli organi a forma di tubo, come l\'intestino o i vasi sanguigni.',
      ops: [
        { at: 'Oggi', type: 'text', id: 'title', x: 70, y: 95, text: 'LA PARETE DEGLI ORGANI CAVI', color: K, size: 46, font: 'marker' },
        { at: 'parete', type: 'box', target: 'title', color: R },
        { at: 'tubo', type: 'path', d: `M 300 ${yT} L 1060 ${yT} M 300 ${yB} L 1060 ${yB}`, color: K, width: 5 },
      ],
    },
    {
      title: 'Il lume',
      say: 'Al centro c\'è uno spazio vuoto, il lume, dove passa il contenuto dell\'organo.',
      ops: [
        { at: 'spazio', type: 'ellipse', cx: 300, cy: 480, w: 84, h: 220, color: K, width: 5, fill: '#c9772f' },
        { at: 'lume', type: 'arrow', from: [292, 480], to: [205, 480], color: B },
        { at: 'lume', type: 'text', x: 70, y: 492, text: 'LUME', color: B, size: 38 },
      ],
    },
    {
      title: 'Tonaca mucosa',
      say: 'Partendo dall\'interno, il primo strato è la tonaca mucosa, che riveste il lume. Nei vasi la chiamiamo tonaca intima.',
      ops: [
        { at: 'primo', type: 'path', d: seg(300, 500), color: K, width: 4, fill: '#eaa865' },
        { at: 'mucosa', type: 'arrow', from: [400, 395], to: [400, 290], color: B },
        { at: 'mucosa', type: 'text', x: 300, y: 270, text: 'TONACA MUCOSA', color: B, size: 34 },
        { at: 'intima', type: 'text', x: 300, y: 215, text: 'TONACA INTIMA', color: R, size: 34 },
      ],
    },
    {
      title: 'Tonaca sottomucosa',
      say: 'Sotto c\'è la tonaca sottomucosa, uno strato di connettivo con vasi e nervi.',
      ops: [
        { at: 'Sotto', type: 'path', d: seg(500, 680), color: K, width: 4, fill: '#9a9a9a' },
        { at: 'sottomucosa', type: 'arrow', from: [590, 565], to: [590, 670], color: B },
        { at: 'sottomucosa', type: 'text', x: 450, y: 712, text: 'TONACA SOTTOMUCOSA', color: B, size: 34 },
      ],
    },
    {
      title: 'Tonaca muscolare',
      say: 'Poi la tonaca muscolare: è lei che fa contrarre l\'organo. Nei vasi si chiama tonaca media.',
      ops: [
        { at: 'Poi', type: 'path', d: seg(680, 860), color: K, width: 4, fill: '#e58c97' },
        { at: 'muscolare', type: 'arrow', from: [770, 395], to: [770, 290], color: B },
        { at: 'muscolare', type: 'text', x: 690, y: 270, text: 'TONACA MUSCOLARE', color: B, size: 34 },
        { at: 'media', type: 'text', x: 690, y: 215, text: 'TONACA MEDIA', color: R, size: 34 },
      ],
    },
    {
      title: 'Avventizia o sierosa',
      say: 'Infine lo strato più esterno: la tonaca avventizia, oppure sierosa quando l\'organo sta in una cavità. Le sierose hanno nomi propri: pericardio, pleura e peritoneo.',
      ops: [
        { at: 'Infine', type: 'path', d: seg(860, 1060), color: K, width: 4, fill: '#bdbdbd' },
        { at: 'avventizia', type: 'text', id: 'avv', x: 1110, y: 455, text: 'TONACA AVVENTIZIA', color: B, size: 34 },
        { at: 'avventizia', type: 'underline', target: 'avv', color: R },
        { at: 'sierosa', type: 'text', x: 1110, y: 510, text: 'O SIEROSA (IN UNA CAVITÀ)', color: B, size: 30 },
        { at: 'pericardio', type: 'arrow', from: [1200, 535], to: [1290, 600], color: K },
        { at: 'pericardio', type: 'text', x: 1300, y: 615, text: 'PERICARDIO', color: K, size: 30 },
        { at: 'pleura', type: 'arrow', from: [1200, 535], to: [1290, 660], color: K },
        { at: 'pleura', type: 'text', x: 1300, y: 675, text: 'PLEURA', color: K, size: 30 },
        { at: 'peritoneo', type: 'arrow', from: [1200, 535], to: [1290, 720], color: K },
        { at: 'peritoneo', type: 'text', x: 1300, y: 735, text: 'PERITONEO', color: K, size: 30 },
      ],
    },
    {
      title: 'Domanda per te',
      say: 'Ora tocca a te. Se un farmaco rilassa la tonaca muscolare dell\'intestino, secondo te cosa succede al transito del contenuto nel lume?',
      question: true,
      ops: [
        { at: 'farmaco', type: 'text', id: 'q', x: 70, y: 830, text: 'RILASSO LA MUSCOLARE → IL TRANSITO… ?', color: G, size: 34 },
        { at: 'transito', type: 'box', target: 'q', color: G },
      ],
    },
  ],
};
