/**
 * A saved file protected with a passphrase (change export-destinations-v2): a small JSON envelope, AES-256-GCM under a key
 * derived by Argon2id with the parameters written in the file. The name and media type are authenticated with the content.
 * Opened again in RetroBoard (Profile, My data), which gives back the very bytes.
 */
import {
  type Bytes,
  DEFAULT_ARGON2ID,
  deriveWrapKey,
  fromBase64Url,
  fromUtf8,
  isAcceptableKdf,
  type KdfParams,
  open,
  passwordBytes,
  randomBytes,
  seal,
  toBase64Url,
  utf8,
} from '@retroboard/crypto'

export const SEALED_FORMAT = 'retroboard-sealed'
export const SEALED_VERSION = 1

export interface SealedEnvelope {
  format: typeof SEALED_FORMAT
  version: typeof SEALED_VERSION
  name: string
  mime: string
  kdf: KdfParams
  salt: string
  data: string
}
export interface OpenedFile {
  name: string
  mime: string
  content: Uint8Array
}

const aad = (name: string, mime: string): Bytes => utf8(`rb/sealed-file/v1|${JSON.stringify([name, mime])}`)

export async function sealFile(
  file: { name: string; mime: string; content: string | Uint8Array },
  passphrase: string,
  kdf: KdfParams = DEFAULT_ARGON2ID,
): Promise<string> {
  const salt = randomBytes(16)
  const key = await deriveWrapKey(passwordBytes(passphrase), salt, kdf)
  const bytes = typeof file.content === 'string' ? utf8(file.content) : (file.content as Bytes)
  const envelope: SealedEnvelope = {
    format: SEALED_FORMAT,
    version: SEALED_VERSION,
    name: file.name,
    mime: file.mime,
    kdf,
    salt: toBase64Url(salt),
    data: toBase64Url(await seal(key, bytes, aad(file.name, file.mime))),
  }
  return `${JSON.stringify(envelope)}\n`
}

/** The envelope of a text, or null when it is not a sealed file of this version. */
export function parseSealed(text: string): SealedEnvelope | null {
  try {
    const e = JSON.parse(text) as Partial<SealedEnvelope> | null
    if (!e || e.format !== SEALED_FORMAT || e.version !== SEALED_VERSION) return null
    if (
      typeof e.name !== 'string' ||
      typeof e.mime !== 'string' ||
      typeof e.salt !== 'string' ||
      typeof e.data !== 'string'
    )
      return null
    return e.kdf && isAcceptableKdf(e.kdf) ? (e as SealedEnvelope) : null
  } catch {
    return null
  }
}

/** The file inside, or null for a wrong passphrase or an altered file. */
export async function openSealedFile(envelope: SealedEnvelope, passphrase: string): Promise<OpenedFile | null> {
  const salt = fromBase64Url(envelope.salt)
  const data = fromBase64Url(envelope.data)
  if (!salt || !data) return null
  const content = await open(
    await deriveWrapKey(passwordBytes(passphrase), salt, envelope.kdf),
    data,
    aad(envelope.name, envelope.mime),
  )
  // A path in the name would not survive a download anyway: the last segment is the file name.
  return content ? { name: envelope.name.split(/[/\\]/).pop() || 'file', mime: envelope.mime, content } : null
}

/** A text as it is, or the text sealed inside it; null when it is sealed and the passphrase does not open it. */
export async function unsealText(text: string, passphrase: string): Promise<string | null> {
  const envelope = parseSealed(text)
  if (!envelope) return text
  const opened = await openSealedFile(envelope, passphrase)
  return opened ? fromUtf8(opened.content as Bytes) : null
}
