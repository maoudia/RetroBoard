/**
 * What the device pairing asks of the cryptography (change sync-ux, group 5). The keys stay behind this port: the use case
 * sees opaque strings only. The adapter implements it with CPace and AES-GCM (`packages/crypto`).
 */
export type PairingRole = 'issuer' | 'joiner'

export interface PairingCryptoPort {
  /** A value that is new for every run, base64url. */
  sid(): string
  /** This side's public share for a run, and the way to finish it once the peer's share is in. */
  start(input: { secret: string; channel: string; sid: string; role: PairingRole }): Promise<PairingRun>
}

export interface PairingRun {
  readonly share: string
  /** Null when the peer's share is not acceptable: the run is over. */
  finish(peerShare: string): Promise<PairingKeys | null>
}

export interface PairingKeys {
  /** The confirmation this side sends. */
  tag(): Promise<string>
  /** Whether the peer's confirmation matches. */
  check(tag: string): Promise<boolean>
  /** Seals to the peer. `seq` is part of the sealed binding, so a message cannot be moved to another place. */
  seal(seq: number, text: string): Promise<string>
  /** Opens what the peer sealed; null when it does not open. */
  open(seq: number, box: string): Promise<string | null>
}
