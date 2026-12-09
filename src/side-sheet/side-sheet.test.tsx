import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { SAMPLE_LESSON, toPlayable } from '../format/index.ts'
import { LessonScreen } from '../lesson-screen/LessonScreen.tsx'
import { STRINGS } from '../strings.ts'
import { NotUnderstoodPanel } from './NotUnderstoodPanel.tsx'
import { SideSheetBoard } from './SideSheetBoard.tsx'

const t = STRINGS.it
const sheet = toPlayable({ ...SAMPLE_LESSON, title: 'Il sodio, con un’altra immagine', steps: SAMPLE_LESSON.steps.slice(0, 2) }).lesson

describe('foglio volante', () => {
  it('chiede cosa non torna sul passo', () => {
    const html = renderToStaticMarkup(
      <NotUnderstoodPanel strings={t} stepTitle="La soglia" loading={false} error={null} onSend={() => undefined} onCancel={() => undefined} />,
    )
    expect(html).toContain('La soglia: Cosa non ti torna?')
    expect(html).toContain(t['sheet.send'])
  })

  it('mentre prepara il foglio non si può rimandare e mostra gli errori', () => {
    const html = renderToStaticMarkup(
      <NotUnderstoodPanel strings={t} stepTitle="x" loading error="quota finita" onSend={() => undefined} onCancel={() => undefined} />,
    )
    expect(html).toMatch(/<button[^>]*disabled[^>]*>Il tutor prepara un foglio volante/)
    expect(html).toContain('quota finita')
  })

  it('mostra la lavagnetta con il titolo, la chiusura e da dove si riparte', () => {
    const html = renderToStaticMarkup(
      <SideSheetBoard sheet={sheet} lang="it-IT" strings={t} resumeTitle="La soglia" onClose={() => undefined} />,
    )
    expect(html).toContain('Il sodio, con un’altra immagine')
    expect(html).toContain(t['sheet.close'])
    expect(html).toContain('Poi si riparte da “La soglia”')
    expect(html).toContain('viewBox="0 0 1600 900"')
  })

  it('senza Servizio IA la lezione non offre "Non ho capito"', () => {
    const lesson = toPlayable(SAMPLE_LESSON).lesson
    expect(renderToStaticMarkup(<LessonScreen lesson={lesson} lang="it-IT" strings={t} />)).not.toContain(t.notUnderstood)
  })
})
