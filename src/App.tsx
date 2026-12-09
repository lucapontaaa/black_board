import { useMemo, useRef, useState } from 'react'
import { AiError, createRouter, fileToAttachment, type RoutedProgress } from './ai/index.ts'
import { SAMPLE_LESSON, toPlayable, type PlayableLesson } from './format/index.ts'
import { LessonScreen } from './lesson-screen/LessonScreen.tsx'
import { ErrorScreen } from './screens/ErrorScreen.tsx'
import { GeneratingScreen } from './screens/GeneratingScreen.tsx'
import { QuestionScreen, type QuestionInput } from './screens/QuestionScreen.tsx'
import { SettingsScreen } from './screens/SettingsScreen.tsx'
import { languageByCode } from './settings/languages.ts'
import { availableProviders, isReady, loadSettings, saveSettings, type Settings } from './settings/settings.ts'
import { STRINGS, type UiLanguage } from './strings.ts'

type Screen =
  | { name: 'home' }
  | { name: 'settings'; then: 'home' | 'question' }
  | { name: 'question'; error?: string }
  | { name: 'generating'; startedAt: number; progress: RoutedProgress | null }
  | { name: 'error'; message: string; detail?: string; suggestSettings: boolean }
  | { name: 'lesson'; lesson: PlayableLesson; lang: string }

/** La Lezione riassunta per l'IA: titolo e parlato dei passi. */
const outlineOf = (lesson: PlayableLesson) => ({
  title: lesson.title,
  steps: lesson.steps.map((s) => ({ title: s.title, speech: s.speech })),
})

export default function App({ lang = 'it' }: { lang?: UiLanguage }) {
  const t = STRINGS[lang]
  const [screen, setScreen] = useState<Screen>({ name: 'home' })
  const [settings, setSettings] = useState<Settings>(() => loadSettings())
  const [question, setQuestion] = useState<QuestionInput>(() => ({ question: '', file: null, languageCode: settings.lessonLanguage }))
  const abortRef = useRef<AbortController | null>(null)
  const sample = useMemo(() => toPlayable(SAMPLE_LESSON).lesson, [])

  const updateSettings = (next: Settings) => {
    setSettings(next)
    saveSettings(next)
  }

  const evaluatorFor = (lesson: PlayableLesson, langCode: string) => {
    if (!isReady(settings)) return undefined
    const ai = createRouter(availableProviders(settings))
    return async (stepIndex: number, answer: string, attempt: 1 | 2) => {
      const key = lesson.steps[stepIndex].key
      if (!key) throw new Error('Questo passo non ha una domanda.')
      const result = await ai.evaluateAnswer({
        lesson: outlineOf(lesson),
        stepIndex,
        question: key.question,
        expectedAnswer: key.expectedAnswer,
        hint: key.hint,
        answer,
        attempt,
        language: languageByCode(langCode).name,
      })
      return result.value
    }
  }

  const explainerFor = (lesson: PlayableLesson, langCode: string) => {
    if (!isReady(settings)) return undefined
    const ai = createRouter(availableProviders(settings))
    return async (stepIndex: number, message: string, signal: AbortSignal) => {
      const result = await ai.sideSheet(
        { lesson: outlineOf(lesson), stepIndex, message: message.trim() || '(the student did not say more)', language: languageByCode(langCode).name },
        { signal },
      )
      return { sheet: toPlayable(result.value.lesson).lesson, resumeFromStep: result.value.resumeFromStep }
    }
  }

  const newLesson = () => setScreen(isReady(settings) ? { name: 'question' } : { name: 'settings', then: 'question' })

  const generate = async (input: QuestionInput) => {
    setQuestion(input)
    const controller = new AbortController()
    abortRef.current = controller
    setScreen({ name: 'generating', startedAt: Date.now(), progress: null })
    try {
      const attachment = input.file ? await fileToAttachment(input.file) : undefined
      const ai = createRouter(availableProviders(settings))
      const result = await ai.generateLesson(
        { question: input.question, language: languageByCode(input.languageCode).name, attachment },
        {
          signal: controller.signal,
          onProgress: (progress) => setScreen((s) => (s.name === 'generating' ? { ...s, progress } : s)),
        },
      )
      if (controller.signal.aborted) return
      setScreen({ name: 'lesson', lesson: toPlayable(result.value).lesson, lang: input.languageCode })
    } catch (error) {
      if (controller.signal.aborted) return
      const aiError = error instanceof AiError ? error : null
      // un Allegato non valido si corregge nella schermata della Domanda
      if (!aiError && error instanceof Error) return setScreen({ name: 'question', error: error.message })
      setScreen({
        name: 'error',
        message: aiError?.message ?? String(error),
        detail: aiError?.detail,
        suggestSettings: aiError?.kind === 'auth' || aiError?.kind === 'unsupported',
      })
    } finally {
      if (abortRef.current === controller) abortRef.current = null
    }
  }

  switch (screen.name) {
    case 'settings':
      return (
        <SettingsScreen
          settings={settings}
          strings={t}
          onBack={() => setScreen({ name: 'home' })}
          onSave={(next) => {
            updateSettings(next)
            setQuestion((q) => (q.question || q.file ? q : { ...q, languageCode: next.lessonLanguage }))
            setScreen(screen.then === 'question' ? { name: 'question' } : { name: 'home' })
          }}
        />
      )
    case 'question':
      return (
        <QuestionScreen
          strings={t}
          available={availableProviders(settings)}
          initial={question}
          error={screen.error}
          onSubmit={(input) => void generate(input)}
          onOpenSettings={() => setScreen({ name: 'settings', then: 'question' })}
          onBack={() => setScreen({ name: 'home' })}
        />
      )
    case 'generating':
      return (
        <GeneratingScreen
          strings={t}
          question={question.question}
          progress={screen.progress}
          startedAt={screen.startedAt}
          onCancel={() => {
            abortRef.current?.abort()
            setScreen({ name: 'question' })
          }}
        />
      )
    case 'error':
      return (
        <ErrorScreen
          strings={t}
          message={screen.message}
          detail={screen.detail}
          suggestSettings={screen.suggestSettings}
          onRetry={() => void generate(question)}
          onOpenSettings={() => setScreen({ name: 'settings', then: 'question' })}
          onBack={() => setScreen({ name: 'question' })}
        />
      )
    case 'lesson':
      return (
        <LessonScreen
          lesson={screen.lesson}
          lang={screen.lang}
          strings={t}
          socratic={settings.socratic}
          onSocraticChange={(socratic) => updateSettings({ ...settings, socratic })}
          evaluate={evaluatorFor(screen.lesson, screen.lang)}
          explain={explainerFor(screen.lesson, screen.lang)}
          onBack={() => setScreen({ name: 'home' })}
        />
      )
    case 'home':
      return (
        <main className="home">
          <h1 className="title">BLACK_BOARD</h1>
          <p className="tagline">{t.tagline}</p>
          <p className="home-actions">
            <button type="button" className="home-cta" onClick={newLesson}>
              {t.newLesson}
            </button>
            <button type="button" className="home-secondary" onClick={() => setScreen({ name: 'lesson', lesson: sample, lang: 'it-IT' })}>
              {t.trySample}
            </button>
          </p>
          <p>
            <button type="button" className="link-button" onClick={() => setScreen({ name: 'settings', then: 'home' })}>
              ⚙ {t.settings}
            </button>
          </p>
        </main>
      )
  }
}
