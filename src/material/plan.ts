// Divisione del materiale in blocchi da leggere uno alla volta: funzioni pure, testabili senza browser.

/** Un file scelto dallo Studente, già esaminato (per i PDF: numero di pagine). */
export interface SourceFile {
  name: string
  mimeType: string
  bytes: number
  /** Solo PDF. */
  pageCount?: number
  /** Solo PDF: pagine da leggere (da 1, estremi inclusi); assente = tutte. */
  range?: [number, number]
}

export type Block =
  /** Pagine di un PDF, mandate come PDF. */
  | { kind: 'pdf'; file: number; from: number; to: number; label: string }
  /** Pagine di un PDF trasformate in immagini, per i servizi che leggono solo immagini. */
  | { kind: 'pdf-images'; file: number; from: number; to: number; label: string }
  /** Foto, così come sono (già rimpicciolite). */
  | { kind: 'photos'; files: number[]; label: string }

export interface BlockLimits {
  /** Pagine di PDF per blocco. */
  pdfPages: number
  /** Dimensione massima stimata di un blocco PDF, in byte (prima del base64). */
  pdfBytes: number
  /** Immagini per blocco (pagine trasformate o foto). */
  images: number
  /** true se nessun servizio disponibile legge i PDF: le pagine diventano immagini. */
  pdfAsImages: boolean
}

/** 30 pagine stanno nei limiti di tutti i servizi che leggono PDF; 14 MB in base64 restano sotto i 20 MB di Gemini. */
export const DEFAULT_LIMITS: BlockLimits = { pdfPages: 30, pdfBytes: 14 * 1024 * 1024, images: 20, pdfAsImages: false }

const isPdf = (f: SourceFile) => f.mimeType === 'application/pdf'

/** L'intervallo di pagine valido per un PDF, dentro 1..pageCount. */
export function pageRange(f: SourceFile): [number, number] {
  const n = Math.max(1, f.pageCount ?? 1)
  const [a, b] = f.range ?? [1, n]
  const from = Math.min(Math.max(1, Math.round(a)), n)
  const to = Math.min(Math.max(from, Math.round(b)), n)
  return [from, to]
}

/** "slide.pdf, pagine 31–60 di 120" / "foto: a.jpg, b.jpg". */
const pdfLabel = (f: SourceFile, from: number, to: number) =>
  `${f.name}, ${from === to ? `pagina ${from}` : `pagine ${from}–${to}`} di ${f.pageCount ?? to}`

export function planBlocks(files: readonly SourceFile[], limits: BlockLimits = DEFAULT_LIMITS): Block[] {
  const blocks: Block[] = []
  let photos: number[] = []
  const flushPhotos = () => {
    for (let i = 0; i < photos.length; i += limits.images) {
      const group = photos.slice(i, i + limits.images)
      blocks.push({ kind: 'photos', files: group, label: `foto: ${group.map((k) => files[k].name).join(', ')}` })
    }
    photos = []
  }
  files.forEach((f, k) => {
    if (!isPdf(f)) return void photos.push(k)
    flushPhotos()
    const [from, to] = pageRange(f)
    let size: number
    if (limits.pdfAsImages) size = limits.images
    else {
      const perPage = f.bytes / Math.max(1, f.pageCount ?? 1)
      size = Math.max(1, Math.min(limits.pdfPages, Math.floor(limits.pdfBytes / Math.max(1, perPage))))
    }
    for (let p = from; p <= to; p += size) {
      const end = Math.min(to, p + size - 1)
      blocks.push({ kind: limits.pdfAsImages ? 'pdf-images' : 'pdf', file: k, from: p, to: end, label: pdfLabel(f, p, end) })
    }
  })
  flushPhotos()
  return blocks
}

/** "31-60", "31–60", "31 - 60", "45" → [31, 60] / [45, 45]; vuoto o non valido → null. */
export function parseRange(text: string): [number, number] | null {
  const m = text.trim().match(/^(\d+)\s*(?:[-–—]\s*(\d+))?$/)
  if (!m) return null
  const a = Number(m[1])
  const b = m[2] ? Number(m[2]) : a
  return a >= 1 && b >= a ? [a, b] : null
}
