import js from '@eslint/js';
import globals from 'globals';

export default [
  { ignores: ['vendor/', 'scripts/vendor/', 'data/', 'node_modules/', '.claude/'] },
  js.configs.recommended,
  {
    languageOptions: { ecmaVersion: 2024, sourceType: 'module', globals: { ...globals.browser } },
    rules: {
      'no-unused-vars': ['error', { args: 'after-used', caughtErrors: 'none' }],
      'no-empty': ['error', { allowEmptyCatch: true }],
    },
  },
  // its helpers have short names, and one of them was once hidden by a list of the same name inside a board
  { files: ['js/map/boards.js'], rules: { 'no-shadow': 'error' } },
  { files: ['scripts/**', 'tests/**', '*.js'], languageOptions: { globals: { ...globals.node, ...globals.browser } } },
  { files: ['relay/**', 'sw.js'], languageOptions: { globals: { ...globals.serviceworker } } },
];
