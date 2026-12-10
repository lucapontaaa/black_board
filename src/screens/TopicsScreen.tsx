// Materiale lungo senza domanda: lo Studente sceglie l'Argomento della lezione.
import type { Topic } from '../ai/index.ts'
import type { NotesPart } from '../material/index.ts'
import type { Strings } from '../strings.ts'

export interface TopicsScreenProps {
  strings: Strings
  topics: readonly Topic[]
  parts: readonly NotesPart[]
  onChoose: (topic: Topic) => void
  onBack: () => void
}

/** Da dove viene un Argomento: le etichette delle sue parti, senza il nome del file se è sempre lo stesso. */
const where = (topic: Topic, parts: readonly NotesPart[]) => topic.parts.map((i) => parts[i]?.label).filter(Boolean).join(' · ')

export function TopicsScreen({ strings: t, topics, parts, onChoose, onBack }: TopicsScreenProps) {
  return (
    <main className="page topics-page">
      <button type="button" className="link-button" onClick={onBack}>
        {t.back}
      </button>
      <h1 className="page-title">{t['topics.title']}</h1>
      <p className="muted">{t['topics.intro']}</p>
      <ul className="topics-list">
        {topics.map((topic) => (
          <li key={topic.title}>
            <button type="button" className="topic-card" onClick={() => onChoose(topic)}>
              <strong>{topic.title}</strong>
              <span className="field-note">{where(topic, parts)}</span>
            </button>
          </li>
        ))}
      </ul>
    </main>
  )
}
