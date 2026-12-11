import type { LlmOptions } from '@retroboard/application'

/** The port carries the signal as a structural type (no DOM types in the application layer); here it is the real AbortSignal. */
export const sig = (o?: LlmOptions): AbortSignal | undefined => o?.signal as AbortSignal | undefined
