import type { ThemeDefinition } from './types'

/** Open-world city at sunset: dusk purple, sunset orange and magenta. Original palette and generic motifs (rain, signs, scanlines), no work of fiction is referenced (docs/themes-ip.md). */
export const neoncity: ThemeDefinition = {
  id: 'neoncity',
  name: 'Neon City',
  tagline: 'Crépuscule, pluie et enseignes',
  group: 'fun',
  scheme: 'dark',
  tokens: {
    bg: '#1a0b2e', bg2: '#26113f', surface: '#220f38', surface2: '#2f1650', border: '#5e3a8f',
    text: '#fff1ea', muted: '#d2b8d8', accent: '#ff8a4c', accent2: '#ff5fb0', accentInk: '#240a02',
    danger: '#ff8a9a', success: '#62e6b0', noteInk: '#1d0c30',
  },
  alt: {
    bg: '#fff3ee', bg2: '#fde0d3', surface: '#ffffff', surface2: '#fff0e8', border: '#e8bfae', text: '#2a0f3a', muted: '#6a4a72', accent: '#b3350a', accent2: '#a3135f', accentInk: '#ffffff', danger: '#b3123a', success: '#0b6e45', noteInk: '#1d0c30',
  },
  noteColors: ['#ffd0a8', '#ffb8dc', '#d4c4ff', '#b8f0e4', '#ffe7a3', '#ffc4c4', '#c4e0ff', '#f3d9ff'],
  fonts: { display: '"Righteous", system-ui, sans-serif', body: '"Space Grotesk Variable", system-ui, sans-serif', mono: '"JetBrains Mono", ui-monospace, monospace' },
  radius: { card: 10, control: 8 },
  motion: { enter: 'glitch', leave: 'fade', enterMs: 420, ease: 'cubic-bezier(.2,.9,.2,1)', ambient: 'rain' },
  texture: 'scan',
  rings: ['accent', 'accent2', 'muted'],
  celebration: { id: 'neoncity', palette: ['accent', 'accent2', 'success'] },
  copy: {
    hero: 'La ville s\'allume. Le lien est la clé, sans compte.',
    emptyColumn: 'Les rues sont désertes.',
    privateHint: 'Ton dossier, visible de toi seul jusqu\'à la diffusion.',
  },
  loadFonts: () => Promise.all([
    import('@fontsource/righteous/latin-400.css'),
    import('@fontsource-variable/space-grotesk/index.css'),
    import('@fontsource/jetbrains-mono/latin-500.css'),
  ]),
}
