// Lint of the whole repository (npm run lint): the game (browser), the server and the scripts (Node). Only rules that
// find mistakes: the style is kept by review (docs/REVIEW_CHECKLIST.md).
import js from '@eslint/js';
import globals from 'globals';

export default [
  { ignores: ['**/node_modules/', 'dist/', 'dev/'] },
  js.configs.recommended,
  {
    languageOptions: { ecmaVersion: 'latest', sourceType: 'module' },
    rules: {
      'no-unused-vars': ['error', { args: 'none', caughtErrors: 'none', ignoreRestSiblings: true }],
      'no-duplicate-imports': 'error',
    },
  },
  { files: ['src/**/*.js'], languageOptions: { globals: globals.browser } },
  { files: ['server/**', '*.mjs', '*.js'], languageOptions: { globals: globals.node } },
  // Node scripts that also send code into the page (page.evaluate).
  { files: ['src/test/**'], languageOptions: { globals: { ...globals.node, ...globals.browser } } },
];
