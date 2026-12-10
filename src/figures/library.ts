// La Libreria di figure: i file in `library/`, preparati con lo strumento in `tool/`.
import type { Figure, FigurePart } from './figure.ts'

const files = import.meta.glob<Figure>('./library/*.json', { eager: true, import: 'default' })

export const FIGURES: readonly Figure[] = Object.values(files).sort((a, b) => a.id.localeCompare(b.id))

export const figureById = (id: string): Figure | undefined => FIGURES.find((f) => f.id === id.trim())

const normalize = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '')

/** I modi di chiamare una Parte: "Giro precentrale (corteccia motoria primaria)" vale anche "giro precentrale" e "corteccia motoria primaria". */
const partNames = (p: FigurePart): string[] =>
  [p.id, p.name.it, p.name.en].flatMap((n) => {
    const inner = n.match(/\(([^)]*)\)/)?.[1]
    return [n, n.replace(/\([^)]*\)/, ''), ...(inner ? [inner] : [])].map(normalize).filter(Boolean)
  })

/** Una Parte per id o, se l'IA ha scritto il nome, per nome italiano o inglese. */
export function findPart(figure: Figure, wanted: string): FigurePart | undefined {
  const key = normalize(wanted)
  if (!key) return undefined
  return figure.parts.find((p) => p.id === wanted.trim()) ?? figure.parts.find((p) => partNames(p).includes(key))
}

/** Elenco per il prompt: id, titolo, proporzioni e Parti di ogni Figura. */
export function figuresForPrompt(figures: readonly Figure[] = FIGURES): string {
  return figures
    .map((f) => {
      const parts = f.parts.map((p) => `${p.id} (${p.name.en})`).join(', ')
      const ratio = (f.height / f.width).toFixed(2)
      return `- ${f.id}: ${f.title.en}; height = width × ${ratio}; parts: ${parts}`
    })
    .join('\n')
}
