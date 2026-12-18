/**
 * The strings of the security page (change post-quantum-encryption), kept out of the main dictionaries so that the entry chunk does not carry a
 * page most people never open. `SecurityPage.vue` reads them; every other key of the page (the back link, the language switch) is in `en.ts` and `fr.ts`.
 */
export const securityEn = {
  'security.title': 'Security and post-quantum encryption - RetroBoard',
  'security.desc':
    'What RetroBoard protects against a future quantum computer, with which algorithms, and what is still classical.',
  'security.h1': 'Security and post-quantum encryption',
  'security.lead':
    'RetroBoard encrypts every board in your browser; the relay only sees ciphertext. This page says what that means against a quantum computer, algorithm by algorithm, and what is not covered yet.',
  'security.threat.h': 'The threat: recorded now, opened later',
  'security.threat.p':
    "A quantum computer powerful enough to break today's public-key cryptography does not exist yet. But anyone on the path, such as a network, a relay or a storage provider, can record encrypted data now and try to open it years from now. Post-quantum encryption makes such a recording useless.",
  'security.table.h': 'What is protected, and how',
  'security.table.what': 'What',
  'security.table.how': 'How',
  'security.table.status': 'Against a quantum computer',
  'security.row.content.what': 'Board content',
  'security.row.content.how': 'AES-256-GCM under a 256-bit key that is only in the link (HKDF-SHA-384)',
  'security.row.content.status': 'Post-quantum on boards made since this release',
  'security.row.handoff.what': 'The board link handed to a new participant (join by code, move to a fresh link)',
  'security.row.handoff.how': 'Hybrid key exchange: X25519 with ML-KEM-1024, both required',
  'security.row.handoff.status': 'Post-quantum',
  'security.row.sealed.what': 'Sealed votes and sealed poker cards',
  'security.row.sealed.how': 'The same hybrid key exchange',
  'security.row.sealed.status': 'Post-quantum',
  'security.row.authority.what':
    "The facilitator's authority (board creation, settings, phases, moving the board, snapshots)",
  'security.row.authority.how': 'Hybrid signature: Ed25519 with ML-DSA-87, both required',
  'security.row.authority.status': 'Post-quantum on boards made since this release',
  'security.row.sign.what': 'Who wrote each note, vote and command',
  'security.row.sign.how':
    'Hybrid signature: Ed25519 with ML-DSA-65, both required. Ed25519 alone on boards made before, and on poker rooms',
  'security.row.sign.status':
    'Post-quantum on a board whose own start declares it (every board made since this release, never an older one); classical on poker rooms for now',
  'security.row.vault.what': 'Sync vault and vault files',
  'security.row.vault.how': 'AES-256-GCM, password and recovery key (not changed by this release)',
  'security.row.vault.status': 'Not yet covered by this claim',
  'security.row.transport.what': 'The connection to this site',
  'security.row.transport.how':
    'TLS, negotiated by your browser and the edge; current browsers offer the hybrid X25519MLKEM768',
  'security.row.transport.status': 'Defence in depth: board content does not depend on it',
  'security.old.h': 'Boards made before this release',
  'security.old.p':
    'They keep their 128-bit keys and their links, and keep working. They are encrypted, not post-quantum, and the shield on them says so by not showing the post-quantum state.',
  'security.lib.h': 'The library and its review',
  'security.lib.p':
    'The post-quantum algorithms come from @noble/post-quantum 0.8.0 (MIT, pure JavaScript, no WebAssembly). We have not found an independent audit of this version, and we say so. What limits the risk: every operation combines it with X25519, the implementation is checked against known answers produced by OpenSSL, and the version is pinned.',
  'security.report.h': 'Report a problem',
  'security.report.p': 'Write to the contact in our security.txt file, or open a private advisory on GitHub.',
  'security.report.link': 'security.txt',
  'security.privacy':
    'Static page: no tracking, nothing is collected. Built in public, source available (PolyForm Noncommercial).',
} as const

