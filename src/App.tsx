import { useMemo, useRef, useState } from 'react'
import { AiError, createRouter, type Attachment, type RoutedProgress, type Topic } from './ai/index.ts'
import { IndexedDbStore, newId, type LessonRecord } from './archive/index.ts'
import { SAMPLE_LESSON, toPlayable, type PlayableLesson } from './format/index.ts'
import { SAMPLE_REVIEW, askedQuestions, type ReviewProgress } from './review/index.ts'
import { ReviewScreen } from './review-screen/ReviewScreen.tsx'
import { ArchiveScreen } from './screens/ArchiveScreen.tsx'
import { CLASS_CATALOG, isClassRecord, loadClassLesson } from './catalog/index.ts'
import { ClassLessonsScreen } from './screens/ClassLessonsScreen.tsx'
import { LessonScreen } from './lesson-screen/LessonScreen.tsx'
import { ErrorScreen } from './screens/ErrorScreen.tsx'
import { GeneratingScreen } from './screens/GeneratingScreen.tsx'
import { QuestionScreen, type QuestionInput } from './screens/QuestionScreen.tsx'
import { SettingsScreen } from './screens/SettingsScreen.tsx'
import { languageByCode } from './settings/languages.ts'
import { availableProviders, isReady, loadSettings, saveSettings, type Settings } from './settings/settings.ts'
import { STRINGS, fill, type UiLanguage } from './strings.ts'
import { FigureSourcesScreen } from './figures-screen/FigureSourcesScreen.tsx'
import { tutorById, type TutorId } from './tutors/index.ts'
import { lessonNotes, notesForLesson, readBlocks, shouldAskTopic, type MaterialNotes } from './material/index.ts'
import { TopicsScreen } from './screens/TopicsScreen.tsx'
import type { PreparedMaterial } from './material/job.ts'

// la preparazione dei file (pdf-lib, pdfjs) si carica solo quando serve
const materialJob = () => import('./material/job.ts')

type Screen =
  | { name: 'home' }
  | { name: 'archive' }
  | { name: 'classLessons' }
  | { name: 'figureSources' }
  | { name: 'settings'; then: 'home' | 'question' }
  | { name: 'question'; error?: string }
  | { name: 'generating'; startedAt: number; progress: RoutedProgress | null; stage: string | null }
  | { name: 'topics'; topics: Topic[]; notes: MaterialNotes; request: GenerationRequest }
  | { name: 'error'; message: string; detail?: string; suggestSettings: boolean }
  | { name: 'lesson'; record: LessonRecord; lesson: PlayableLesson; notice?: string; startAtStep?: number }
  | { name: 'review'; record: LessonRecord; lesson: PlayableLesson; loading: boolean; error: string | null }

/** Cosa chiedere al Servizio IA per una Lezione (ripetibile con "Riprova"). */
interface GenerationRequest {
  question: string
  languageCode: string
  tutor: TutorId
  /** Il materiale: da leggere (job) o già letto (notes). */
  material?: MaterialRequest
  /** "Rispiegamelo in un altro modo": la Lezione da non ripetere. */
  differentFrom?: PlayableLesson
}

interface MaterialRequest {
  /** Gli Allegati da salvare con la lezione. */
  attachments: Attachment[]
  /** Il lavoro di lettura: tiene i blocchi già letti, così "Riprova" riparte dal blocco fallito. */
  prepared?: PreparedMaterial
  notes?: MaterialNotes
}

/** La lezione d'esempio come se fosse in Archivio (non si salva): il suo Ripasso è già pronto. */
const SAMPLE_ID = 'sample'
const sampleRecord = (): LessonRecord => ({
  id: SAMPLE_ID,
  savedAt: 0,
  language: 'it-IT',
  question: SAMPLE_LESSON.title,
  lesson: SAMPLE_LESSON,
  provider: 'sample',
  model: '',
  attachments: [],
  review: SAMPLE_REVIEW,
})

