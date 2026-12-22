/**
 * The short secret of a device pairing (change sync-ux, group 5): a channel number and three words, `4821 orange piano taxi`.
 * The channel only says where to meet and is public to the relay; the words are the password of the key exchange. One
 * code allows one attempt, so 24 bits of secret mean one chance in sixteen million. The words are spelled the same in
 * French and English (accents aside) and are read the same way in both, so two devices in different languages agree.
 */
const LIST = `
accent action album alibi animal atlas avenue banjo bazar beige biscuit bivouac bizarre bonus boutique bracelet brochure
brunch budget bus cactus cage calibre camp canal canyon capsule caramel carton casino castor cave chalet champagne
chance chaos chef chiffon cinema civil client clip club cobra cocktail code collage collection combat concert concierge
confetti continent contour cornet costume cottage courage crayon cricket cube curry cycle date dessert dialogue digital
dimension distance dock document donut double dragon duel duo durable effort empire enclave episode evidence exact
expert express extra facade farce festival figure final finance flexible folio fondue force format fortune fragile
friction fusion gamma gang gazelle genre geyser glacier golf gong grade granite grill hamster haricot helium icon image
indigo iris jazz jockey jungle jury kayak kiwi lama laser limousine lotus loyal lynx machine magma marathon massage menu
minute mirage motel muscle mustang nectar noble nougat oasis olive omelette opium orange ozone papa parasol pastel phase
piano pirate plan plume poison ponton portrait puma quiche quiz radio ranch rayon relax rival robot rotor rugby rumba
safari salami salsa sardine sauce sauna science score scorpion sculpture signal silence ski soda sofa sombrero sorbet
source sport stable stage star station stock studio sublime surface tact talent tandem tank tapir taxi tennis tenor test
theme tibia timbre tofu tombola totem trace train transit triangle tribu trio trombone tropical tuba tulle turban turbot
turquoise type union urgent valet valve vampire vase verdict version veto vigile villa violet virus visa vision vodka
vogue vortex voyage wagon weekend whisky yacht yoyo zigzag zinc zone
`

// Stryker disable next-line Regex: the list has single separators
export const PAIRING_WORDS: readonly string[] = LIST.trim().split(/\s+/)
export const PAIRING_WORD_COUNT = 3
export const PAIRING_TTL_MS = 2 * 60_000

export interface PairingCode {
  /** Four digits: the meeting place on the relay. */
  readonly channel: string
  readonly words: readonly string[]
}

/** `random(n)` returns n uniform random bytes. */
export function newPairingCode(random: (length: number) => Uint8Array): PairingCode {
  const words = [...random(PAIRING_WORD_COUNT)].map((b) => PAIRING_WORDS[b % PAIRING_WORDS.length]!)
  const [a, b] = random(2)
  const channel = String(((a! << 8) | b!) % 10_000).padStart(4, '0')
  return { channel, words }
}

export const formatPairingCode = (code: PairingCode): string => `${code.channel} ${code.words.join(' ')}`

/** What a person typed or scanned: any case, accents, spaces or hyphens. Null when it is not a code. */
export function parsePairingCode(text: string): PairingCode | null {
  // Stryker disable Regex: empty parts are filtered out, so the `+` of the split changes nothing (next-line misses a chain)
  const parts = text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
  // Stryker restore Regex
  const [channel, ...words] = parts
  if (!channel || !/^\d{4}$/.test(channel) || words.length !== PAIRING_WORD_COUNT) return null
  return words.every((w) => PAIRING_WORDS.includes(w)) ? { channel, words } : null
}

/** The fragment of the pairing QR: it stays in the browser, no server sees it. */
export const PAIRING_HASH = '#pair='
export const pairingHash = (code: PairingCode): string => `${PAIRING_HASH}${code.channel}-${code.words.join('-')}`
