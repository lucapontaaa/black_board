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
    tipo: { type: 'string', enum: ['testo', 'etichetta', 'riquadro', 'sottolinea', 'freccia', 'graffa', 'assi', 'ellisse', 'rettangolo', 'curva', 'forma'],
      description: 'testo: scritta in stampatello in (x,y). etichetta: scritta in (x,y) + freccia automatica che punta al punto (x2,y2) del disegno: usala per nominare le parti. riquadro/sottolinea: evidenzia un testo già scritto (bersaglio = suo id). freccia: da (x,y) a (x2,y2). graffa: graffa verticale da (x,y) a (x,y2) che raggruppa le righe alla sua sinistra; "testo" va scritto alla destra della punta. assi: assi cartesiani con origine in basso a sinistra (x,y), lunghezza w verso destra e h verso l\'alto; "testo" = "NOME ASSE X|NOME ASSE Y". ellisse: centro (x,y), larghezza w, altezza h. rettangolo: angolo (x,y), w, h. curva: linea morbida aperta tra i punti (segnali, percorsi). forma: contorno chiuso tra i punti (organi, cellule, strutture).' },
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
    // niente minItems/maxItems: su elenchi annidati Gemini rifiuta lo schema ("too many states").
    // La densità la chiede il prompt e la controlla toBoardLesson.
    passi: { type: 'array', items: {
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

STILE (pennarello su lavagna bianca, come gli schemi di un video-corso di anatomia)
- La lavagna deve essere RICCA: alla fine almeno 22 disegni in tutto, da 3 a 7 per passo. Una lavagna con solo scritte in colonna è un errore.
- Al centro c'è SEMPRE una figura vera: la struttura anatomica (con "forma", 12-30 punti che seguono il contorno reale, "riempimento" tenue), lo schema del processo, o il grafico ("assi" + "curva" con 15-40 punti fedeli all'andamento reale).
- Ogni parte della figura ha il suo nome con "etichetta" (scritta + freccia che punta alla parte), disposte tutt'intorno alla figura, non in colonna lontana.
- Raggruppa con "graffa" (es. elenchi di tipi, classificazioni); evidenzia il concetto chiave con "riquadro" o "sottolinea".
- Scritte brevi in MAIUSCOLO. Titolo con dimensione "titolo" e "riquadro" rosso attorno.
- Colori: termini chiave in blu; sinonimi, valori e note in rosso; processi o domande in verde; strutture in nero.
- I punti di una curva o forma sono in coordinate di lavagna: calcolali con cura perché la figura sia proporzionata e riconoscibile.

SINCRONIA
- Ogni disegno ha "at": una parola copiata ESATTAMENTE dal "parlato" dello stesso passo (stesse maiuscole, accenti e punteggiatura attaccata). Il disegno appare quando il tutor la dice, quindi scegli la parola che nomina ciò che disegni.

ESEMPIO DI DENSITÀ E STILE (argomento diverso; i campi non usati sono omessi solo qui, nella risposta vanno sempre tutti):
{"titolo":"Il neurone","passi":[
 {"titolo":"Il corpo cellulare","domanda":false,"parlato":"Il neurone ha un corpo cellulare, il soma, da cui partono i dendriti che ricevono i segnali.","disegni":[
  {"tipo":"testo","at":"neurone","id":"t","testo":"IL NEURONE","dimensione":"titolo","x":0.7,"y":1.1,"colore":"nero"},
  {"tipo":"riquadro","at":"neurone","bersaglio":"t","colore":"rosso"},
  {"tipo":"forma","at":"soma,","colore":"nero","riempimento":"rosa","punti":[{"x":3.2,"y":4.3},{"x":3.5,"y":3.7},{"x":4.1,"y":3.5},{"x":4.7,"y":3.8},{"x":4.9,"y":4.4},{"x":4.7,"y":5.1},{"x":4.1,"y":5.4},{"x":3.5,"y":5.2}]},
  {"tipo":"etichetta","at":"soma,","testo":"SOMA","colore":"blu","x":3.4,"y":7.0,"x2":4.0,"y2":5.45},
  {"tipo":"curva","at":"dendriti","colore":"nero","punti":[{"x":3.3,"y":3.9},{"x":2.6,"y":3.2},{"x":2.0,"y":3.0}]},
  {"tipo":"curva","at":"dendriti","colore":"nero","punti":[{"x":3.2,"y":4.8},{"x":2.4,"y":5.3},{"x":1.9,"y":5.9}]},
  {"tipo":"etichetta","at":"ricevono","testo":"DENDRITI","colore":"blu","x":0.8,"y":2.3,"x2":2.1,"y2":3.0}]},
 {"titolo":"Assone e mielina","domanda":false,"parlato":"Dal soma parte l'assone, avvolto dalla guaina mielinica, interrotta dai nodi di Ranvier.","disegni":[
  {"tipo":"curva","at":"assone,","colore":"nero","punti":[{"x":4.9,"y":4.5},{"x":8.0,"y":4.5},{"x":12.5,"y":4.5}]},
  {"tipo":"rettangolo","at":"guaina","colore":"nero","riempimento":"giallo","x":5.6,"y":4.25,"w":1.3,"h":0.5},
  {"tipo":"rettangolo","at":"mielinica,","colore":"nero","riempimento":"giallo","x":7.3,"y":4.25,"w":1.3,"h":0.5},
  {"tipo":"etichetta","at":"guaina","testo":"GUAINA MIELINICA","colore":"blu","x":6.6,"y":3.2,"x2":7.9,"y2":4.2},
  {"tipo":"etichetta","at":"Ranvier.","testo":"NODO DI RANVIER","colore":"rosso","x":6.0,"y":6.6,"x2":7.1,"y2":4.6}]},
 {"titolo":"Le funzioni","domanda":false,"parlato":"In sintesi il neurone riceve, integra e trasmette.","disegni":[
  {"tipo":"testo","at":"riceve,","testo":"RICEVE","colore":"verde","x":11.0,"y":6.4},
  {"tipo":"testo","at":"integra","testo":"INTEGRA","colore":"verde","x":11.0,"y":7.0},
  {"tipo":"testo","at":"trasmette.","testo":"TRASMETTE","colore":"verde","x":11.0,"y":7.6},
  {"tipo":"graffa","at":"trasmette.","testo":"FUNZIONI","colore":"verde","x":13.2,"y":6.0,"y2":7.8}]}]}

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
        case 'etichetta': {
          const size = SIZES[d.dimensione] ?? 32, txt = (d.testo || '').toUpperCase();
          const x = X(d.x), y = Y(d.y), tx = X(d.x2), ty = Y(d.y2), wpx = txt.length * size * 0.62;
          if (d.id) ids.add(d.id);
          ops.push({ ...base, type: 'text', id: d.id || undefined, x, y, text: txt, size, font: 'hand' });
          // la freccia parte dal lato della scritta più vicino al bersaglio
          const from = tx > x + wpx ? [x + wpx + 10, y - size * 0.35] : tx < x ? [x - 10, y - size * 0.35]
            : ty < y ? [x + wpx / 2, y - size - 6] : [x + wpx / 2, y + 10];
          ops.push({ ...base, type: 'arrow', from, to: [tx, ty] }); break;
        }
        case 'graffa':
          ops.push({ ...base, type: 'brace', x: X(d.x), y1: Y(d.y), y2: Y(d.y2) });
          if (d.testo) ops.push({ ...base, type: 'text', x: X(d.x) + 45, y: (Y(d.y) + Y(d.y2)) / 2 + 10,
            text: d.testo.toUpperCase(), size: SIZES[d.dimensione] ?? 32, font: 'hand' });
          break;
        case 'assi': {
          const [lx, ly] = (d.testo || '|').toUpperCase().split('|');
          const ox = X(d.x), oy = Y(d.y), w = d.w * 100, h = d.h * 100;
          ops.push({ ...base, type: 'arrow', from: [ox, oy], to: [ox + w, oy] });
          ops.push({ ...base, type: 'arrow', from: [ox, oy], to: [ox, oy - h] });
          if (lx) ops.push({ ...base, type: 'text', x: ox + w - lx.length * 15, y: oy + 34, text: lx, size: 24, font: 'hand' });
          if (ly) ops.push({ ...base, type: 'text', x: ox + 12, y: oy - h + 8, text: ly, size: 24, font: 'hand' });
          break;
        }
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
    if (p.disegni.length < 3) warnings.push(`passo ${i + 1}: solo ${p.disegni.length} disegni (chiesti almeno 3)`);
    return { title: p.titolo, say: p.parlato, question: !!p.domanda, ops };
  });
  const total = json.passi.reduce((n, p) => n + p.disegni.length, 0);
  if (json.passi.length < 5) warnings.push(`solo ${json.passi.length} passi (chiesti almeno 5)`);
  if (total < 22) warnings.push(`lavagna povera: ${total} disegni in tutto (chiesti almeno 22)`);
  return { lesson: { title: json.titolo, steps }, warnings };
}
