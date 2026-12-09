import { describe, expect, it } from 'vitest'
import {
  arrowHead,
  boxAround,
  bracePath,
  braceTip,
  closedSplinePath,
  estimateTextBox,
  labelArrowStart,
  rectsOverlap,
  strokeDuration,
  underlineFor,
} from './geometry.ts'

const distance = (a: readonly [number, number], b: readonly [number, number]) => Math.hypot(a[0] - b[0], a[1] - b[1])

describe('arrowHead', () => {
  it('mette le alette alla punta, simmetriche e dietro di essa', () => {
    const to = [200, 100] as const
    const [w1, w2] = arrowHead([100, 100], to)
    expect(distance(w1, to)).toBeCloseTo(18)
    expect(distance(w2, to)).toBeCloseTo(18)
    expect(w1[0]).toBeLessThan(to[0])
    expect(w2[0]).toBeLessThan(to[0])
    expect(w1[1] + w2[1]).toBeCloseTo(2 * to[1])
  })

  it('segue la direzione della freccia anche verso l’alto', () => {
    const [w1, w2] = arrowHead([0, 100], [0, 0])
    expect(w1[1]).toBeGreaterThan(0)
    expect(w2[1]).toBeGreaterThan(0)
  })
})

describe('graffa', () => {
  it('parte e finisce in x, con la punta a destra a metà altezza', () => {
    const d = bracePath(100, 50, 250)
    expect(d.startsWith('M 100 50')).toBe(true)
    expect(d.endsWith('100 250')).toBe(true)
    expect(d).toContain('132 150')
    expect(braceTip(100, 50, 250)).toEqual([132, 150])
  })

  it('funziona anche con gli estremi invertiti', () => {
    expect(bracePath(100, 250, 50)).toBe(bracePath(100, 50, 250))
  })
})

describe('riquadro e sottolineatura', () => {
  const box = { x: 100, y: 50, w: 200, h: 40 }

  it('il riquadro contiene la scritta con un margine', () => {
    const r = boxAround(box)
    expect(r.x).toBeLessThan(box.x)
    expect(r.y).toBeLessThan(box.y)
    expect(r.x + r.w).toBeGreaterThan(box.x + box.w)
    expect(r.y + r.h).toBeGreaterThan(box.y + box.h)
  })

  it('la sottolineatura sta sotto la scritta e la copre tutta', () => {
    const [a, b] = underlineFor(box)
    expect(a[0]).toBe(box.x)
    expect(b[0]).toBe(box.x + box.w)
    expect(Math.min(a[1], b[1])).toBeGreaterThan(box.y + box.h)
  })
})

describe('freccia di un’etichetta', () => {
  const [x, y, text, size] = [500, 400, 'SOMA', 32] as const
  const width = estimateTextBox(x, y, text, size).w

  it('parte dal lato destro se il bersaglio è a destra', () => {
    expect(labelArrowStart(x, y, text, size, [x + width + 200, y])[0]).toBeGreaterThan(x + width)
  })

  it('parte dal lato sinistro se il bersaglio è a sinistra', () => {
    expect(labelArrowStart(x, y, text, size, [x - 200, y])[0]).toBeLessThan(x)
  })

  it('parte da sopra o da sotto se il bersaglio è in verticale', () => {
    expect(labelArrowStart(x, y, text, size, [x + 10, y - 300])[1]).toBeLessThan(y - size)
    expect(labelArrowStart(x, y, text, size, [x + 10, y + 300])[1]).toBeGreaterThan(y)
  })
})

describe('forma chiusa', () => {
  it('passa per tutti i punti e si chiude', () => {
    const pts = [[0, 0], [100, 0], [100, 100], [0, 100]] as const
    const d = closedSplinePath(pts)
    expect(d.startsWith('M 0 0')).toBe(true)
    expect(d.endsWith('Z')).toBe(true)
    expect(d.match(/C /g)).toHaveLength(4)
    for (const [x, y] of pts) expect(d).toContain(` ${x} ${y}`)
  })

  it('con meno di tre punti non disegna nulla', () => {
    expect(closedSplinePath([[0, 0], [1, 1]])).toBe('')
  })
})

describe('varie', () => {
  it('la durata di un tratto ha un minimo e un massimo', () => {
    expect(strokeDuration(1)).toBe(120)
    expect(strokeDuration(450)).toBeCloseTo(500)
    expect(strokeDuration(100000)).toBe(1400)
  })

  it('riconosce i rettangoli sovrapposti', () => {
    const a = { x: 0, y: 0, w: 100, h: 40 }
    expect(rectsOverlap(a, { x: 50, y: 20, w: 100, h: 40 })).toBe(true)
    expect(rectsOverlap(a, { x: 100, y: 0, w: 50, h: 40 })).toBe(false)
  })
})
