import type { ThemeDefinition } from './types'

/** Street racing: asphalt, signal red and amber. Original palette and generic motifs (checkered flag, speed lines), no work of fiction is referenced (docs/themes-ip.md). */
export const nightrace: ThemeDefinition = {
  id: 'nightrace',
  name: 'Night Race',
  tagline: 'Asphalte, néons et ligne droite',
  group: 'fun',
  scheme: 'dark',
  tokens: {
    bg: '#0b0c10', bg2: '#14161d', surface: '#12141a', surface2: '#1c1f28', border: '#3a3f4d',
    text: '#f4f5f8', muted: '#b0b5c4', accent: '#ff4d4d', accent2: '#ffd23f', accentInk: '#150505',
    danger: '#ff8a8a', success: '#4fe08a', noteInk: '#101218',
  },
  alt: {
    bg: '#f2f2ef', bg2: '#e4e4df', surface: '#ffffff', surface2: '#eeeeea', border: '#c7c7c0', text: '#101218', muted: '#4a4d58', accent: '#c4161c', accent2: '#6b5300', accentInk: '#ffffff', danger: '#a8140f', success: '#0b6e35', noteInk: '#101218',
  },
  noteColors: ['#ffe27a', '#ffb3a8', '#bfe6ff', '#d4f5c4', '#e8e8ee', '#ffd0a0', '#f3c6ff', '#fff4c4'],
  fonts: { display: '"Russo One", system-ui, sans-serif', body: '"Space Grotesk Variable", system-ui, sans-serif', mono: '"JetBrains Mono", ui-monospace, monospace' },
  radius: { card: 6, control: 4 },
  motion: { enter: 'glitch', leave: 'fade', enterMs: 380, ease: 'cubic-bezier(.2,.9,.2,1)', ambient: 'streaks' },
  texture: 'carbon',
  rings: ['accent', 'accent2', 'muted'],
  celebration: { id: 'nightrace', palette: ['accent', 'accent2', 'text'] },
  copy: {
    hero: 'Feu vert. Le lien est la ligne de départ, sans compte.',
    emptyColumn: 'La piste est vide.',
    privateHint: 'Ton relevé de tours, visible de toi seul avant l\'arrivée.',
  },
  loadFonts: () => Promise.all([
    import('@fontsource/russo-one/latin-400.css'),
    import('@fontsource-variable/space-grotesk/index.css'),
    import('@fontsource/jetbrains-mono/latin-500.css'),
  ]),
}
