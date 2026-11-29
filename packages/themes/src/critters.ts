import type { ThemeDefinition } from './types'

/** Creature collecting: meadow green, berry and sun orange; the creatures are not drawn at all. Original palette, no work of fiction is referenced (docs/themes-ip.md). */
export const critters: ThemeDefinition = {
  id: 'critters',
  name: 'Pocket Critters',
  tagline: 'Prairie, baies et petites bêtes',
  group: 'fun',
  scheme: 'light',
  tokens: {
    bg: '#f0faf0', bg2: '#dff3e0', surface: '#ffffff', surface2: '#eaf7ea', border: '#b4dab8',
    text: '#14301c', muted: '#476150', accent: '#1d7a45', accent2: '#c2410c', accentInk: '#ffffff',
    danger: '#b91c3c', success: '#176b3a', noteInk: '#14301c',
  },
  alt: {
    bg: '#0f1f16', bg2: '#16291d', surface: '#14271b', surface2: '#1d3626', border: '#3a5e46', text: '#eafaee', muted: '#a8c9b3', accent: '#6fdc98', accent2: '#ffa45c', accentInk: '#06200f', danger: '#ff8aa0', success: '#7fe0a0', noteInk: '#14301c',
  },
  noteColors: ['#cdf3b0', '#ffe39a', '#ffc9b0', '#cfe8ff', '#f3d2ff', '#b9f0e0', '#ffd6e4', '#f5f0c0'],
  fonts: { display: '"Fredoka Variable", system-ui, sans-serif', body: '"Nunito Variable", system-ui, sans-serif', mono: 'ui-monospace, monospace' },
  radius: { card: 24, control: 16 },
  motion: { enter: 'pop', leave: 'poof', enterMs: 520, ease: 'cubic-bezier(.3,1.5,.5,1)', ambient: 'leaves' },
  texture: 'dots',
  rings: ['accent', 'accent2', 'muted'],
  celebration: { id: 'critters', palette: ['accent', 'accent2', 'success'] },
  copy: {
    hero: 'Toute la bande est là. Le lien est la clairière, sans compte.',
    emptyColumn: 'Personne dans les hautes herbes.',
    privateHint: 'Ton carnet de terrain, visible de toi seul jusqu\'à la publication.',
  },
  loadFonts: () => Promise.all([
    import('@fontsource-variable/fredoka/index.css'),
    import('@fontsource-variable/nunito/index.css'),
  ]),
}
