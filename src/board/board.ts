// La Lavagna sul DOM: disegna le operazioni in stile pennarello (Rough.js) su un <svg>,
// animando i tratti con le Web Animations.
import rough from 'roughjs'
import type { Options } from 'roughjs/bin/core'
import type { Drawable } from 'roughjs/bin/core'
import {
  CHAR_MS,
  arrowHead,
  boxAround,
  bracePath,
  closedSplinePath,
  strokeDuration,
  underlineFor,
  type Rect,
} from './geometry.ts'
import { FILL, INK, type BoardOp, type BoardSurface } from './ops.ts'

const SVG_NS = 'http://www.w3.org/2000/svg'
const FONT_FAMILY = { hand: "'Architects Daughter', cursive", marker: "'Permanent Marker', cursive" } as const

/** Un pezzo da animare: un tratto (rivelato con il dashoffset) o una lettera (con l'opacità). */
interface Part {
  el: SVGElement
  ms: number
  kind: 'stroke' | 'char'
}

export interface BoardOptions {
  /** Seme iniziale di Rough.js: con lo stesso seme la lavagna si ridisegna identica. */
  seed?: number
}

export class Board implements BoardSurface {
  readonly svg: SVGSVGElement
  private readonly generator = rough.generator()
  private readonly initialSeed: number
  private seed: number
  private animations: Animation[] = []
  private texts = new Map<string, SVGTextElement>()

  constructor(svg: SVGSVGElement, options: BoardOptions = {}) {
    this.svg = svg
    this.initialSeed = options.seed ?? 7
    this.seed = this.initialSeed
  }

  clear(): void {
    this.svg.querySelectorAll('.ink').forEach((node) => node.remove())
    this.animations.forEach((a) => a.cancel())
    this.animations = []
    this.texts.clear()
    this.seed = this.initialSeed
  }

