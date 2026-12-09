// Testi dell'interfaccia. L'italiano è la lingua di partenza; l'inglese è predisposto.
export const STRINGS = {
  it: {
    tagline: 'Lezioni alla lavagna, spiegate passo dopo passo.',
    comingSoon: 'Il sito è in costruzione.',
  },
  en: {
    tagline: 'Whiteboard lessons, explained step by step.',
    comingSoon: 'The site is under construction.',
  },
} as const

export type UiLanguage = keyof typeof STRINGS
