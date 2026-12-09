// PROTOTIPO — lavagna (Rough.js + Web Animations) e player (voce del browser).
import rough from 'https://cdn.jsdelivr.net/npm/roughjs@4.6.6/bundled/rough.esm.js';

const NS = 'http://www.w3.org/2000/svg';
const gen = rough.generator();
const HAND_SPEED = 0.9;   // px per ms
const CHAR_MS = 45;       // ms per lettera
let seed = 7;

export class Board {
  constructor(svg) { this.svg = svg; this.anims = []; this.byId = {}; }

  clear() { this.svg.querySelectorAll('.ink').forEach(n => n.remove()); this.anims = []; this.byId = {}; }

  #el(tag, attrs) {
    const e = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
    e.classList.add('ink');
    this.svg.appendChild(e);
    return e;
  }

  #strokes(drawable) {   // contorno prima, poi tratteggio
    const paths = gen.toPaths(drawable).reverse();
    return paths.map(p => {
      const el = this.#el('path', { d: p.d, stroke: p.stroke, 'stroke-width': p.strokeWidth, fill: 'none',
        'stroke-linecap': 'round', 'stroke-linejoin': 'round', pathLength: 1 });
      el.style.strokeDasharray = '1 1'; el.style.strokeDashoffset = '1';
      return { el, ms: Math.max(120, Math.min(1400, el.getTotalLength() / HAND_SPEED)), kind: 'stroke' };
    });
  }

  #opts(op) {
    return { stroke: op.color, strokeWidth: op.width ?? 3, roughness: 1.1, bowing: 1.2, seed: seed++,
      disableMultiStroke: true, preserveVertices: true,
      ...(op.fill ? { fill: op.fill, fillStyle: 'hachure', hachureGap: 9, fillWeight: 2.2, hachureAngle: -35 } : {}) };
  }

  draw(op, instant = false) {
    let parts = [];
    if (op.type === 'text') {
      const t = this.#el('text', { x: op.x, y: op.y, fill: op.color, 'font-size': op.size ?? 34,
        class: 'ink ' + (op.font === 'marker' ? 'marker' : 'hand') });
      [...op.text].forEach(ch => {
        const s = document.createElementNS(NS, 'tspan'); s.textContent = ch; s.style.opacity = 0; t.appendChild(s);
      });
      if (op.id) this.byId[op.id] = t;
      parts = [...t.children].map(el => ({ el, ms: CHAR_MS, kind: 'char' }));
    } else if (op.type === 'box' || op.type === 'underline') {
      const b = this.byId[op.target].getBBox();
      const d = op.type === 'box'
        ? gen.rectangle(b.x - 14, b.y - 8, b.width + 28, b.height + 16, this.#opts({ ...op, width: 4 }))
        : gen.line(b.x, b.y + b.height + 6, b.x + b.width, b.y + b.height + 2, this.#opts({ ...op, width: 4 }));
      parts = this.#strokes(d);
    } else if (op.type === 'arrow') {
      const [[x1, y1], [x2, y2]] = [op.from, op.to];
      const a = Math.atan2(y2 - y1, x2 - x1), L = 18;
      const head = [a + 2.6, a - 2.6].map(t => [x2 + L * Math.cos(t), y2 + L * Math.sin(t)]);
      const o = this.#opts({ ...op, width: 3.5 });
      parts = [gen.line(x1, y1, x2, y2, o), gen.line(x2, y2, ...head[0], o), gen.line(x2, y2, ...head[1], o)]
        .flatMap(d => this.#strokes(d));
    } else if (op.type === 'ellipse') {
      parts = this.#strokes(gen.ellipse(op.cx, op.cy, op.w, op.h, this.#opts(op)));
    } else if (op.type === 'brace') {   // graffa verticale aperta a sinistra, punta a destra
      const { x, y1, y2 } = op, w = 16, ym = (y1 + y2) / 2, q = Math.min(22, (y2 - y1) / 4);
      const d = `M ${x} ${y1} Q ${x + w} ${y1} ${x + w} ${y1 + q} L ${x + w} ${ym - q} Q ${x + w} ${ym} ${x + 2 * w} ${ym} ` +
        `Q ${x + w} ${ym} ${x + w} ${ym + q} L ${x + w} ${y2 - q} Q ${x + w} ${y2} ${x} ${y2}`;
      parts = this.#strokes(gen.path(d, this.#opts({ ...op, width: 3.5 })));
    } else if (op.type === 'rect') {
      parts = this.#strokes(gen.rectangle(op.x, op.y, op.w, op.h, this.#opts(op)));
    } else if (op.type === 'curve') {
      parts = this.#strokes(gen.curve(op.points, this.#opts(op)));
    } else if (op.type === 'path') {
      parts = this.#strokes(gen.path(op.d, this.#opts(op)));
    }
    let delay = 0;
    for (const p of parts) {
      const kf = p.kind === 'char' ? [{ opacity: 0 }, { opacity: 1 }] : [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }];
      const an = p.el.animate(kf, { duration: p.ms, delay, fill: 'forwards', easing: 'ease-out' });
      delay += p.kind === 'char' ? p.ms : p.ms * 0.85;
      if (instant) an.finish(); else this.anims.push(an);
    }
  }

  pause() { this.anims.forEach(a => a.playState === 'running' && a.pause()); }
  resume() { this.anims.forEach(a => a.playState === 'paused' && a.play()); }
  async settled() { await Promise.all(this.anims.map(a => a.finished.catch(() => {}))); }
}

