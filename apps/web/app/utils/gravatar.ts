/** Gravatar addresses a picture by the SHA-256 of the trimmed, lower-cased email: the email itself is never stored or sent. */
export async function gravatarHash(email: string): Promise<string> {
  const normal = email.trim().toLowerCase()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normal)) return ''
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(normal))
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

export const isGravatarHash = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f]{64}$/.test(v)
