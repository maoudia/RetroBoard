import { describe, expect, it } from 'vitest'
// @ts-expect-error plain ESM script without types
import { detect, docsOnly, gate, releaseOnly } from '../scope.mjs'

describe('pull request scope', () => {
  it('skips the browser work only for a list made of documentation', () => {
    expect(docsOnly(['docs/roadmap.md', 'openspec/changes/x/tasks.md', 'README.md', 'docs/img/a.png'])).toBe(true)
    // anything else, a mix, an empty list or an unknown answer runs everything
    expect(docsOnly(['docs/a.md', 'apps/web/app/pages/index.vue'])).toBe(false)
    expect(docsOnly(['packages/domain/README.md'])).toBe(false)
    expect(docsOnly(['.github/workflows/e2e.yml'])).toBe(false)
    expect(docsOnly([])).toBe(false)
    expect(docsOnly(undefined)).toBe(false)
    // read by the site build and by a spec
    expect(docsOnly(['CHANGELOG.md'])).toBe(false)
    expect(docsOnly(['docs/self-hosting.md', 'docs/a.md'])).toBe(false)
  })

  it('detects from the changed files of a pull request, and never skips on another event or a failure', () => {
    const env = { EVENT_NAME: 'pull_request', REPO: 'o/r', PR_NUMBER: '1' }
    expect(detect(env, () => ['docs/a.md'])).toBe(true)
    expect(detect(env, () => ['docs/a.md', 'scripts/x.mjs'])).toBe(false)
    expect(detect(env, () => [])).toBe(false)
    expect(
      detect(env, () => {
        throw new Error('api down')
      }),
    ).toBe(false)
    expect(detect({ ...env, EVENT_NAME: 'workflow_dispatch' }, () => ['docs/a.md'])).toBe(false)
  })

  it('skips the browser work for a release that only moves the version and the changelog', () => {
    const pkg = (patch?: string) => ({ filename: 'package.json', patch })
    const bump = pkg('@@ -1,6 +1,6 @@\n {\n-  "version": "1.2.3",\n+  "version": "1.3.0",\n   "private": true,')
    const notes = [{ filename: 'CHANGELOG.md' }, { filename: '.release-please-manifest.json', patch: '' }]
    expect(releaseOnly([bump, ...notes])).toBe(true)
    // code, another line of package.json, or an answer that cannot be read runs everything
    expect(releaseOnly([bump, { filename: 'apps/web/nuxt.config.ts' }])).toBe(false)
    expect(releaseOnly([pkg('-  "version": "1.2.3",\n+  "version": "1.3.0",\n+  "postinstall": "x",')])).toBe(false)
    expect(releaseOnly([pkg('-    "vue": "3.0.0",\n+    "vue": "4.0.0",')])).toBe(false)
    expect(releaseOnly([pkg()])).toBe(false)
    expect(releaseOnly([])).toBe(false)
    expect(releaseOnly(undefined)).toBe(false)

    const env = { EVENT_NAME: 'workflow_dispatch', REPO: 'o/r', REF_NAME: 'release-please--branches--main' }
    const none = () => []
    expect(detect(env, none, () => [bump, ...notes])).toBe(true)
    expect(detect({ ...env, REF_NAME: 'main' }, none, () => [bump])).toBe(false)
    expect(detect({ ...env, EVENT_NAME: 'push' }, none, () => [bump])).toBe(false)
    expect(
      detect(env, none, () => {
        throw new Error('api down')
      }),
    ).toBe(false)
  })

  it('the gate passes on green shards, or on skipped shards after a positive docs-only answer, and nothing else', () => {
    expect(gate({ docsOnly: 'false', shards: 'success' })).toBe(true)
    expect(gate({ docsOnly: 'true', shards: 'skipped' })).toBe(true)
    expect(gate({ docsOnly: 'false', shards: 'skipped' })).toBe(false)
    expect(gate({ docsOnly: '', shards: 'skipped' })).toBe(false) // detection failed: the shards must not have been skipped
    expect(gate({ docsOnly: 'true', shards: 'failure' })).toBe(false)
    expect(gate({ docsOnly: 'false', shards: 'cancelled' })).toBe(false)
    expect(gate({ docsOnly: 'true', shards: 'cancelled' })).toBe(false)
    expect(gate({ docsOnly: 'false', shards: 'failure' })).toBe(false)
    expect(gate({ docsOnly: undefined, shards: undefined })).toBe(false)
  })
})
