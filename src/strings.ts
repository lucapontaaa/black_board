// Testi dell'interfaccia. L'italiano è la lingua di partenza; l'inglese è predisposto.

const it = {
  tagline: 'Lezioni alla lavagna, spiegate passo dopo passo.',
  comingSoon: 'Il sito è in costruzione: per ora puoi provare la lezione d’esempio.',
  trySample: '▶ Prova la lezione d’esempio',
  back: '← Indietro',
  plan: 'Piano della lezione',
  start: '▶ Inizia',
  restart: '↺ Ricomincia',
  pause: '⏸ Pausa',
  resume: '⏵ Riprendi',
  next: 'Avanti →',
  modeContinuous: 'Continua',
  modeInteractive: 'Interattiva',
  mode: 'Modalità',
  voice: 'Voce del tutor',
  noVoice: 'Nessuna voce per questa lingua',
  notUnderstood: 'Non ho capito questo passo',
  premiumHint:
    'Per una voce più naturale scarica una voce “Premium” o “Migliorata” da Impostazioni di Sistema → Accessibilità → Contenuti letti → Voce di sistema → Gestisci voci, poi ricarica la pagina.',
  pressStart: 'Premi “Inizia”: il tutor spiega e disegna alla lavagna.',
  shortcuts: 'Spazio: pausa/riprendi · →: avanti',
  'status.ready': 'pronto',
  'status.speaking': 'il tutor spiega',
  'status.drawing': 'il tutor finisce di disegnare',
  'status.paused': 'in pausa',
  'status.waiting': 'premi “Avanti” quando sei pronto',
  'status.question': 'tocca a te: rifletti sulla domanda',
  'status.socratic': 'tocca a te: prima di vedere il passo, prova a rispondere',
  'status.finished': 'lezione finita',
}

export type Strings = { [K in keyof typeof it]: string }

const en: Strings = {
  tagline: 'Whiteboard lessons, explained step by step.',
  comingSoon: 'The site is under construction: for now you can try the sample lesson.',
  trySample: '▶ Try the sample lesson',
  back: '← Back',
  plan: 'Lesson plan',
  start: '▶ Start',
  restart: '↺ Restart',
  pause: '⏸ Pause',
  resume: '⏵ Resume',
  next: 'Next →',
  modeContinuous: 'Continuous',
  modeInteractive: 'Interactive',
  mode: 'Mode',
  voice: 'Tutor voice',
  noVoice: 'No voice for this language',
  notUnderstood: 'I didn’t get this step',
  premiumHint:
    'For a more natural voice, download a “Premium” or “Enhanced” voice in System Settings → Accessibility → Spoken Content → System Voice → Manage Voices, then reload the page.',
  pressStart: 'Press “Start”: the tutor explains and draws on the board.',
  shortcuts: 'Space: pause/resume · →: next',
  'status.ready': 'ready',
  'status.speaking': 'the tutor is explaining',
  'status.drawing': 'the tutor is finishing the drawing',
  'status.paused': 'paused',
  'status.waiting': 'press “Next” when you are ready',
  'status.question': 'your turn: think about the question',
  'status.socratic': 'your turn: try to answer before seeing the step',
  'status.finished': 'lesson finished',
}

export const STRINGS: Record<'it' | 'en', Strings> = { it, en }

export type UiLanguage = keyof typeof STRINGS
