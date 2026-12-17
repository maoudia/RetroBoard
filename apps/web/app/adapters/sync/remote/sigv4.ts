/** AWS Signature Version 4 over WebCrypto (change user-drive-storage, group 8), for the S3 adapter. */

const text = new TextEncoder()
const hex = (bytes: ArrayBuffer | Uint8Array): string =>
  [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('')
const sha256 = async (data: Uint8Array): Promise<string> =>
  hex(await crypto.subtle.digest('SHA-256', data as Uint8Array<ArrayBuffer>))

async function hmac(key: Uint8Array, data: string): Promise<Uint8Array> {
  const k = await crypto.subtle.importKey(
    'raw',
    key as Uint8Array<ArrayBuffer>,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, text.encode(data)))
}

/** RFC 3986 encoding of a query part, as AWS wants it. */
const encode = (value: string): string =>
  encodeURIComponent(value).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)

export interface SignInput {
  readonly method: string
  readonly url: URL
  readonly headers: Record<string, string>
  readonly body: Uint8Array
  readonly region: string
  readonly service: string
  readonly accessKeyId: string
  readonly secretAccessKey: string
  readonly now: number
}

/** The headers to send: those given, the date, the payload hash and the signature. `host` is signed and left to the browser. */
export async function signV4(input: SignInput): Promise<Record<string, string>> {
  const stamp = new Date(input.now).toISOString().replace(/[-:]|\.\d{3}/g, '')
  const day = stamp.slice(0, 8)
  const payload = await sha256(input.body)
  const headers: Record<string, string> = {
    ...Object.fromEntries(Object.entries(input.headers).map(([k, v]) => [k.toLowerCase(), v])),
    'x-amz-content-sha256': payload,
    'x-amz-date': stamp,
  }
  const signed: Record<string, string> = { ...headers, host: input.url.host }
  const names = Object.keys(signed).sort()
  const query = [...input.url.searchParams]
    .map(([k, v]) => `${encode(k)}=${encode(v)}`)
    .sort()
    .join('&')
  const canonical = [
    input.method,
    input.url.pathname,
    query,
    ...names.map((n) => `${n}:${signed[n]!.trim()}`),
    '',
    names.join(';'),
    payload,
  ].join('\n')
  const scope = `${day}/${input.region}/${input.service}/aws4_request`
  const toSign = ['AWS4-HMAC-SHA256', stamp, scope, await sha256(text.encode(canonical))].join('\n')
  let key = await hmac(text.encode(`AWS4${input.secretAccessKey}`), day)
  for (const part of [input.region, input.service, 'aws4_request']) key = await hmac(key, part)
  const signature = hex(await hmac(key, toSign))
  return {
    ...headers,
    authorization: `AWS4-HMAC-SHA256 Credential=${input.accessKeyId}/${scope}, SignedHeaders=${names.join(';')}, Signature=${signature}`,
  }
}