/** La Lezione riassunta per l'IA: titolo e parlato dei passi. */
const outlineOf = (lesson: PlayableLesson) => ({
  title: lesson.title,
  steps: lesson.steps.map((s) => ({ title: s.title, speech: s.speech })),
})

export default function App({ lang = 'it' }: { lang?: UiLanguage }) {
  const t = STRINGS[lang]
  const [screen, setScreen] = useState<Screen>({ name: 'home' })
  const [settings, setSettings] = useState<Settings>(() => loadSettings())
  const [question, setQuestion] = useState<QuestionInput>(() => ({
    question: '',
    files: [],
    languageCode: settings.lessonLanguage,
    tutor: settings.tutor,
  }))
  const abortRef = useRef<AbortController | null>(null)
  const lastRequestRef = useRef<GenerationRequest | null>(null)
  const sampleRef = useRef<LessonRecord>(sampleRecord())
  const store = useMemo(() => new IndexedDbStore(), [])

  const openRecord = (record: LessonRecord, startAtStep?: number) =>
    setScreen({ name: 'lesson', record, lesson: toPlayable(record.lesson).lesson, startAtStep })

  /** Salva le modifiche a una Lezione (Ripasso, punteggio); quella d'esempio resta in memoria. */
  const saveRecord = async (record: LessonRecord) => {
    if (record.id === SAMPLE_ID) {
      sampleRef.current = record
      return
    }
    await store.put(record)
  }

  /**
   * Una Lezione di classe entra in "Le mie lezioni" la prima volta che lo Studente la ripassa,
   * fa il quiz o chiede un'altra spiegazione: così punteggi e progressi restano suoi.
   */
  const copyIfClass = (record: LessonRecord) => {
    if (isClassRecord(record.id)) void store.put(record).catch(() => undefined)
  }

  /** Una Lezione di classe già copiata si riapre dalla copia, con i suoi progressi. */
  const openClassLesson = async (path: string) => {
    const id = `class:${path}`
    const copy = await store.get(id).catch(() => undefined)
    openRecord(copy ?? (await loadClassLesson(path)))
  }

  const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error))

  /** Il Ripasso della Lezione: già pronto, oppure chiesto al Servizio IA. */
  const openReview = async (record: LessonRecord, lesson: PlayableLesson) => {
    if (record.review) {
      copyIfClass(record)
      return setScreen({ name: 'review', record, lesson, loading: false, error: null })
    }
    if (!isReady(settings)) return setScreen({ name: 'review', record, lesson, loading: false, error: t['review.noAi'] })
    setScreen({ name: 'review', record, lesson, loading: true, error: null })
    try {
      const ai = createRouter(availableProviders(settings))
      const result = await ai.review({
        lesson: outlineOf(lesson),
        question: record.question,
        language: languageByCode(record.language).name,
        material: record.materialNotes ? notesForLesson(record.materialNotes) : undefined,
      })
      const updated = { ...record, review: result.value }
      setScreen((s) => (s.name === 'review' && s.record.id === record.id ? { ...s, record: updated, loading: false } : s))
      await saveRecord(updated).catch(() => undefined) // un ripasso non salvato si può rigenerare
    } catch (error) {
      setScreen((s) => (s.name === 'review' && s.record.id === record.id ? { ...s, loading: false, error: errorText(error) } : s))
    }
  }

  const updateReview = (record: LessonRecord, change: (r: NonNullable<LessonRecord['review']>) => NonNullable<LessonRecord['review']>) => {
    if (!record.review) return record
    const updated = { ...record, review: change(record.review) }
    setScreen((s) => (s.name === 'review' && s.record.id === record.id ? { ...s, record: updated } : s))
    void saveRecord(updated).catch(() => undefined)
    return updated
  }

  const updateSettings = (next: Settings) => {
    setSettings(next)
    saveSettings(next)
  }

  const evaluatorFor = (lesson: PlayableLesson, langCode: string, tutor: TutorId) => {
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
        tutorStyle: tutorById(tutor).style,
      })
      return result.value
    }
  }

  const explainerFor = (lesson: PlayableLesson, langCode: string, tutor: TutorId, notes?: MaterialNotes | null) => {
    if (!isReady(settings)) return undefined
    const ai = createRouter(availableProviders(settings))
    return async (stepIndex: number, message: string, signal: AbortSignal) => {
      const result = await ai.sideSheet(
        {
          lesson: outlineOf(lesson),
          stepIndex,
          message: message.trim() || '(the student did not say more)',
          language: languageByCode(langCode).name,
          tutorStyle: tutorById(tutor).style,
          material: notes ? notesForLesson(notes) : undefined,
        },
        { signal },
      )
      return { sheet: toPlayable(result.value.lesson).lesson, resumeFromStep: result.value.resumeFromStep }
    }
  }

  const newLesson = () => setScreen(isReady(settings) ? { name: 'question' } : { name: 'settings', then: 'question' })

  const generate = async (input: QuestionInput) => {
    setQuestion(input)
    if (input.tutor !== settings.tutor) updateSettings({ ...settings, tutor: input.tutor })
    let material: MaterialRequest | undefined
    if (input.files.length > 0) {
      setScreen({ name: 'generating', startedAt: Date.now(), progress: null, stage: t['generating.prepare'] })
      try {
        const prepared = await (await materialJob()).prepareMaterial(input.files, availableProviders(settings))
        material = { attachments: prepared.attachments, prepared }
      } catch (error) {
        // un Allegato non valido si corregge nella schermata della Domanda
        return setScreen({ name: 'question', error: errorText(error) })
      }
    }
    await produce({ question: input.question, languageCode: input.languageCode, tutor: input.tutor, material })
  }

  /** "Rispiegamelo in un altro modo": stessa Domanda e stessi Appunti del materiale, un altro approccio (e di solito un altro Tutor). */
  const reexplain = (record: LessonRecord, lesson: PlayableLesson, tutor: TutorId) => {
    copyIfClass(record)
    const material: MaterialRequest | undefined =
      record.materialNotes || record.attachments.length > 0
        ? { attachments: record.attachments, notes: record.materialNotes ?? undefined }
        : undefined
    void produce({ question: record.question || lesson.title, languageCode: record.language, tutor, material, differentFrom: lesson })
  }

  /** Legge il materiale che manca e restituisce gli appunti; null se lo Studente deve scegliere l'Argomento. */
  const readMaterial = async (request: GenerationRequest, controller: AbortController): Promise<string | null> => {
    const material = request.material!
    const ai = createRouter(availableProviders(settings))
    const onProgress = (progress: RoutedProgress) => setScreen((s) => (s.name === 'generating' ? { ...s, progress } : s))
    const stage = (text: string) => setScreen((s) => (s.name === 'generating' ? { ...s, stage: text, progress: null } : s))
    const language = languageByCode(request.languageCode).name
    const options = { signal: controller.signal, onProgress }
    if (!material.notes) {
      // lezione di prima dei materiali lunghi: gli appunti non c'erano, si rileggono gli Allegati
      material.prepared ??= await (await materialJob()).materialFromAttachments(material.attachments, availableProviders(settings))
      const { job, attachmentsFor } = material.prepared
      let current = job.blocks[0]
      try {
        const parts = await readBlocks(job, {
          question: request.question,
          language,
          ai: { readMaterial: (i, o) => ai.readMaterial(i, { ...options, ...o }), condenseNotes: (i, o) => ai.condenseNotes(i, { ...options, ...o }) },
          attachmentsFor,
          signal: controller.signal,
          onBlock: (index, total, block) => {
            current = block
            stage(total > 1 ? fill(t['generating.block'], { label: block.label, index: index + 1, total }) : t['generating.prepare'])
          },
        })
        material.notes = { parts }
      } catch (error) {
        if (error instanceof AiError && current && job.blocks.length > 1) {
          throw new AiError(error.kind, fill(t['generating.blockFailed'], { label: current.label }), {
            status: error.status,
            detail: [error.message, error.detail].filter(Boolean).join('\n'),
          })
        }
        throw error
      }
    }
    const notes = material.notes
    if (shouldAskTopic(notes, request.question)) {
      stage(t['generating.topics'])
      const topics = await ai.topics({ parts: notes.parts, question: '', language }, options)
      if (controller.signal.aborted) return null
      setScreen({ name: 'topics', topics: topics.value, notes, request })
      return null
    }
    if (!notes.topic && !notes.condensed) stage(t['generating.condense'])
    return lessonNotes(notes, {
      question: request.question || notes.topic?.title || '',
      language,
      ai: { readMaterial: (i, o) => ai.readMaterial(i, { ...options, ...o }), condenseNotes: (i, o) => ai.condenseNotes(i, { ...options, ...o }) },
      signal: controller.signal,
    })
  }

  const produce = async (request: GenerationRequest) => {
    lastRequestRef.current = request
    const controller = new AbortController()
    abortRef.current = controller
    setScreen({ name: 'generating', startedAt: Date.now(), progress: null, stage: null })
    try {
      const ai = createRouter(availableProviders(settings))
      const material = request.material ? await readMaterial(request, controller) : undefined
      if (material === null || controller.signal.aborted) return
      setScreen((s) => (s.name === 'generating' ? { ...s, stage: null, progress: null } : s))
      const question = request.question.trim() || request.material?.notes?.topic?.title || ''
      const result = await ai.generateLesson(
        {
          question,
          language: languageByCode(request.languageCode).name,
          tutorStyle: tutorById(request.tutor).style,
          material,
          differentFrom: request.differentFrom ? outlineOf(request.differentFrom) : undefined,
        },
        {
          signal: controller.signal,
          onProgress: (progress) => setScreen((s) => (s.name === 'generating' ? { ...s, progress } : s)),
        },
      )
      if (controller.signal.aborted) return
      // ogni lezione preparata finisce nell'Archivio, con gli Allegati e gli Appunti del materiale
      const record: LessonRecord = {
        id: newId(),
        savedAt: Date.now(),
        language: request.languageCode,
        question,
        lesson: result.value,
        provider: result.provider,
        model: result.model,
        attachments: request.material?.attachments ?? [],
        materialNotes: request.material?.notes ?? null,
        tutor: request.tutor,
        review: null,
      }
      const notice = await store.put(record).then(
        () => undefined,
        (error: unknown) => fill(t['archive.saveFailed'], { error: errorText(error) }),
      )
      setScreen({ name: 'lesson', record, lesson: toPlayable(result.value).lesson, notice })
    } catch (error) {
      if (controller.signal.aborted) return
      const aiError = error instanceof AiError ? error : null
      setScreen({
        name: 'error',
        message: aiError?.message ?? errorText(error),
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
            setQuestion((q) => (q.question || q.files.length > 0 ? q : { ...q, languageCode: next.lessonLanguage }))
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
          stage={screen.stage}
          startedAt={screen.startedAt}
          onCancel={() => {
            abortRef.current?.abort()
            setScreen({ name: 'question' })
          }}
        />
      )
    case 'topics':
      return (
        <TopicsScreen
          strings={t}
          topics={screen.topics}
          parts={screen.notes.parts}
          onChoose={(topic) => {
            const { request, notes } = screen
            void produce({ ...request, material: { ...request.material!, notes: { ...notes, topic } } })
          }}
          onBack={() => setScreen({ name: 'question' })}
        />
      )
    case 'error':
      return (
        <ErrorScreen
          strings={t}
          message={screen.message}
          detail={screen.detail}
          suggestSettings={screen.suggestSettings}
          onRetry={() => (lastRequestRef.current ? void produce(lastRequestRef.current) : void generate(question))}
          onOpenSettings={() => setScreen({ name: 'settings', then: 'question' })}
          onBack={() => setScreen({ name: 'question' })}
        />
      )
    case 'classLessons':
      return (
        <ClassLessonsScreen
          strings={t}
          catalog={CLASS_CATALOG}
          onOpen={(entry) => openClassLesson(entry.path)}
          onBack={() => setScreen({ name: 'home' })}
        />
      )
    case 'figureSources':
      return <FigureSourcesScreen strings={t} onBack={() => setScreen({ name: 'home' })} />
    case 'archive':
      return (
        <ArchiveScreen
          strings={t}
          store={store}
          onOpen={(record) => openRecord(record)}
          onReview={(record) => void openReview(record, toPlayable(record.lesson).lesson)}
          subjects={CLASS_CATALOG.subjects}
          onBack={() => setScreen({ name: 'home' })}
        />
      )
    case 'review': {
      const { record, lesson } = screen
      const langName = languageByCode(record.language).name
      const ai = isReady(settings) ? createRouter(availableProviders(settings)) : null
      return (
        <ReviewScreen
          strings={t}
          lesson={lesson}
          review={record.review ?? null}
          loading={screen.loading}
          error={screen.error}
          onRetry={() => void openReview(record, lesson)}
          onBack={() => setScreen({ name: 'lesson', record, lesson })}
          onReviewStep={(step) => setScreen({ name: 'lesson', record, lesson, startAtStep: step })}
          onProgress={(progress: ReviewProgress) => updateReview(record, (r) => ({ ...r, progress }))}
          onMoreQuiz={
            ai && record.review
              ? async () => {
                  const result = await ai.moreQuiz({
                    lesson: outlineOf(lesson),
                    question: record.question,
                    language: langName,
                    avoid: askedQuestions(record.review!.quiz),
                  })
                  // le carte non sapute erano del quiz vecchio; l'ultimo punteggio resta
                  updateReview(record, (r) => ({ ...r, quiz: result.value, progress: { ...r.progress, unknownCards: [] } }))
                }
              : undefined
          }
          evaluateOpen={
            ai
              ? async (step, q, expectedAnswer, answer) =>
                  (
                    await ai.evaluateAnswer({
                      lesson: outlineOf(lesson),
                      stepIndex: step,
                      question: q,
                      expectedAnswer,
                      hint: '',
                      answer,
                      attempt: 2,
                      language: langName,
                    })
                  ).value
              : undefined
          }
        />
      )
    }
    case 'lesson':
      return (
        <LessonScreen
          key={`${screen.record.id}-${screen.startAtStep ?? ''}`}
          lesson={screen.lesson}
          lang={screen.record.language}
          tutor={tutorById(screen.record.tutor)}
          strings={t}
          notice={screen.notice}
          startAtStep={screen.startAtStep}
          onReview={() => void openReview(screen.record, screen.lesson)}
          onReexplain={isReady(settings) ? (tutor) => reexplain(screen.record, screen.lesson, tutor) : undefined}
          socratic={settings.socratic}
          onSocraticChange={(socratic) => updateSettings({ ...settings, socratic })}
          evaluate={evaluatorFor(screen.lesson, screen.record.language, tutorById(screen.record.tutor).id)}
          explain={explainerFor(screen.lesson, screen.record.language, tutorById(screen.record.tutor).id, screen.record.materialNotes)}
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
            <button type="button" className="home-secondary" onClick={() => setScreen({ name: 'archive' })}>
              {t.myLessons}
            </button>
            <button type="button" className="home-secondary" onClick={() => setScreen({ name: 'classLessons' })}>
              {t.classLessons}
            </button>
            <button type="button" className="home-secondary" onClick={() => openRecord(sampleRef.current)}>
              {t.trySample}
            </button>
          </p>
          <p>
            <button type="button" className="link-button" onClick={() => setScreen({ name: 'settings', then: 'home' })}>
              ⚙ {t.settings}
            </button>
            {' · '}
            <button type="button" className="link-button" onClick={() => setScreen({ name: 'figureSources' })}>
              {t['figures.sources']}
            </button>
          </p>
        </main>
      )
  }
}
