import { describe, expect, it } from 'vitest'
// @ts-expect-error plain ESM script without types
import { safeToMerge } from '../dependabot-merge.mjs'

const commit = (type: string, login = 'dependabot[bot]') => ({
  login,
  message: `build(deps): bump x\n\n---\nupdated-dependencies:\n- dependency-name: x\n  dependency-type: direct:production\n  update-type: ${type}\n...\n`,
})

describe('the Dependabot auto-merge decision', () => {
  it('accepts patch and minor updates, in one or several dependencies', () => {
    expect(safeToMerge([commit('version-update:semver-patch')])).toBe(true)
    expect(safeToMerge([commit('version-update:semver-minor'), commit('version-update:semver-patch')])).toBe(true)
  })

  it('leaves a major update to a human, even when a patch comes with it', () => {
    expect(safeToMerge([commit('version-update:semver-major')])).toBe(false)
    expect(safeToMerge([commit('version-update:semver-patch'), commit('version-update:semver-major')])).toBe(false)
  })

  it('leaves a pull request with a commit of someone else, with no update type, or with no commit', () => {
    expect(safeToMerge([commit('version-update:semver-patch'), commit('version-update:semver-patch', 'someone')])).toBe(
      false,
    )
    expect(safeToMerge([{ login: 'dependabot[bot]', message: 'build(deps): bump x' }])).toBe(false)
    expect(safeToMerge([])).toBe(false)
  })
})
