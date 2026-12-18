/** English, split per context like `fr.ts`. */
import type { fr } from './fr'
import { enBoard } from './en/board'
import { enChat } from './en/chat'
import { enCommon } from './en/common'
import { enEstimation } from './en/estimation'
import { enExports } from './en/exports'
import { enFacilitation } from './en/facilitation'
import { enLanding } from './en/landing'
import { enProfile } from './en/profile'
import { enSetup } from './en/setup'
import { enSync } from './en/sync'
import { enVoting } from './en/voting'

export const en: Record<keyof typeof fr, string> = {
  ...enBoard,
  ...enChat,
  ...enCommon,
  ...enEstimation,
  ...enExports,
  ...enFacilitation,
  ...enLanding,
  ...enProfile,
  ...enSetup,
  ...enSync,
  ...enVoting,
}
