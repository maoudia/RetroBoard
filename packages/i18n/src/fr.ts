/** Source language, split per context (change code-health-for-agents). Every key must exist here; `en.ts` is type checked against it. */
import { frBoard } from './fr/board'
import { frChat } from './fr/chat'
import { frCommon } from './fr/common'
import { frEstimation } from './fr/estimation'
import { frExports } from './fr/exports'
import { frFacilitation } from './fr/facilitation'
import { frLanding } from './fr/landing'
import { frProfile } from './fr/profile'
import { frSetup } from './fr/setup'
import { frSync } from './fr/sync'
import { frVoting } from './fr/voting'

export const fr = {
  ...frBoard,
  ...frChat,
  ...frCommon,
  ...frEstimation,
  ...frExports,
  ...frFacilitation,
  ...frLanding,
  ...frProfile,
  ...frSetup,
  ...frSync,
  ...frVoting,
} as const
