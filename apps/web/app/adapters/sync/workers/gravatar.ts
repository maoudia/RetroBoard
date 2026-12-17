/**
 * The Gravatar worker (change profile-avatars-and-team-space, 1.4), built to `/sync/gravatar.js` and served with a policy of its
 * own that names only Gravatar: the page keeps its policy, and the script is loaded only once the person has turned Gravatar on.
 */
const scope = self as unknown as {
  postMessage(message: unknown): void
  onmessage: ((event: MessageEvent<{ url: string }>) => void) | null
}

scope.onmessage = (event) => {
  // A dedicated worker only hears its own page, whose messages carry no origin: anything else is not ours.
  if (event.origin !== '') return
  void fetch(event.data.url, { credentials: 'omit', referrerPolicy: 'no-referrer' })
    .then((r) => (r.ok ? r.blob() : null))
    .then((blob) => scope.postMessage({ blob: blob && blob.type.startsWith('image/') ? blob : null }))
    .catch(() => scope.postMessage({ blob: null }))
}
