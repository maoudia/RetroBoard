import type { ThemeDefinition } from './types'

/** Animation studio: warm tungsten lamp, pencil grey and storyboard blue. Original palette and generic motifs (light dust, paper grain), no work of fiction is referenced (docs/themes-ip.md). */
export const studiolamp: ThemeDefinition = {
  id: 'studiolamp',
  name: 'Studio Lamp',
  tagline: 'Lampe de table, crayon et storyboard',
  group: 'fun',
  scheme: 'light',
  tokens: {
    bg: '#fbf3e4', bg2: '#f2e5ca', surface: '#fffaf0', surface2: '#f6ead3', border: '#dcc79c',
    text: '#2b2013', muted: '#66553c', accent: '#a64b10', accent2: '#245a8a', accentInk: '#ffffff',
    danger: '#b3261e', success: '#1d6b3a', noteInk: '#2b2013',
  },
  alt: {
    bg: '#17110a', bg2: '#21180e', surface: '#1d150c', surface2: '#2a1f12', border: '#54402a', text: '#fbeed6', muted: '#c8b392', accent: '#ffb35c', accent2: '#8cc4ff', accentInk: '#1d1004', danger: '#ff9080', success: '#7fd89a', noteInk: '#2b2013',
  },
  noteColors: ['#ffe9a6', '#ffd1b3', '#cfe3f7', '#e3efc4', '#f5d3e0', '#e5dcc8', '#d3ece6', '#fff3c9'],
  fonts: { display: '"Fraunces Variable", Georgia, serif', body: '"Inter Variable", system-ui, sans-serif', mono: 'ui-monospace, monospace' },
  radius: { card: 14, control: 10 },
  motion: { enter: 'float', leave: 'fade', enterMs: 560, ease: 'cubic-bezier(.22,1,.36,1)', ambient: 'dust' },
  texture: 'grain',
  rings: ['accent', 'accent2', 'muted'],
  celebration: { id: 'studiolamp', palette: ['accent', 'accent2', 'text'] },
  copy: {
    hero: 'Lumière, caméra, rétro. Le lien est le plateau, sans compte.',
    emptyColumn: 'Le tableau de scénario est vide.',
    privateHint: 'Tes croquis, visibles de toi seul jusqu\'à la projection.',
  },
  loadFonts: () => Promise.all([
    import('@fontsource-variable/fraunces/index.css'),
    import('@fontsource-variable/inter/index.css'),
  ]),
}