export const securityFr = {
  'security.title': 'Sécurité et chiffrement post-quantique - RetroBoard',
  'security.desc':
    'Ce que RetroBoard protège face à un futur ordinateur quantique, avec quels algorithmes, et ce qui reste classique.',
  'security.h1': 'Sécurité et chiffrement post-quantique',
  'security.lead':
    "RetroBoard chiffre chaque board dans votre navigateur ; le relais ne voit que du texte chiffré. Cette page dit ce que cela signifie face à un ordinateur quantique, algorithme par algorithme, et ce qui n'est pas encore couvert.",
  'security.threat.h': 'La menace : enregistrer maintenant, ouvrir plus tard',
  'security.threat.p':
    "Un ordinateur quantique assez puissant pour casser la cryptographie à clé publique d'aujourd'hui n'existe pas encore. Mais quiconque se trouve sur le chemin, comme un réseau, un relais ou un fournisseur de stockage, peut enregistrer des données chiffrées dès maintenant et tenter de les ouvrir dans des années. Le chiffrement post-quantique rend cet enregistrement inutile.",
  'security.table.h': 'Ce qui est protégé, et comment',
  'security.table.what': 'Quoi',
  'security.table.how': 'Comment',
  'security.table.status': 'Face à un ordinateur quantique',
  'security.row.content.what': 'Le contenu du board',
  'security.row.content.how': "AES-256-GCM avec une clé de 256 bits qui n'est que dans le lien (HKDF-SHA-384)",
  'security.row.content.status': 'Post-quantique sur les boards créés depuis cette version',
  'security.row.handoff.what':
    'Le lien du board remis à un nouveau participant (rejoindre par code, passer à un nouveau lien)',
  'security.row.handoff.how': 'Échange de clés hybride : X25519 avec ML-KEM-1024, les deux sont nécessaires',
  'security.row.handoff.status': 'Post-quantique',
  'security.row.sealed.what': 'Les votes scellés et les cartes de poker scellées',
  'security.row.sealed.how': 'Le même échange de clés hybride',
  'security.row.sealed.status': 'Post-quantique',
  'security.row.authority.what':
    "L'autorité du facilitateur (création du board, réglages, phases, changement de lien, instantanés)",
  'security.row.authority.how': 'Signature hybride : Ed25519 avec ML-DSA-87, les deux sont nécessaires',
  'security.row.authority.status': 'Post-quantique sur les boards créés depuis cette version',
  'security.row.sign.what': "L'auteur de chaque note, de chaque vote et de chaque commande",
  'security.row.sign.how':
    'Signature hybride : Ed25519 avec ML-DSA-65, les deux sont nécessaires. Ed25519 seul sur les boards plus anciens et sur les salles de poker',
  'security.row.sign.status':
    "Post-quantique sur un board dont le démarrage le déclare (tous les boards créés depuis cette version, jamais un plus ancien) ; classique sur les salles de poker pour l'instant",
  'security.row.vault.what': 'Le coffre de synchronisation et ses fichiers',
  'security.row.vault.how': 'AES-256-GCM, mot de passe et clé de récupération (non modifiés par cette version)',
  'security.row.vault.status': 'Pas encore couvert par cette affirmation',
  'security.row.transport.what': 'La connexion à ce site',
  'security.row.transport.how':
    "TLS, négocié par votre navigateur et le point d'accès ; les navigateurs actuels proposent l'hybride X25519MLKEM768",
  'security.row.transport.status': "Défense en profondeur : le contenu du board n'en dépend pas",
  'security.old.h': 'Les boards créés avant cette version',
  'security.old.p':
    "Ils gardent leurs clés de 128 bits et leurs liens, et continuent de fonctionner. Ils sont chiffrés, pas post-quantiques, et le bouclier ne montre pas pour eux l'état post-quantique.",
  'security.lib.h': 'La bibliothèque et sa revue',
  'security.lib.p':
    "Les algorithmes post-quantiques viennent de @noble/post-quantum 0.8.0 (MIT, JavaScript pur, sans WebAssembly). Nous n'avons pas trouvé d'audit indépendant de cette version, et nous le disons. Ce qui limite le risque : chaque opération est combinée à X25519, l'implémentation est vérifiée sur des réponses connues produites par OpenSSL, et la version est figée.",
  'security.report.h': 'Signaler un problème',
  'security.report.p':
    'Écrivez au contact indiqué dans notre fichier security.txt, ou ouvrez un avis privé sur GitHub.',
  'security.report.link': 'security.txt',
  'security.privacy':
    "Page statique : aucun suivi, rien n'est collecté. Construit en public, code source disponible (PolyForm Noncommercial).",
} as const

export type SecurityKey = keyof typeof securityFr
export const SECURITY: Record<'fr' | 'en', Record<SecurityKey, string>> = { fr: securityFr, en: securityEn }
