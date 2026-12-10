// Appunti del materiale: un pezzo per blocco, con la parte da cui viene, uniti nell'ordine del materiale.

export interface NotesPart {
  /** Da dove viene: "slide.pdf, pagine 31–60 di 120". */
  label: string
  notes: string
}

export interface MaterialNotes {
  parts: NotesPart[]
  /** Appunti condensati intorno alla domanda, se gli appunti uniti erano troppo lunghi. */
  condensed?: string
  /** L'Argomento scelto dallo Studente (materiale lungo senza domanda). */
  topic?: { title: string; parts: number[] }
}

/** Oltre questa lunghezza (caratteri) gli appunti uniti si condensano prima di scrivere la lezione. */
export const MAX_NOTES_CHARS = 60_000
/** Con materiale lungo e senza domanda si propongono gli Argomenti: più di una parte o appunti lunghi. */
export const TOPICS_FROM_CHARS = 12_000

export const joinParts = (parts: readonly NotesPart[]) => parts.map((p) => `[${p.label}]\n${p.notes}`).join('\n\n')

/** Gli appunti da dare a chi scrive la lezione: quelli dell'Argomento scelto, o condensati, o tutti. */
export function notesForLesson(m: MaterialNotes): string {
  if (m.topic) return joinParts(m.topic.parts.map((i) => m.parts[i]).filter((p) => p !== undefined))
  return m.condensed ?? joinParts(m.parts)
}

export const needsCondensing = (m: MaterialNotes) => !m.topic && joinParts(m.parts).length > MAX_NOTES_CHARS

export const isLong = (m: MaterialNotes) => m.parts.length > 1 || joinParts(m.parts).length > TOPICS_FROM_CHARS

/** Lettura tollerante degli appunti salvati (Archivio, file di lezione). */
export function parseMaterialNotes(v: unknown): MaterialNotes | null {
  if (typeof v !== 'object' || v === null) return null
  const o = v as Record<string, unknown>
  const parts = Array.isArray(o.parts)
    ? o.parts
        .filter((p): p is Record<string, unknown> => typeof p === 'object' && p !== null)
        .map((p) => ({ label: String(p.label ?? ''), notes: String(p.notes ?? '') }))
        .filter((p) => p.notes.trim())
    : []
  if (parts.length === 0) return null
  const out: MaterialNotes = { parts }
  if (typeof o.condensed === 'string' && o.condensed.trim()) out.condensed = o.condensed
  const t = o.topic as Record<string, unknown> | undefined
  if (t && typeof t.title === 'string' && Array.isArray(t.parts)) {
    const ps = t.parts.filter((n): n is number => Number.isInteger(n) && n >= 0 && n < parts.length)
    if (ps.length) out.topic = { title: t.title, parts: ps }
  }
  return out
}
