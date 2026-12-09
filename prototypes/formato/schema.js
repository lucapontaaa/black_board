// PROTOTIPO — formato della lezione: schema JSON, prompt, conversione verso la lavagna.
//
// Scelte da valutare:
// - Lavagna 16 × 9 unità (1 unità = 100 px): l'IA ragiona in coordinate piccole e leggibili.
// - Ogni disegno ("op") è legato a una parola esatta del parlato (`at`): parte quando il tutor la dice.
// - Op "piatte": tutti i campi sempre presenti (richiesto dalla modalità strict di molti servizi);
//   i campi che non servono a quel tipo si lasciano a 0 / "" / [].

export const COLORS = { nero: '#1d1d1d', rosso: '#d6302b', blu: '#2a3fa8', verde: '#2f8a3a', arancio: '#e08a2c' };
export const FILLS = { nessuno: null, arancio: '#eaa865', grigio: '#9a9a9a', rosa: '#e58c97', azzurro: '#8fb5e8', verde: '#9fd39a', giallo: '#f2d36b' };
const SIZES = { piccolo: 26, medio: 32, grande: 40, titolo: 46 };

const point = { type: 'object', additionalProperties: false, required: ['x', 'y'],
  properties: { x: { type: 'number' }, y: { type: 'number' } } };

const op = {
  type: 'object', additionalProperties: false,
  required: ['tipo', 'at', 'id', 'testo', 'dimensione', 'x', 'y', 'x2', 'y2', 'w', 'h', 'colore', 'riempimento', 'bersaglio', 'punti'],
  properties: {
    tipo: { type: 'string', enum: ['testo', 'riquadro', 'sottolinea', 'freccia', 'ellisse', 'rettangolo', 'curva', 'forma'],
      description: 'testo: scritta in stampatello. riquadro/sottolinea: evidenzia un testo già scritto (bersaglio = suo id). freccia: da (x,y) a (x2,y2). ellisse: centro (x,y), larghezza w, altezza h. rettangolo: angolo (x,y), w, h. curva: linea morbida aperta tra i punti (grafici, percorsi). forma: contorno chiuso tra i punti (organi, strutture).' },
    at: { type: 'string', description: 'Una parola copiata ESATTAMENTE dal campo "parlato" di questo passo: il disegno parte quando il tutor la pronuncia.' },
    id: { type: 'string', description: 'Nome breve se un riquadro/sottolinea lo richiamerà, altrimenti "".' },
    testo: { type: 'string', description: 'Solo per tipo testo: in MAIUSCOLO, breve (max ~28 caratteri). Altrimenti "".' },
    dimensione: { type: 'string', enum: ['piccolo', 'medio', 'grande', 'titolo'] },
    x: { type: 'number' }, y: { type: 'number' }, x2: { type: 'number' }, y2: { type: 'number' },
    w: { type: 'number' }, h: { type: 'number' },
    colore: { type: 'string', enum: Object.keys(COLORS) },
    riempimento: { type: 'string', enum: Object.keys(FILLS), description: 'Campitura a tratteggio per ellisse, rettangolo, forma.' },
    bersaglio: { type: 'string', description: 'Per riquadro/sottolinea: l\'id del testo da evidenziare. Altrimenti "".' },
    punti: { type: 'array', items: point, description: 'Per curva e forma: da 3 a 40 punti. Altrimenti [].' },
  },
};

export const LESSON_SCHEMA = {
  type: 'object', additionalProperties: false, required: ['titolo', 'passi'],
  properties: {
    titolo: { type: 'string' },
    passi: { type: 'array', minItems: 3, maxItems: 10, items: {
      type: 'object', additionalProperties: false, required: ['titolo', 'parlato', 'domanda', 'disegni'],
      properties: {
        titolo: { type: 'string', description: 'Titolo breve del passo per il piano della lezione.' },
        parlato: { type: 'string', description: 'Cosa dice il tutor in questo passo: 1-3 frasi, al massimo ~50 parole, linguaggio parlato.' },
        domanda: { type: 'boolean', description: 'true se il passo termina con una domanda allo studente e il tutor deve aspettare la risposta.' },
        disegni: { type: 'array', items: op },
      },
    } },
  },
};

