import type { ThemeDefinition } from './types'

/** Medieval fantasy: castle stone, crimson and royal blue. Original palette and generic motifs (banners, torches, crowns), no work of fiction is referenced (docs/themes-ip.md). */
export const kingdoms: ThemeDefinition = {
  id: 'kingdoms',
  name: 'Kingdoms',
  tagline: 'Pierre, bannières et braises',
  group: 'fun',
  scheme: 'light',
  tokens: {
    bg: '#ece8df', bg2: '#ddd7c8', surface: '#f7f4ec', surface2: '#e8e2d3', border: '#b9b09a',
    text: '#1f1c17', muted: '#575146', accent: '#8a1f2d', accent2: '#2a4a8c', accentInk: '#ffffff',
    danger: '#a8141c', success: '#1f6b3a', noteInk: '#1f1c17',
  },
  alt: {
    bg: '#15171d', bg2: '#1d2029', surface: '#1a1d25', surface2: '#252935', border: '#444a5c', text: '#f1ede3', muted: '#b8b4a6', accent: '#ff8d8d', accent2: '#8fb0ff', accentInk: '#220808', danger: '#ff9a9a', success: '#80d89a', noteInk: '#1f1c17',
  },
  noteColors: ['#f3dba0', '#e6b9b0', '#bfd0ef', '#cfe0b4', '#e2d0e8', '#f0c9a0', '#c4e0dc', '#ece6d2'],
  fonts: { display: '"Uncial Antiqua", Georgia, serif', body: '"Alegreya Sans", system-ui, sans-serif', mono: '"JetBrains Mono", ui-monospace, monospace' },
  radius: { card: 6, control: 4 },
  motion: { enter: 'drop', leave: 'melt', enterMs: 560, ease: 'cubic-bezier(.34,1.3,.64,1)', ambient: 'embers' },
  texture: 'bricks',
  rings: ['accent', 'accent2', 'muted'],
  celebration: { id: 'kingdoms', palette: ['accent', 'accent2', 'success'] },
  copy: {
    hero: 'Le conseil du royaume est ouvert. Le lien est la porte, sans compte.',
    emptyColumn: 'La salle du trône est silencieuse.',
    privateHint: 'Ton parchemin scellé, lisible de toi seul jusqu\'à la proclamation.',
  },
  loadFonts: () => Promise.all([
    import('@fontsource/uncial-antiqua/latin-400.css'),
    import('@fontsource/alegreya-sans/latin-400.css'),
    import('@fontsource/alegreya-sans/latin-500.css'),
    import('@fontsource/alegreya-sans/latin-700.css'),
    import('@fontsource/jetbrains-mono/latin-500.css'),
  ]),
}
