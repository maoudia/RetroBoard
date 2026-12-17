/**
 * What the visual regression photographs (change visual-regression): 12 key screens, in light and dark, in French, English
 * and the pseudo-locale. Plain data: the spec walks it and apps/web/test/visual-baselines.test.ts checks that every
 * baseline it names is committed, and no other.
 */
export const SCREENS = [
  'landing',
  'new-board',
  'join',
  'board',
  'composer',
  'draft-tray',
  'toolbar-count',
  'masonry',
  'reduced-motion',
  'export-panel',
  'share-panel',
  'options-panel',
] as const
export const VARIANTS = ['light', 'dark'] as const
export const LOCALES = ['fr', 'en', 'pseudo'] as const
export type Screen = (typeof SCREENS)[number]

export const baseline = (
  screen: Screen,
  locale: (typeof LOCALES)[number],
  variant: (typeof VARIANTS)[number],
): string => `${screen}-${locale}-${variant}.png`
