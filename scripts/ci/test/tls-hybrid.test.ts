import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import tls from 'node:tls'
import { describe, expect, it } from 'vitest'

/**
 * Local proof that the stack we document negotiates a hybrid post-quantum TLS group (change post-quantum-encryption, 6.1): a TLS 1.3 server and client of this
 * Node (OpenSSL 3.5 or later) agree on X25519MLKEM768, and a client that offers only X25519 still connects with the classical group (no breakage for old clients).
 * Needs the `openssl` command to make a throwaway certificate; the test says so and passes without it.
 */
const opensslAvailable = (() => {
  try {
    execFileSync('openssl', ['version'])
    return true
  } catch {
    return false
  }
})()
const hybridAvailable =
  tls.getCiphers().length > 0 &&
  Number(process.versions.openssl.split('.')[0]) >= 3 &&
  Number(process.versions.openssl.split('.')[1]) >= 5

function negotiated(server: tls.Server, ecdhCurve: string, ca: Buffer): Promise<string> {
  return new Promise((resolve, reject) => {
    server.listen(0, '127.0.0.1', () => {
      const socket = tls.connect(
        {
          port: (server.address() as { port: number }).port,
          host: '127.0.0.1',
          servername: 'localhost',
          ca,
          ecdhCurve,
        },
        () => {
          const group = (socket.getEphemeralKeyInfo() as { name?: string }).name ?? ''
          socket.end()
          resolve(group)
        },
      )
      socket.on('error', reject)
    })
  })
}

describe.skipIf(!opensslAvailable || !hybridAvailable)('hybrid TLS on a local server', () => {
  const dir = mkdtempSync(join(tmpdir(), 'rb-tls-'))
  execFileSync('openssl', ['ecparam', '-name', 'prime256v1', '-genkey', '-noout', '-out', join(dir, 'k.pem')], {
    stdio: 'ignore',
  })
  execFileSync(
    'openssl',
    [
      'req',
      '-new',
      '-x509',
      '-key',
      join(dir, 'k.pem'),
      '-subj',
      '/CN=localhost',
      '-days',
      '1',
      '-out',
      join(dir, 'c.pem'),
    ],
    { stdio: 'ignore' },
  )
  const options = {
    key: readFileSync(join(dir, 'k.pem')),
    cert: readFileSync(join(dir, 'c.pem')),
    ecdhCurve: 'X25519MLKEM768:X25519',
    minVersion: 'TLSv1.3' as const,
  }
  rmSync(dir, { recursive: true, force: true })

  it('agrees on X25519MLKEM768 with a client that offers it', async () => {
    const server = tls.createServer(options, (c) => c.end())
    try {
      expect(await negotiated(server, 'X25519MLKEM768:X25519', options.cert)).toBe('X25519MLKEM768')
    } finally {
      server.close()
    }
  })

  it('falls back to X25519 for a client that offers only the classical group', async () => {
    const server = tls.createServer(options, (c) => c.end())
    try {
      expect(await negotiated(server, 'X25519', options.cert)).toBe('X25519')
    } finally {
      server.close()
    }
  })
})
