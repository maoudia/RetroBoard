import type { ThemeDefinition } from './types'

/** Wizard school: midnight violet, lavender and moss green. Original palette and generic motifs (sparks, runes), no work of fiction is referenced (docs/themes-ip.md). */
export const spellbook: ThemeDefinition = {
  id: 'spellbook',
  name: 'Spellbook',
  tagline: 'Grimoire, étincelles et encre violette',
  group: 'fun',
  scheme: 'dark',
  tokens: {
    bg: '#120e22', bg2: '#1c1632', surface: '#191330', surface2: '#251d44', border: '#4a3d80',
    text: '#f1ecff', muted: '#bdb2e6', accent: '#c9a8ff', accent2: '#6fe0c0', accentInk: '#150c2a',
    danger: '#ff8aa6', success: '#6fe0a0', noteInk: '#1a1230',
  },
  alt: {
    bg: '#f6f1fb', bg2: '#ebe2f6', surface: '#ffffff', surface2: '#f1eaf9', border: '#cdbde6', text: '#1a1230', muted: '#58497d', accent: '#5b2fa0', accent2: '#0b6b57', accentInk: '#ffffff', danger: '#b3123a', success: '#0b6e45', noteInk: '#1a1230',
  },
  noteColors: ['#e6d6ff', '#ffe9a8', '#c8f1e4', '#ffd0e0', '#cfe0ff', '#f6d9ff', '#d9f2b8', '#fbeed3'],
  fonts: { display: '"Cinzel", Georgia, serif', body: '"Alegreya Sans", system-ui, sans-serif', mono: '"JetBrains Mono", ui-monospace, monospace' },
  radius: { card: 10, control: 8 },
  motion: { enter: 'bloom', leave: 'poof', enterMs: 620, ease: 'cubic-bezier(.25,1.1,.4,1)', ambient: 'sparks' },
  texture: 'ruled',
  rings: ['accent', 'accent2', 'muted'],
  celebration: { id: 'spellbook', palette: ['accent', 'accent2', 'success'] },
  copy: {
    hero: 'Ouvre le grimoire. Le lien est la formule, sans compte.',
    emptyColumn: 'Une page encore blanche.',
    privateHint: 'Ton brouillon, écrit à l\'encre invisible jusqu\'à la publication.',
  },
  loadFonts: () => Promise.all([
    import('@fontsource/cinzel/latin-600.css'),
    import('@fontsource/alegreya-sans/latin-400.css'),
    import('@fontsource/alegreya-sans/latin-500.css'),
    import('@fontsource/alegreya-sans/latin-700.css'),
    import('@fontsource/jetbrains-mono/latin-500.css'),
  ]),
}
