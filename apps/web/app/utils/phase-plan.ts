/**
 * Reading the per-phase capability policy for the options (change phase-controls, group 3): which capabilities a phase
 * lets participants use, and which ones no phase of the plan allows. Pure, so it is tested without a board.
 */
import { capabilityOn, type Capability, type Phase } from '@retroboard/domain'

/** The switches of a phase, in display order; freeze comes last because it overrides the others. */
export const PLAN_CAPABILITIES = [
  'write',
  'publish',
  'group',
  'vote',
  'actions',
  'freeze',
] as const satisfies readonly Capability[]
/** The capabilities that mean something someone can do (freeze is not one of them). */
export const DOABLE = ['write', 'publish', 'group', 'vote', 'actions'] as const satisfies readonly Capability[]
export type Doable = (typeof DOABLE)[number]

/** What participants can do in the phase: nothing when it is frozen. */
export const doableIn = (phase: Pick<Phase, 'kind' | 'policy'>): Doable[] =>
  capabilityOn(phase, 'freeze') ? [] : DOABLE.filter((c) => capabilityOn(phase, c))

/** Capabilities that no phase of the plan lets participants use (a custom plan can trap a retro). Empty without phases. */
export const neverAllowed = (phases: readonly Pick<Phase, 'kind' | 'policy'>[]): Doable[] =>
  phases.length ? DOABLE.filter((c) => phases.every((p) => !doableIn(p).includes(c))) : []

/** Does any phase carry a stored policy? */
export const hasCustomPlan = (phases: readonly Pick<Phase, 'policy'>[]): boolean => phases.some((p) => !!p.policy)

/** The phases that carry a stored policy: the ones a "reset to recommended" for the whole board has to touch. */
export const customPhaseIds = (phases: readonly Pick<Phase, 'id' | 'policy'>[]): string[] =>
  phases.filter((p) => p.policy).map((p) => p.id)
