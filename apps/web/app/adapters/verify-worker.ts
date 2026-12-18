/**
 * First-party worker that verifies hybrid event signatures off the main thread (change post-quantum-encryption, task 2.5): Ed25519 first, then
 * ML-DSA, one lattice check per event, so a cold open of a long board keeps the frames free. It is a module of this origin, so `script-src 'self'`
 * covers it and the CSP is unchanged; it opens no connection and keeps nothing between two calls.
 */
import { verifyHybridHere } from '@retroboard/crypto'

interface Request {
  id: number
  author: string
  signature: Uint8Array
  proof: Uint8Array
  message: Uint8Array
}

self.onmessage = async (event: MessageEvent<Request>) => {
  const { id, author, signature, proof, message } = event.data
  // `from` names the script in the built file, where the bundle check tells it from the entry chunk.
  self.postMessage({ id, ok: await verifyHybridHere(author, signature, proof, message), from: 'rb-verify-worker' })
}
