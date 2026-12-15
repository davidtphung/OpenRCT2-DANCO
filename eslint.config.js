import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import globals from 'globals';

export default tseslint.config(
  { ignores: ['dist', 'dist-e2e', 'node_modules', 'playwright-report', 'test-results', 'coverage', '.vercel', 'desktop', 'public/sw.js', 'supabase/functions'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      '@typescript-eslint/no-explicit-any': 'warn',
      'no-constant-condition': ['error', { checkLoops: false }],
      eqeqeq: ['error', 'smart'],
    },
  },
  {
    // The simulation must be deterministic: no wall clock, no unseeded randomness, no DOM.
    files: ['src/sim/**/*.ts'],
    rules: {
      'no-restricted-properties': [
        'error',
        { object: 'Math', property: 'random', message: 'Use the seeded RNG in src/sim/rng.ts.' },
        { object: 'Date', property: 'now', message: 'The sim runs on game ticks, not wall-clock time.' },
      ],
      'no-restricted-globals': ['error', 'window', 'document', 'localStorage', 'performance', 'fetch'],
      'no-restricted-syntax': ['error', { selector: "NewExpression[callee.name='Date']", message: 'The sim runs on game ticks, not wall-clock time.' }],
    },
  },
  { files: ['vite.config.ts'], rules: { '@typescript-eslint/no-explicit-any': 'off' } },
);
