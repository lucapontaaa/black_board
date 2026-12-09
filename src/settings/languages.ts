// Lingue in cui il Tutor può spiegare. La voce dipende da quelle installate sul Mac dello Studente.

export interface LessonLanguage {
  /** Codice per la voce, per esempio "it-IT". */
  code: string
  /** Nome nella lingua stessa, mostrato allo Studente e passato al prompt. */
  name: string
}

export const LESSON_LANGUAGES: readonly LessonLanguage[] = [
  { code: 'it-IT', name: 'italiano' },
  { code: 'en-US', name: 'English' },
  { code: 'es-ES', name: 'español' },
  { code: 'fr-FR', name: 'français' },
  { code: 'de-DE', name: 'Deutsch' },
  { code: 'pt-PT', name: 'português' },
  { code: 'nl-NL', name: 'Nederlands' },
  { code: 'pl-PL', name: 'polski' },
  { code: 'ro-RO', name: 'română' },
  { code: 'el-GR', name: 'ελληνικά' },
  { code: 'zh-CN', name: '中文' },
  { code: 'ja-JP', name: '日本語' },
]

export function languageByCode(code: string): LessonLanguage {
  return LESSON_LANGUAGES.find((l) => l.code === code) ?? LESSON_LANGUAGES[0]
}