// --- Player: voce + passi ------------------------------------------------------
export class Player {
  constructor(board, lesson, onState) {
    Object.assign(this, { board, lesson, onState });
    this.s = { step: -1, status: 'pronto', charIndex: 0, word: '', mode: 'continua', voice: null,
      sync: '—', transcript: [], doneSteps: new Set() };
    this.gen = 0;
  }
  emit() { this.onState({ ...this.s }); }
  set(patch) { Object.assign(this.s, patch); this.emit(); }

  start() { this.jumpTo(0); }

  jumpTo(i) {
    this.#stop(); this.board.clear();
    for (let k = 0; k < i; k++) this.lesson.steps[k].ops.forEach(op => this.board.draw(op, true));
    this.s.doneSteps = new Set([...Array(i).keys()]);
    this.drawn = new Set();
    this.#playStep(i, 0);
  }

  #stop() { this.gen++; speechSynthesis.cancel(); clearInterval(this.fallback); }

  #playStep(i, fromChar) {
    const step = this.lesson.steps[i];
    if (!step) return this.set({ status: 'finita' });
    const g = ++this.gen;
    if (fromChar === 0) this.drawn = new Set();
    this.set({ step: i, status: 'parla', charIndex: fromChar, word: '' });
    const anchors = step.ops.map((op, k) => ({ k, op, idx: Math.max(0, step.say.indexOf(op.at)) }));
    const reach = ci => anchors.forEach(a => {
      if (a.idx <= ci && !this.drawn.has(a.k)) { this.drawn.add(a.k); this.board.draw(a.op); }
    });
    reach(fromChar);
    const u = new SpeechSynthesisUtterance(step.say.slice(fromChar));
    const lang = this.s.lang ?? 'it-IT';
    u.lang = lang; u.voice = this.s.voice ?? voicesFor(lang)[0] ?? null; u.rate = 1;
    let lastBoundary = performance.now(), sawBoundary = false;
    const t0 = performance.now();
    u.addEventListener('boundary', e => {
      if (g !== this.gen || e.name === 'sentence') return;
      sawBoundary = true; lastBoundary = performance.now();
      const ci = fromChar + e.charIndex;
      const word = step.say.slice(ci).split(/[\s,.:;!?]/)[0];
      this.set({ charIndex: ci, word, sync: 'boundary (parola per parola)' });
      reach(ci);
    });
    // ripiego: niente boundary per 1,5 s -> stima a caratteri
    this.fallback = setInterval(() => {
      if (g !== this.gen || performance.now() - lastBoundary < 1500) return;
      const ci = Math.min(step.say.length, fromChar + Math.round((performance.now() - t0) * 0.014));
      this.set({ charIndex: ci, word: '…', sync: sawBoundary ? 'boundary + stima' : 'stima a caratteri (nessun boundary)' });
      reach(ci);
    }, 250);
    u.addEventListener('end', async () => {
      if (g !== this.gen) return;
      clearInterval(this.fallback);
      reach(Infinity);
      this.set({ status: 'disegna', charIndex: step.say.length, word: '' });
      await this.board.settled();
      if (g !== this.gen) return;
      this.s.doneSteps.add(i);
      if (step.question) return this.set({ status: 'domanda' });
      if (this.s.mode === 'interattiva') return this.set({ status: 'attende' });
      setTimeout(() => g === this.gen && this.#playStep(i + 1, 0), 500);
    });
    speechSynthesis.speak(u);
  }

