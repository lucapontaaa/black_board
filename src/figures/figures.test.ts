import { describe, expect, it } from 'vitest'
import { checkFigure, creditLine, FIGURES, figureById, figuresForPrompt, findPart, isAllowedLicense, pointInPolygon } from './index.ts'

describe('Libreria di figure', () => {
  it('contiene le sei Figure decise', () => {
    expect(FIGURES.map((f) => f.id)).toEqual(['brain-coronal', 'brain-lateral', 'brain-sagittal', 'neuron', 'spinal-cord', 'synapse'])
  })

  it.each(FIGURES.map((f) => [f.id, f] as const))('%s è un file valido, con licenza ammessa e fonte completa', (_, f) => {
    expect(checkFigure(f)).toEqual([])
    expect(f.source.url).toMatch(/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/)
    expect(f.parts.length).toBeGreaterThanOrEqual(5)
  })

  it.each(FIGURES.map((f) => [f.id, f] as const))('%s: ogni regione contiene la sua ancora', (_, f) => {
    for (const p of f.parts) if (p.region) expect(pointInPolygon(p.anchor[0], p.anchor[1], p.region), p.id).toBe(true)
  })

  it('niente licenze ShareAlike', () => {
    expect(isAllowedLicense('CC BY 2.5')).toBe(true)
    expect(isAllowedLicense('Public domain')).toBe(true)
    expect(isAllowedLicense('CC BY-SA 3.0')).toBe(false)
    expect(isAllowedLicense('')).toBe(false)
  })

  it('trova una Parte per id o per nome in italiano o inglese', () => {
    const brain = figureById('brain-sagittal')!
    expect(findPart(brain, 'corpus-callosum')?.id).toBe('corpus-callosum')
    expect(findPart(brain, 'Corpo calloso')?.id).toBe('corpus-callosum')
    expect(findPart(brain, 'CORPUS CALLOSUM')?.id).toBe('corpus-callosum')
    expect(findPart(brain, 'ippocampo')).toBeUndefined()
  })

  it("elenca Figure, proporzioni e Parti per il prompt", () => {
    const text = figuresForPrompt()
    expect(text).toContain('- neuron: Neuron; height = width × 0.57; parts: dendrites (Dendrites)')
    expect(text.split('\n')).toHaveLength(FIGURES.length)
  })

  it('riga di attribuzione', () => {
    expect(creditLine(figureById('brain-sagittal')!.source, 'modificata')).toBe('Patrick J. Lynch, medical illustrator, CC BY 2.5 (modificata)')
  })
})
