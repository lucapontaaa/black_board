// I Tutor: tre personaggi predefiniti che si distinguono per Stile di insegnamento e voce.
import { isPremium, type VoiceInfo } from '../voice/voices.ts'

export type TutorId = 'marta' | 'leo' | 'sara'

export interface Tutor {
  id: TutorId
  name: string
  emoji: string
  /** Velocità del parlato: poco diversa da 1, perché il parlato resti naturale. Il tono non si tocca. */
  rate: number
  /** Voci di sistema preferite per lingua (codice a due lettere), dalla migliore; si confronta l'inizio del nome. */
  voices: Partial<Record<string, readonly string[]>>
  /** Stile di insegnamento, da aggiungere ai prompt di ciò che il Tutor dice. */
  style: string
}

// Voci preferite in ordine. Dopo quelle di qualità vengono le voci di sistema che macOS ha quasi sempre
// (Reed, Eddy, Flo, Shelley…): così Leo resta una voce maschile e i tre Tutor restano distinti anche
// sui Mac dove Luca, Paola o Federica non sono installate.
export const TUTORS: readonly Tutor[] = [
  {
    id: 'marta',
    name: 'Marta',
    emoji: '📐',
    rate: 0.97,
    voices: { it: ['Alice', 'Federica', 'Emma', 'Flo', 'Sandy'], en: ['Samantha', 'Karen', 'Serena', 'Flo', 'Sandy'] },
    style:
      'You are Marta, a RIGOROUS tutor. You give precise definitions and the correct terminology, you build the topic in a clear logical order and you state exactly what holds and under which conditions. Warm but exact.',
  },
  {
    id: 'leo',
    name: 'Leo',
    emoji: '💡',
    rate: 1.0,
    voices: { it: ['Luca', 'Reed', 'Eddy', 'Rocko'], en: ['Daniel', 'Evan', 'Nathan', 'Aaron', 'Reed', 'Eddy'] },
    style:
      'You are Leo, an INTUITIVE tutor. You start from an everyday analogy or a concrete example and only then reach the formal idea, so the student first sees WHY it works. Friendly and curious.',
  },
  {
    id: 'sara',
    name: 'Sara',
    emoji: '🎯',
    rate: 1.03,
    voices: { it: ['Paola', 'Silvia', 'Shelley', 'Sandy'], en: ['Ava', 'Zoe', 'Moira', 'Shelley', 'Sandy'] },
    style:
      'You are Sara, an ESSENTIAL tutor. You go straight to the concepts that matter for the exam, with few steps and no digressions, and you point out the classic mistakes to avoid. Calm and to the point.',
  },
]

export const DEFAULT_TUTOR: TutorId = 'marta'

export const isTutorId = (v: unknown): v is TutorId => TUTORS.some((t) => t.id === v)

/** Il Tutor con questo id; un id sconosciuto (file vecchi o di altri) dà quello predefinito. */
export const tutorById = (id: unknown): Tutor => TUTORS.find((t) => t.id === id) ?? TUTORS[0]

/** "Rispiegamelo in un altro modo" propone il Tutor successivo. */
export const nextTutor = (id: TutorId): Tutor => TUTORS[(TUTORS.findIndex((t) => t.id === id) + 1) % TUTORS.length]

/**
 * Le voci già ordinate da `rankVoices`, riordinate per il Tutor: prima le sue voci preferite di alta
 * qualità, poi le altre di alta qualità, poi le sue preferite normali, poi il resto.
 * Conta prima la fluidità, poi la riconoscibilità del personaggio.
 */
export function voicesForTutor<T extends VoiceInfo>(tutor: Tutor, ranked: readonly T[], lang: string): T[] {
  const preferred = tutor.voices[lang.slice(0, 2).toLowerCase()] ?? []
  const prefIndex = (v: T) => {
    const i = preferred.findIndex((name) => v.name.startsWith(name))
    return i < 0 ? preferred.length : i
  }
  const score = (v: T) => (isPremium(v) ? 0 : 2) + (prefIndex(v) < preferred.length ? 0 : 1)
  return ranked
    .map((v, i) => ({ v, i }))
    .sort((a, b) => score(a.v) - score(b.v) || prefIndex(a.v) - prefIndex(b.v) || a.i - b.i)
    .map(({ v }) => v)
}