  next() { if (this.s.status === 'attende') this.#playStep(this.s.step + 1, 0); }

  pause() {
    if (this.s.status !== 'parla' && this.s.status !== 'disegna') return;
    this.pausedAt = this.s.status === 'parla' ? this.s.charIndex : null;
    this.#stop(); this.board.pause(); this.set({ status: 'in pausa' });
  }

  resume() {
    if (this.s.status !== 'in pausa') return;
    this.board.resume();
    const step = this.lesson.steps[this.s.step];
    // riparte dall'inizio della parola interrotta (Safari: attendere dopo cancel)
    const from = this.pausedAt == null ? step.say.length : step.say.lastIndexOf(' ', this.pausedAt) + 1;
    setTimeout(() => {
      if (from >= step.say.length) { this.gen++; this.#finishStep(); } else this.#playStep(this.s.step, from);
    }, 120);
  }

  async #finishStep() {
    const g = this.gen, i = this.s.step;
    this.set({ status: 'disegna' }); await this.board.settled();
    if (g !== this.gen) return;
    this.s.doneSteps.add(i);
    this.lesson.steps[i].question ? this.set({ status: 'domanda' })
      : this.s.mode === 'interattiva' ? this.set({ status: 'attende' }) : this.#playStep(i + 1, 0);
  }

  // lo studente scrive: interrompe e registra (nessuna IA nel prototipo)
  ask(text) {
    if (!text.trim()) return;
    const wasQuestion = this.s.status === 'domanda';
    if (!wasQuestion) this.pause();
    this.s.transcript.push({ who: 'studente', text });
    this.s.transcript.push({ who: 'tutor', text: wasQuestion
      ? '(Prototipo) Qui il tutor valuterebbe la tua risposta e, se serve, riprenderebbe dal passo giusto.'
      : `(Prototipo) Qui il tutor risponderebbe alla tua domanda sul passo "${this.lesson.steps[this.s.step].title}", poi premi Riprendi.` });
    if (wasQuestion) this.s.status = 'finita';
    this.emit();
  }
}

export function italianVoices() { return voicesFor('it-IT'); }

// Voci di sistema locali per una lingua, dalla migliore: prima Premium/Enhanced (scaricabili da
// Impostazioni di Sistema > Accessibilità > Contenuti letti), poi le voci "serie"; escluse le voci buffe di macOS.
const NOVELTY = /^(Albert|Bad News|Bahh|Bells|Boing|Bubbles|Cellos|Good News|Jester|Organ|Superstar|Trinoids|Whisper|Wobble|Zarvox|Junior|Kathy|Ralph|Fred|Grandma|Grandpa|Rocko)\b/;
const GOOD = /^(Samantha|Daniel|Karen|Moira|Tessa|Ava|Zoe|Evan|Nathan|Serena|Alice|Federica|Luca|Paola)\b/;
export function voicesFor(lang) {
  const base = lang.slice(0, 2);
  const score = v => (/\((Premium|Enhanced|Avanzata|Migliorata)\)/i.test(v.name) ? 0 : GOOD.test(v.name) ? 1 : 2)
    + (v.lang.replace('_', '-') === lang ? 0 : 0.5);
  return speechSynthesis.getVoices()
    .filter(v => v.localService && v.lang.startsWith(base) && !NOVELTY.test(v.name))
    .sort((a, b) => score(a) - score(b));
}
