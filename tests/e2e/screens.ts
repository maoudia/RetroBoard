/** The screens a spec checks when it loops over sizes: one per device class, the same as the projects of playwright.config.ts. */
export const SCREENS = {
  /** The narrowest phone the design supports (docs/design-system.md). */
  phone: { width: 360, height: 740 },
  tablet: { width: 768, height: 1024 },
  laptop: { width: 1440, height: 900 },
  tv: { width: 2560, height: 1440 },
} as const
