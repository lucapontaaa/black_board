export {
  createAi,
  type Ai,
  type AiSettings,
  type Dependencies,
  type Evaluation,
  type Generated,
  type LessonRequest,
  type MaterialBlockInput,
  type Topic,
  type RequestOptions,
  type SideSheet,
  type Verdict,
} from './client.ts'
export { AiError, type AiErrorKind } from './errors.ts'
export { ACCEPTED_TYPES, MAX_ATTACHMENT_BYTES, bytesToBase64, fileToAttachment } from './attachment.ts'
export { PROVIDERS, modelsToTry, type AttachmentSupport, type ProviderInfo, type Transport } from './providers.ts'
export type { EvaluationInput, LessonOutline, NotesInput, SideSheetInput } from './prompts.ts'
export type { Progress } from './retry.ts'
export type { Attachment, ProviderId, Usage } from './types.ts'
export { TASKS, TASK_PREFERENCE, canRead, route, type ProviderAccess, type Task } from './routing.ts'
export { assignments, createRouter, needsSeparateReading, type Routed, type RoutedProgress, type Router, type RouterOptions } from './router.ts'
