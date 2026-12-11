// Bundles the CLI: the workspace packages (private TypeScript) go inside, the MCP SDK and zod stay npm dependencies.
import { build } from 'esbuild'
import { chmod } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
await build({
  absWorkingDir: root,
  entryPoints: ['src/cli.ts'],
  outfile: 'dist/cli.js',
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  external: ['@modelcontextprotocol/sdk', 'zod'],
  banner: { js: '#!/usr/bin/env node' },
})
await chmod(new URL('../dist/cli.js', import.meta.url), 0o755)
