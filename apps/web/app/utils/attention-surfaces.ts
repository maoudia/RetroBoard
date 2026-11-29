export interface SurfaceEnv {
  /** The Notification API exists. */
  notification: boolean
  /** `navigator.setAppBadge` exists. */
  badge: boolean
}

/** The i18n keys of what works on this browser, in order of how loud a surface is (system, badge, icon, title). */
export function attentionSurfaces(env: SurfaceEnv): string[] {
  return [
    env.notification ? 'attention.surface.system.yes' : 'attention.surface.system.no',
    env.badge ? 'attention.surface.badge.yes' : 'attention.surface.badge.no',
    'attention.surface.favicon',
    'attention.surface.title',
  ]
}
