// Preparazione del materiale nel browser: foto rimpicciolite, PDF divisi in blocchi o trasformati in immagini.
// Le librerie PDF si caricano solo quando lo Studente allega un PDF.
import type { Attachment } from '../ai/index.ts'
import { bytesToBase64 } from '../ai/attachment.ts'
import type { Block } from './plan.ts'

/** Lato lungo delle foto e delle pagine trasformate in immagini: il testo resta leggibile. */
export const IMAGE_SIDE = 2000
const JPEG_QUALITY = 0.85

async function toJpeg(source: CanvasImageSource, width: number, height: number): Promise<Attachment> {
  const k = Math.min(1, IMAGE_SIDE / Math.max(width, height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(width * k))
  canvas.height = Math.max(1, Math.round(height * k))
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#fff' // le PNG trasparenti diventerebbero nere
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height)
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('immagine non convertita'))), 'image/jpeg', JPEG_QUALITY),
  )
  return { mimeType: 'image/jpeg', data: bytesToBase64(new Uint8Array(await blob.arrayBuffer())) }
}

/** Una foto rimpicciolita in JPEG (lato lungo al massimo IMAGE_SIDE). */
export async function shrinkPhoto(file: Blob & { name?: string }): Promise<Attachment> {
  const bitmap = await createImageBitmap(file)
  try {
    return { ...(await toJpeg(bitmap, bitmap.width, bitmap.height)), name: file.name }
  } finally {
    bitmap.close()
  }
}

const pdfLib = () => import('pdf-lib')

/** Numero di pagine di un PDF. */
export async function countPages(bytes: Uint8Array): Promise<number> {
  const { PDFDocument } = await pdfLib()
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false })
  return doc.getPageCount()
}

/** Un nuovo PDF con le pagine from..to (da 1). */
export async function extractPages(bytes: Uint8Array, from: number, to: number): Promise<Uint8Array> {
  const { PDFDocument } = await pdfLib()
  const source = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false })
  const out = await PDFDocument.create()
  const pages = await out.copyPages(source, Array.from({ length: to - from + 1 }, (_, i) => from - 1 + i))
  for (const p of pages) out.addPage(p)
  return out.save()
}

async function pdfjs() {
  const lib = await import('pdfjs-dist')
  const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url')
  lib.GlobalWorkerOptions.workerSrc = worker.default
  return lib
}

/** Le pagine from..to (da 1) come immagini JPEG. */
export async function renderPages(bytes: Uint8Array, from: number, to: number): Promise<Attachment[]> {
  const lib = await pdfjs()
  const task = lib.getDocument({ data: bytes.slice() })
  const doc = await task.promise
  try {
    const out: Attachment[] = []
    for (let n = from; n <= to; n++) {
      const page = await doc.getPage(n)
      const base = page.getViewport({ scale: 1 })
      const viewport = page.getViewport({ scale: IMAGE_SIDE / Math.max(base.width, base.height) })
      const canvas = document.createElement('canvas')
      canvas.width = Math.round(viewport.width)
      canvas.height = Math.round(viewport.height)
      await page.render({ canvas, canvasContext: canvas.getContext('2d')!, viewport }).promise
      out.push(await toJpeg(canvas, canvas.width, canvas.height))
      page.cleanup()
    }
    return out
  } finally {
    await task.destroy()
  }
}

/** Un file del materiale: i byte originali (PDF) o la foto già rimpicciolita. */
export interface PreparedFile {
  name: string
  mimeType: string
  bytes: Uint8Array
  /** Solo foto: la versione rimpicciolita da mandare. */
  photo?: Attachment
}

export async function prepareFile(file: File): Promise<PreparedFile> {
  if (file.type === 'application/pdf') {
    return { name: file.name, mimeType: file.type, bytes: new Uint8Array(await file.arrayBuffer()) }
  }
  const photo = await shrinkPhoto(file)
  return { name: file.name, mimeType: photo.mimeType, bytes: new Uint8Array(0), photo }
}

/** Gli Allegati di un blocco, pronti per il servizio IA. */
export async function blockAttachments(block: Block, files: readonly PreparedFile[]): Promise<Attachment[]> {
  switch (block.kind) {
    case 'photos':
      return block.files.map((k) => files[k].photo!).filter((a) => a !== undefined)
    case 'pdf': {
      const f = files[block.file]
      const bytes = await extractPages(f.bytes, block.from, block.to)
      return [{ mimeType: 'application/pdf', data: bytesToBase64(bytes), name: f.name }]
    }
    case 'pdf-images':
      return renderPages(files[block.file].bytes, block.from, block.to)
  }
}
