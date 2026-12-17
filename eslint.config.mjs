import withNuxt from './apps/web/.nuxt/eslint.config.mjs'

export default withNuxt(
  {
    ignores: [
      'apps/relay/worker-configuration.d.ts',
      '**/.nuxt/**',
      '**/.output/**',
      '.output/**',
      'playwright-report/**',
      'test-results/**',
      '.claude/worktrees/**',
    ],
  },
  {
    rules: {
      'vue/multi-word-component-names': 'off',
      'vue/html-self-closing': 'off',
      '@typescript-eslint/no-explicit-any': 'error',
    },
  },
  {
    // Code-health budgets (change code-health-for-agents): warnings until the large files are split.
    files: ['**/*.{ts,vue,mjs}'],
    ignores: [
      '**/test/**',
      'tests/**',
      '**/*.test.ts',
      '**/*.spec.ts',
      'apps/web/i18n/**',
      'apps/web/app/i18n/**',
      'packages/i18n/src/**',
    ],
    rules: {
      'max-lines': ['warn', { max: 300, skipBlankLines: true, skipComments: true }],
      'max-lines-per-function': ['warn', { max: 60, skipBlankLines: true, skipComments: true }],
      complexity: ['warn', 12],
    },
  },
)
