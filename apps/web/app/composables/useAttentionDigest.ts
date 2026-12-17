import type { AttentionCategory } from '@retroboard/application'

export interface DigestLine {
  category: AttentionCategory
  count: number
}

/** The away digest (change attention-and-notifications): what waited while the tab was hidden, shown once on return. Memory only. */
const lines = ref<DigestLine[]>([])

export function useAttentionDigest() {
  return {
    lines,
    show(next: DigestLine[]) {
      lines.value = next
    },
    /** Mark all read: the popup goes away. */
    dismiss() {
      lines.value = []
    },
  }
}
