import type { ThemeDefinition } from './types'

/** Space opera: deep navy, starlight and gold. Original palette and motifs only (stars, orbits), no work of fiction is referenced (docs/themes-ip.md). */
export const galactic: ThemeDefinition = {
  id: 'galactic',
  name: 'Galactic',
  tagline: 'Espace profond, étoiles et or',
  group: 'fun',
  scheme: 'dark',
  tokens: {
    bg: '#050816', bg2: '#0d1235', surface: '#0b1030', surface2: '#141b4a', border: '#2a3680',
    text: '#eaf0ff', muted: '#a7b2e6', accent: '#ffcf5a', accent2: '#9d8cff', accentInk: '#14100a',
    danger: '#ff7a96', success: '#5fe3a1', noteInk: '#0a0c18',
  },
  alt: {
    bg: '#f3f4fb', bg2: '#e4e7f6', surface: '#ffffff', surface2: '#eef0fa', border: '#c4c9e6', text: '#0b1030', muted: '#475082', accent: '#8a5a00', accent2: '#4b3bd0', accentInk: '#ffffff', danger: '#b3123a', success: '#0b6e45', noteInk: '#0a0c18',
  },
  noteColors: ['#ffe9a0', '#c9c1ff', '#a8e8ff', '#ffc2d6', '#b4f0cf', '#ffd3a1', '#d9d4ff', '#e6ebff'],
  fonts: { display: '"Orbitron", system-ui, sans-serif', body: '"Space Grotesk Variable", system-ui, sans-serif', mono: '"JetBrains Mono", ui-monospace, monospace' },
  radius: { card: 12, control: 8 },
  motion: { enter: 'float', leave: 'fade', enterMs: 520, ease: 'cubic-bezier(.22,.8,.3,1)', ambient: 'stars' },
  texture: 'grid',
  rings: ['accent', 'accent2', 'muted'],
  celebration: { id: 'galactic', palette: ['accent', 'accent2', 'success'] },
  copy: {
    hero: 'Une rétro à travers la galaxie. Le lien est ton hyperpropulseur, sans compte.',
    emptyColumn: 'Du vide spatial, pour l\'instant.',
    privateHint: 'Ton journal de bord, lisible par toi seul jusqu\'à la transmission.',
  },
  loadFonts: () => Promise.all([
    import('@fontsource/orbitron/latin-600.css'),
    import('@fontsource-variable/space-grotesk/index.css'),
    import('@fontsource/jetbrains-mono/latin-500.css'),
  ]),
}
