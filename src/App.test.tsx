import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import App from './App.tsx'
import { STRINGS } from './strings.ts'

describe('App', () => {
  it('mostra il titolo e i testi in italiano', () => {
    const html = renderToStaticMarkup(<App />)
    expect(html).toContain('BLACK_BOARD')
    expect(html).toContain(STRINGS.it.tagline)
  })

  it("ha gli stessi testi in tutte le lingue dell'interfaccia", () => {
    expect(Object.keys(STRINGS.en).sort()).toEqual(Object.keys(STRINGS.it).sort())
  })
})
