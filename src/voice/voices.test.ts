import { describe, expect, it } from 'vitest'
import { rankVoices, shouldSuggestPremium, type VoiceInfo } from './voices.ts'

const v = (name: string, lang: string, localService = true): VoiceInfo => ({ name, lang, localService })

const MAC_VOICES = [
  v('Grandma (Italian (Italy))', 'it-IT'),
  v('Eddy (Italian (Italy))', 'it-IT'),
  v('Alice', 'it-IT'),
  v('Federica (Premium)', 'it-IT'),
  v('Rocko (English (United States))', 'en-US'),
  v('Daniel', 'en-GB'),
  v('Samantha', 'en-US'),
  v('Flo (English (United States))', 'en-US'),
  v('Google italiano', 'it-IT', false),
  v('Zarvox', 'en-US'),
]

describe('scelta delle voci', () => {
  it('per l’italiano mette prima la Premium, poi le voci serie, ed esclude le buffe e le remote', () => {
    expect(rankVoices(MAC_VOICES, 'it-IT').map((x) => x.name)).toEqual([
      'Federica (Premium)',
      'Alice',
      'Eddy (Italian (Italy))',
    ])
  })

  it('per l’inglese americano preferisce la variante esatta', () => {
    const names = rankVoices(MAC_VOICES, 'en-US').map((x) => x.name)
    expect(names[0]).toBe('Samantha')
    expect(names).toContain('Daniel')
    expect(names.indexOf('Samantha')).toBeLessThan(names.indexOf('Daniel'))
    expect(names).not.toContain('Zarvox')
    expect(names.some((n) => n.startsWith('Rocko'))).toBe(false)
  })

  it('non usa mai una voce di un’altra lingua', () => {
    expect(rankVoices(MAC_VOICES, 'de-DE')).toEqual([])
  })

  it('accetta i codici con il trattino basso', () => {
    expect(rankVoices([v('Alice', 'it_IT')], 'it-IT').map((x) => x.name)).toEqual(['Alice'])
  })

  it('suggerisce di scaricare una voce Premium solo se manca', () => {
    expect(shouldSuggestPremium(MAC_VOICES, 'it-IT')).toBe(false)
    expect(shouldSuggestPremium(MAC_VOICES, 'en-US')).toBe(true)
  })
})
