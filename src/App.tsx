import { useMemo, useState } from 'react'
import { SAMPLE_LESSON, toPlayable } from './format/index.ts'
import { LessonScreen } from './lesson-screen/LessonScreen.tsx'
import { STRINGS, type UiLanguage } from './strings.ts'

type Screen = { name: 'home' } | { name: 'sample' }

export default function App({ lang = 'it' }: { lang?: UiLanguage }) {
  const t = STRINGS[lang]
  const [screen, setScreen] = useState<Screen>({ name: 'home' })
  const sample = useMemo(() => toPlayable(SAMPLE_LESSON).lesson, [])

  if (screen.name === 'sample') {
    return <LessonScreen lesson={sample} lang="it-IT" strings={t} onBack={() => setScreen({ name: 'home' })} />
  }
  return (
    <main className="home">
      <h1 className="title">BLACK_BOARD</h1>
      <p className="tagline">{t.tagline}</p>
      <p className="note">{t.comingSoon}</p>
      <p>
        <button type="button" className="home-cta" onClick={() => setScreen({ name: 'sample' })}>
          {t.trySample}
        </button>
      </p>
    </main>
  )
}