export function systemPrompt(lingua) {
  return `Sei un tutor universitario che spiega alla lavagna (neuroanatomia, scienze cognitive, elaborazione statistica dei segnali e materie affini).
Prepari una LEZIONE: una sequenza di 4-8 passi. In ogni passo dici qualcosa (campo "parlato") e disegni qualcosa in sincrono (campo "disegni").

Lingua del parlato e delle scritte: ${lingua}.

LAVAGNA
- Coordinate: x da 0 (sinistra) a 16 (destra), y da 0 (alto) a 9 (basso). Le scritte hanno la y sulla linea di base.
- Tieni un margine: x tra 0.5 e 15.5, y tra 0.8 e 8.6.
- La lavagna NON si cancella tra un passo e l'altro: alla fine deve risultare un unico schema ordinato, come gli appunti di un buon professore. Pianifica gli spazi prima: titolo in alto a sinistra, figura principale al centro, etichette ai lati, niente sovrapposizioni.
- Larghezza di una scritta ≈ numero di caratteri × 0.22 unità (medio), × 0.27 (grande), × 0.3 (titolo).

STILE (pennarello su lavagna bianca)
- Scritte brevi in MAIUSCOLO. Titolo con dimensione "titolo" e poi un "riquadro" rosso attorno.
- Termini chiave in blu; sinonimi o note in rosso; frecce nere o del colore dell'etichetta, che puntano dalla scritta alla parte indicata.
- Strutture anatomiche o schemi: "forma" con punti che seguono il contorno reale in modo fedele e semplice, con un "riempimento" tenue. Grafici: assi con "freccia", segnale con "curva" (10-40 punti).

SINCRONIA
- Ogni disegno ha "at": una parola copiata ESATTAMENTE dal "parlato" dello stesso passo (stesse maiuscole e accenti). Il disegno appare quando il tutor la dice.
- Massimo 6 disegni per passo.

DIDATTICA
- Parti da ciò che lo studente sa, un concetto per passo, linguaggio parlato e preciso.
- Correttezza scientifica prima di tutto: se non sei sicuro di un dettaglio, non inventarlo.
- L'ultimo passo è una domanda socratica (domanda: true) che fa ragionare lo studente invece di dargli la risposta.
- Se lo studente ha allegato materiale, basati su quello.`;
}

// --- validazione e conversione verso le op della lavagna (px) ---------------------
export function toBoardLesson(json) {
  const warnings = [];
  const clamp = (v, lo, hi, what) => { if (v < lo || v > hi) warnings.push(`${what} fuori lavagna (${v})`); return Math.min(hi, Math.max(lo, v)); };
  const ids = new Set();   // gli id restano validi nei passi successivi (la lavagna non si cancella)
  const steps = json.passi.map((p, i) => {
    const ops = [];
    for (const d of p.disegni) {
      if (!p.parlato.includes(d.at)) warnings.push(`passo ${i + 1}: "at" = "${d.at}" non è nel parlato (parte subito)`);
      const X = v => clamp(v, 0, 16, `passo ${i + 1} x`) * 100, Y = v => clamp(v, 0, 9, `passo ${i + 1} y`) * 100;
      const base = { at: p.parlato.includes(d.at) ? d.at : p.parlato.split(' ')[0], color: COLORS[d.colore] ?? COLORS.nero };
      const fill = FILLS[d.riempimento] ?? null;
      const pts = (d.punti || []).map(q => [X(q.x), Y(q.y)]);
      switch (d.tipo) {
        case 'testo':
          if (d.id) ids.add(d.id);
          ops.push({ ...base, type: 'text', id: d.id || undefined, x: X(d.x), y: Y(d.y), text: (d.testo || '').toUpperCase(),
            size: SIZES[d.dimensione] ?? 32, font: d.dimensione === 'titolo' ? 'marker' : 'hand' }); break;
        case 'riquadro': case 'sottolinea':
          if (!ids.has(d.bersaglio)) { warnings.push(`passo ${i + 1}: ${d.tipo} con bersaglio "${d.bersaglio}" inesistente (saltato)`); break; }
          ops.push({ ...base, type: d.tipo === 'riquadro' ? 'box' : 'underline', target: d.bersaglio }); break;
        case 'freccia': ops.push({ ...base, type: 'arrow', from: [X(d.x), Y(d.y)], to: [X(d.x2), Y(d.y2)] }); break;
        case 'ellisse': ops.push({ ...base, type: 'ellipse', cx: X(d.x), cy: Y(d.y), w: d.w * 100, h: d.h * 100, width: 4, fill }); break;
        case 'rettangolo': ops.push({ ...base, type: 'rect', x: X(d.x), y: Y(d.y), w: d.w * 100, h: d.h * 100, width: 4, fill }); break;
        case 'curva': case 'forma':
          if (pts.length < 2) { warnings.push(`passo ${i + 1}: ${d.tipo} con meno di 2 punti (saltata)`); break; }
          ops.push({ ...base, type: 'curve', points: d.tipo === 'forma' ? [...pts, pts[0]] : pts, width: d.tipo === 'forma' ? 5 : 3.5,
            fill: d.tipo === 'forma' ? fill : null }); break;
      }
    }
    return { title: p.titolo, say: p.parlato, question: !!p.domanda, ops };
  });
  return { lesson: { title: json.titolo, steps }, warnings };
}
