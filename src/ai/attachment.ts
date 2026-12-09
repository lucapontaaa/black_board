// Lettura dell'Allegato scelto dallo Studente.
import { AiError } from './errors.ts'
import type { Attachment } from './types.ts'

/** Limite pratico dei servizi per un allegato inline. */
export const MAX_ATTACHMENT_BYTES = 20 * 1024 * 1024

export const ACCEPTED_TYPES = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/gif'] as const

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) binary += String.fromCharCode(...bytes.subarray(i, i + chunk))
  return btoa(binary)
}

export async function fileToAttachment(file: Blob & { name?: string }): Promise<Attachment> {
  if (!ACCEPTED_TYPES.includes(file.type as (typeof ACCEPTED_TYPES)[number])) {
    throw new AiError('unsupported', 'Puoi allegare un PDF o una foto (JPEG, PNG, WebP, GIF).')
  }
  if (file.size > MAX_ATTACHMENT_BYTES) {
    throw new AiError('unsupported', `L'allegato è troppo grande (${Math.round(file.size / 1048576)} MB, massimo 20 MB).`)
  }
  const data = bytesToBase64(new Uint8Array(await file.arrayBuffer()))
  return { mimeType: file.type, data, name: file.name }
}
