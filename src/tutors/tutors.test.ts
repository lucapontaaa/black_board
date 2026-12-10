import { describe, expect, it } from 'vitest'
import { rankVoices, type VoiceInfo } from '../voice/index.ts'
import { DEFAULT_TUTOR, nextTutor, TUTORS, tutorById, voicesForTutor } from './index.ts'

const v = (name: string, lang = 'it-IT'): VoiceInfo => ({ name, lang, localService: true })

describe('Tutor', () => {
  it('sono tre, con stile, voci e velocità vicina a 1', () => {
    expect(TUTORS.map((t) => t.name)).toEqual(['Marta', 'Leo', 'Sara'])
    for (const t of TUTORS) {
      expect(t.style).toContain(t.name)
      expect(Math.abs(t.rate - 1)).toBeLessThanOrEqual(0.05)
      expect(t.voices.it?.length).toBeGreaterThan(0)
      expect(t.voices.en?.length).toBeGreaterThan(0)
    }
  })

  it('un id sconosciuto dà il Tutor predefinito; il successivo gira in cerchio', () => {
    expect(tutorById('nessuno').id).toBe(DEFAULT_TUTOR)
    expect(tutorById(undefined).id).toBe(DEFAULT_TUTOR)
    expect(nextTutor('marta').id).toBe('leo')
    expect(nextTutor('sara').id).toBe('marta')
  })

  it('mette prima le voci preferite del Tutor', () => {
    const voices = rankVoices([v('Alice'), v('Federica'), v('Luca'), v('Paola')], 'it-IT')
    expect(voicesForTutor(tutorById('leo'), voices, 'it-IT')[0].name).toBe('Luca')
    expect(voicesForTutor(tutorById('sara'), voices, 'it-IT')[0].name).toBe('Paola')
    expect(voicesForTutor(tutorById('marta'), voices, 'it-IT').map((x) => x.name).slice(0, 2)).toEqual(['Alice', 'Federica'])
  })

  it('senza Luca, Paola e Federica i Tutor restano distinti e Leo resta maschile', () => {
    const voices = rankVoices(['Alice', 'Eddy', 'Flo', 'Grandpa', 'Reed', 'Sandy', 'Shelley'].map((n) => v(n)), 'it-IT')
    const first = (id: string) => voicesForTutor(tutorById(id), voices, 'it-IT')[0].name
    expect(first('leo')).toBe('Reed')
    expect(first('marta')).toBe('Alice')
    expect(first('sara')).toBe('Shelley')
  })

  it('una voce di alta qualità vince su una preferita normale: prima la fluidità', () => {
    const voices = rankVoices([v('Luca'), v('Federica (Premium)'), v('Luca (Enhanced)')], 'it-IT')
    expect(voicesForTutor(tutorById('leo'), voices, 'it-IT').map((x) => x.name)).toEqual(['Luca (Enhanced)', 'Federica (Premium)', 'Luca'])
    expect(voicesForTutor(tutorById('leo'), rankVoices([v('Luca'), v('Federica (Premium)')], 'it-IT'), 'it-IT')[0].name).toBe(
      'Federica (Premium)',
    )
  })

  it('in inglese usa le voci inglesi del Tutor', () => {
    const voices = rankVoices([v('Samantha', 'en-US'), v('Daniel', 'en-GB')], 'en-US')
    expect(voicesForTutor(tutorById('leo'), voices, 'en-US')[0].name).toBe('Daniel')
  })
})