  draw(op: BoardOp, options: { instant?: boolean } = {}): void {
    const parts = this.partsFor(op)
    let delay = 0
    for (const part of parts) {
      const keyframes =
        part.kind === 'char'
          ? [{ opacity: 0 }, { opacity: 1 }]
          : [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }]
      const animation = part.el.animate(keyframes, { duration: part.ms, delay, fill: 'forwards', easing: 'ease-out' })
      // le lettere si scrivono una dopo l'altra; i tratti si sovrappongono un po', come una mano veloce
      delay += part.kind === 'char' ? part.ms : part.ms * 0.85
      if (options.instant) animation.finish()
      else this.animations.push(animation)
    }
  }

  pause(): void {
    this.animations.forEach((a) => a.playState === 'running' && a.pause())
  }

  resume(): void {
    this.animations.forEach((a) => a.playState === 'paused' && a.play())
  }

  async settled(): Promise<void> {
    const pending = this.animations
    await Promise.all(pending.map((a) => a.finished.catch(() => undefined)))
    this.animations = this.animations.filter((a) => !pending.includes(a))
  }

  private partsFor(op: BoardOp): Part[] {
    switch (op.type) {
      case 'text':
        return this.text(op)
      case 'box':
      case 'underline': {
        const target = this.texts.get(op.target)
        if (!target) return [] // il Formato avvisa già dei bersagli mancanti
        const b = target.getBBox()
        const box: Rect = { x: b.x, y: b.y, w: b.width, h: b.height }
        const opts = this.options(op.color, 4)
        if (op.type === 'box') {
          const r = boxAround(box)
          return this.strokes(this.generator.rectangle(r.x, r.y, r.w, r.h, opts))
        }
        const [[x1, y1], [x2, y2]] = underlineFor(box)
        return this.strokes(this.generator.line(x1, y1, x2, y2, opts))
      }
      case 'arrow': {
        const [[x1, y1], [x2, y2]] = [op.from, op.to]
        const [w1, w2] = arrowHead(op.from, op.to)
        const opts = this.options(op.color, 3.5)
        return [
          this.generator.line(x1, y1, x2, y2, opts),
          this.generator.line(x2, y2, w1[0], w1[1], opts),
          this.generator.line(x2, y2, w2[0], w2[1], opts),
        ].flatMap((d) => this.strokes(d))
      }
      case 'ellipse':
        return this.strokes(this.generator.ellipse(op.cx, op.cy, op.w, op.h, this.options(op.color, 4, op.fill)))
      case 'rect':
        return this.strokes(this.generator.rectangle(op.x, op.y, op.w, op.h, this.options(op.color, 4, op.fill)))
      case 'curve': {
        if (op.closed && op.points.length >= 3) {
          return this.strokes(this.generator.path(closedSplinePath(op.points), this.options(op.color, 5, op.fill)))
        }
        const points = op.points.map(([x, y]): [number, number] => [x, y])
        return this.strokes(this.generator.curve(points, this.options(op.color, 3.5)))
      }
      case 'brace':
        return this.strokes(this.generator.path(bracePath(op.x, op.y1, op.y2), this.options(op.color, 3.5)))
      case 'sketch':
        return this.sketch(op)
    }
  }

  /** Una Figura: tremolio leggero e tempo totale limitato (i tratti si accorciano in proporzione). */
  private sketch(op: Extract<BoardOp, { type: 'sketch' }>): Part[] {
    const opts: Options = { ...this.options(op.color, op.width, op.fill), roughness: op.fill ? 0.9 : 0.4, bowing: 0.3 }
    const parts = op.strokes.flatMap((s) => {
      const points = s.points.map(([x, y]): [number, number] => [x, y])
      if (points.length < 2) return []
      return this.strokes(s.closed && points.length >= 3 ? this.generator.polygon(points, opts) : this.generator.linearPath(points, opts))
    })
    const total = parts.reduce((sum, p) => sum + p.ms * 0.85, 0)
    if (total > op.durationMs) for (const p of parts) p.ms = (p.ms * op.durationMs) / total
    return parts
  }

  private text(op: Extract<BoardOp, { type: 'text' }>): Part[] {
    const el = this.element('text', {
      x: op.x,
      y: op.y,
      fill: INK[op.color],
      'font-size': op.size,
      'font-family': FONT_FAMILY[op.font],
    }) as SVGTextElement
    for (const ch of op.text) {
      const span = document.createElementNS(SVG_NS, 'tspan')
      span.textContent = ch
      span.style.opacity = '0'
      el.appendChild(span)
    }
    if (op.id) this.texts.set(op.id, el)
    return [...el.children].map((child) => ({ el: child as SVGElement, ms: CHAR_MS, kind: 'char' as const }))
  }

  /** Converte un disegno di Rough.js in tratti animabili: prima il contorno, poi il tratteggio. */
  private strokes(drawable: Drawable): Part[] {
    return this.generator
      .toPaths(drawable)
      .reverse()
      .map((path) => {
        const el = this.element('path', {
          d: path.d,
          stroke: path.stroke,
          'stroke-width': path.strokeWidth,
          fill: 'none',
          'stroke-linecap': 'round',
          'stroke-linejoin': 'round',
          pathLength: 1,
        }) as SVGPathElement
        el.style.strokeDasharray = '1 1'
        el.style.strokeDashoffset = '1'
        return { el, ms: strokeDuration(el.getTotalLength()), kind: 'stroke' as const }
      })
  }

  private options(color: keyof typeof INK, width: number, fill?: keyof typeof FILL): Options {
    return {
      stroke: INK[color],
      strokeWidth: width,
      roughness: 1.1,
      bowing: 1.2,
      seed: this.seed++,
      disableMultiStroke: true,
      preserveVertices: true,
      ...(fill ? { fill: FILL[fill], fillStyle: 'hachure', hachureGap: 9, fillWeight: 2.2, hachureAngle: -35 } : {}),
    }
  }

  private element(tag: string, attrs: Record<string, string | number>): SVGElement {
    const el = document.createElementNS(SVG_NS, tag)
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v))
    el.classList.add('ink')
    this.svg.appendChild(el)
    return el
  }
}
