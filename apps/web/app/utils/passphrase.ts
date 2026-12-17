import { randomBytes, toBase32 } from '@retroboard/crypto'

/** A generated passphrase (change post-quantum-encryption, 4.2): 15 random bytes as 24 base32 characters in groups of four, 120 bits. */
export const generatePassphrase = (): string => (toBase32(randomBytes(15)).match(/.{4}/g) ?? []).join('-')
