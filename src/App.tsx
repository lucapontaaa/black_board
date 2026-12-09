import { STRINGS, type UiLanguage } from './strings.ts'

export default function App({ lang = 'it' }: { lang?: UiLanguage }) {
  const t = STRINGS[lang]
  return (
    <main className="home">
      <h1 className="title">BLACK_BOARD</h1>
      <p className="tagline">{t.tagline}</p>
      <p className="note">{t.comingSoon}</p>
    </main>
  )
}
