import {
  ANNOUNCE_WINDOW_MS,
  type AnnounceItem,
  type AnnounceSay,
  summarizeAnnouncements,
} from '@retroboard/application'

/**
 * Status messages for screen readers (WCAG 4.1.3). Two shared live regions: polite for events
 * merged over a short window, assertive for the end of the time. Nothing here moves the focus.
 */
const politeText = ref('')
const assertiveText = ref('')
const pending: AnnounceItem[] = []
let timer: ReturnType<typeof setTimeout> | undefined

/** Clear then set on the next tick, so the same sentence is announced again. */
function speak(target: Ref<string>, text: string) {
  target.value = ''
  void nextTick(() => {
    target.value = text
  })
}

/** Two messages closer than this are one: the second alone would replace the first before it is read. */
const JOIN_MS = 1500
let lastPolite = ''
let politeSince = 0
function speakPolitely(text: string, replaces = false) {
  const now = Date.now()
  if (!replaces && now - politeSince < JOIN_MS && lastPolite && !lastPolite.includes(text)) lastPolite += `. ${text}`
  else {
    lastPolite = text
    politeSince = now
  }
  speak(politeText, lastPolite)
}

export function useLiveAnnouncer() {
  const { t } = useT()
  const say: AnnounceSay = (key, params) => t(key as never, params as never)

  function flush() {
    timer = undefined
    const messages = summarizeAnnouncements(pending.splice(0), say)
    if (messages.length) speakPolitely(messages.join('. '))
  }
  return {
    politeText,
    assertiveText,
    /** Queues an event; one merged message is spoken when the window closes. */
    collect(item: AnnounceItem) {
      pending.push(item)
      timer ??= setTimeout(flush, ANNOUNCE_WINDOW_MS)
    },
    /** One polite message now (a view change that is not an event of the room); one that `replaces` the last, like a count, is never joined to it. */
    polite(text: string, replaces = false) {
      speakPolitely(text, replaces)
    },
    /** Interrupting message: the end of a timer. */
    assertive(text: string) {
      speak(assertiveText, text)
    },
  }
}
