import type { ThemeDefinition } from './types'

/** Pirates: parchment, sea teal and gold. Original palette and generic motifs (anchor, compass, coin), no work of fiction is referenced (docs/themes-ip.md). */
export const buccaneer: ThemeDefinition = {
  id: 'buccaneer',
  name: 'Buccaneer',
  tagline: 'Parchemin, mer et trésor',
  group: 'fun',
  scheme: 'light',
  tokens: {
    bg: '#f3e7cc', bg2: '#e8d6ae', surface: '#fbf4e2', surface2: '#f0e2c0', border: '#c9b078',
    text: '#2a1a0c', muted: '#5e4a30', accent: '#0f5c6e', accent2: '#8c2f1b', accentInk: '#ffffff',
    danger: '#a8221a', success: '#1f6b3a', noteInk: '#1b1d2a',
  },
  alt: {
    bg: '#0f1d22', bg2: '#16282f', surface: '#142329', surface2: '#1d3139', border: '#3a5560', text: '#f4e9cf', muted: '#b5c3bd', accent: '#e0b04a', accent2: '#5cc3d1', accentInk: '#1a1205', danger: '#ff8a78', success: '#74d79a', noteInk: '#1b1d2a',
  },
  noteColors: ['#f7e4a4', '#f2c6a0', '#bfe3dc', '#e8c4c4', '#cfe0a8', '#e6d3a8', '#b9d6e8', '#f4ecd6'],
  fonts: { display: '"Almendra", Georgia, serif', body: '"Alegreya Sans", system-ui, sans-serif', mono: '"JetBrains Mono", ui-monospace, monospace' },
  radius: { card: 8, control: 6 },
  motion: { enter: 'drop', leave: 'melt', enterMs: 600, ease: 'cubic-bezier(.34,1.4,.64,1)', ambient: 'drift' },
  texture: 'linen',
  rings: ['accent', 'accent2', 'muted'],
  celebration: { id: 'buccaneer', palette: ['accent', 'accent2', 'success'] },
  copy: {
    hero: 'Tous sur le pont. Le lien est la carte au trésor, sans compte.',
    emptyColumn: 'Pas une pièce dans le coffre.',
    privateHint: 'Ton journal de bord, caché en cale jusqu\'à la publication.',
  },
  loadFonts: () => Promise.all([
    import('@fontsource/almendra/latin-400.css'),
    import('@fontsource/alegreya-sans/latin-400.css'),
    import('@fontsource/alegreya-sans/latin-500.css'),
    import('@fontsource/alegreya-sans/latin-700.css'),
    import('@fontsource/jetbrains-mono/latin-500.css'),
  ]),
}
