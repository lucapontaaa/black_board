// Una Figura della Libreria: contorni già semplificati in un riquadro proprio (larghezza 1000),
// Parti con nome e punto a cui puntare, Fonte dell'immagine da cui è ricavata.

export interface Names {
  it: string
  en: string
}

export interface FigureStroke {
  /** Coordinate piatte x0, y0, x1, y1… nel riquadro della Figura. */
  points: number[]
  closed: boolean
}

export interface FigurePart {
  /** Nome stabile in inglese, minuscole e trattini: "corpus-callosum". */
  id: string
  name: Names
  /** Dove punta la freccia di un'etichetta. */
  anchor: [number, number]
  /** Contorno chiuso da campire quando la Parte si evidenzia; null: un'ellisse attorno all'ancora. */
  region: number[] | null
}

export interface FigureSource {
  /** Pagina del file su Wikimedia Commons. */
  url: string
  author: string
  license: string
  licenseUrl: string
  /** Cosa è stato cambiato rispetto all'originale. */
  modified: string
}

export interface Figure {
  id: string
  title: Names
  /** Altri nomi con cui l'IA può cercarla. */
  aliases: string[]
  width: number
  height: number
  strokes: FigureStroke[]
  parts: FigurePart[]
  source: FigureSource
}

export class FigureFormatError extends Error {
  override name = 'FigureFormatError'
}

/** Licenze ammesse nella Libreria: niente ShareAlike (deciso nella Libreria di figure). */
export const isAllowedLicense = (license: string) => !/\bSA\b|share.?alike/i.test(license) && license.trim() !== ''

const isNumbers = (v: unknown): v is number[] => Array.isArray(v) && v.every((n) => typeof n === 'number' && Number.isFinite(n))

/** Controlla un file della Libreria: lo usano i test e lo strumento che prepara le Figure. */
export function checkFigure(f: Figure): string[] {
  const problems: string[] = []
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(f.id)) problems.push(`id "${f.id}" non è in minuscole e trattini`)
  if (!(f.width > 0 && f.height > 0)) problems.push('dimensioni non valide')
  if (!f.title.it || !f.title.en) problems.push('manca il titolo in italiano o in inglese')
  if (f.strokes.length === 0) problems.push('nessun contorno')
  f.strokes.forEach((s, i) => {
    if (!isNumbers(s.points) || s.points.length < 4 || s.points.length % 2) problems.push(`contorno ${i} non valido`)
  })
  const ids = new Set<string>()
  for (const p of f.parts) {
    if (ids.has(p.id)) problems.push(`parte "${p.id}" ripetuta`)
    ids.add(p.id)
    if (!p.name.it || !p.name.en) problems.push(`parte "${p.id}" senza nome in italiano o in inglese`)
    const [x, y] = p.anchor
    if (!(x >= 0 && x <= f.width && y >= 0 && y <= f.height)) problems.push(`ancora di "${p.id}" fuori dalla figura`)
    if (p.region && (!isNumbers(p.region) || p.region.length < 6)) problems.push(`regione di "${p.id}" non valida`)
  }
  if (!isAllowedLicense(f.source.license)) problems.push(`licenza "${f.source.license}" non ammessa`)
  if (!f.source.url || !f.source.author || !f.source.licenseUrl && !/public domain|pd|cc0/i.test(f.source.license)) {
    problems.push('fonte incompleta')
  }
  return problems
}

/** Riga di attribuzione: "Patrick J. Lynch, CC BY 2.5 (modificata)". */
export function creditLine(source: FigureSource, modifiedWord: string): string {
  return `${source.author}, ${source.license} (${modifiedWord})`
}

/** Punto dentro un poligono (coordinate piatte): serve a scegliere la regione di una Parte. */
export function pointInPolygon(x: number, y: number, flat: readonly number[]): boolean {
  let inside = false
  for (let i = 0, j = flat.length - 2; i < flat.length; j = i, i += 2) {
    const [xi, yi, xj, yj] = [flat[i], flat[i + 1], flat[j], flat[j + 1]]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}

export function polygonArea(flat: readonly number[]): number {
  let area = 0
  for (let i = 0, j = flat.length - 2; i < flat.length; j = i, i += 2) area += (flat[j] + flat[i]) * (flat[j + 1] - flat[i + 1])
  return Math.abs(area / 2)
}
