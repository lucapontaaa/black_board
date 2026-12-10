// Dal materiale scelto dallo Studente a un lavoro di lettura: file preparati, blocchi, Allegati da salvare.
import { bytesToBase64 } from '../ai/attachment.ts'
import { PROVIDERS, route, type Attachment, type ProviderAccess } from '../ai/index.ts'
import { blockAttachments, countPages, prepareFile, type PreparedFile } from './browser.ts'
import { DEFAULT_LIMITS, parseRange, planBlocks, type Block, type BlockLimits } from './plan.ts'
import { newJob, type MaterialJob } from './read.ts'

/** Limiti dei blocchi per i servizi disponibili: se nessuno legge i PDF, le pagine diventano immagini. */
export function limitsFor(available: readonly ProviderAccess[]): BlockLimits {
  const pdfReaders = route('material', available, 'application/pdf')
  const imageReaders = route('material', available, 'image/jpeg')
  const images = Math.min(DEFAULT_LIMITS.images, ...imageReaders.map((a) => PROVIDERS[a.provider].maxImages))
  return { ...DEFAULT_LIMITS, images: Math.max(1, images), pdfAsImages: pdfReaders.length === 0 }
}

export interface PreparedMaterial {
  files: PreparedFile[]
  job: MaterialJob
  /** Gli Allegati da salvare con la lezione: i PDF originali e le foto rimpicciolite. */
  attachments: Attachment[]
  attachmentsFor: (block: Block) => Promise<Attachment[]>
}

async function fromPrepared(files: PreparedFile[], ranges: (string | undefined)[], available: readonly ProviderAccess[]): Promise<PreparedMaterial> {
  const sources = await Promise.all(
    files.map(async (f, i) => {
      if (f.mimeType !== 'application/pdf') return { name: f.name, mimeType: f.mimeType, bytes: 0 }
      let pageCount: number
      try {
        pageCount = await countPages(f.bytes)
      } catch {
        throw new Error(`Non riesco ad aprire “${f.name}”: il PDF è protetto o rovinato.`)
      }
      return { name: f.name, mimeType: f.mimeType, bytes: f.bytes.length, pageCount, range: parseRange(ranges[i] ?? '') ?? undefined }
    }),
  )
  const blocks = planBlocks(sources, limitsFor(available))
  return {
    files,
    job: newJob(blocks),
    attachments: files.map((f) => f.photo ?? { mimeType: f.mimeType, data: bytesToBase64(f.bytes), name: f.name }),
    attachmentsFor: (block) => blockAttachments(block, files),
  }
}

/** Il materiale scelto nella Domanda iniziale. */
export async function prepareMaterial(chosen: readonly { file: File; pages: string }[], available: readonly ProviderAccess[]) {
  const files = await Promise.all(chosen.map((c) => prepareFile(c.file)))
  return fromPrepared(files, chosen.map((c) => c.pages), available)
}

const fromBase64 = (data: string) => Uint8Array.from(atob(data), (c) => c.charCodeAt(0))

/** Il materiale di una lezione salvata senza appunti (prima dei materiali lunghi): si rilegge dagli Allegati. */
export function materialFromAttachments(attachments: readonly Attachment[], available: readonly ProviderAccess[]) {
  const files: PreparedFile[] = attachments.map((a) =>
    a.mimeType === 'application/pdf'
      ? { name: a.name ?? 'materiale.pdf', mimeType: a.mimeType, bytes: fromBase64(a.data) }
      : { name: a.name ?? 'foto', mimeType: a.mimeType, bytes: new Uint8Array(0), photo: a },
  )
  return fromPrepared(files, [], available)
}
