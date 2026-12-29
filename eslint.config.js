const { defineConfig } = require('eslint/config');
const expo = require('eslint-config-expo/flat');
const prettier = require('eslint-config-prettier');

module.exports = defineConfig([
  expo,
  prettier,
  { ignores: ['dist/', 'android/', 'ios/', 'design/', 'test-results/', 'playwright-report/'] },
  {
    files: ['**/*.{ts,tsx}'],
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        { varsIgnorePattern: '^_', argsIgnorePattern: '^_' },
      ],
      '@typescript-eslint/consistent-type-imports': ['error', { fixStyle: 'inline-type-imports' }],
      // TypeScript already checks these, and does it more accurately.
      'import/namespace': 'off',
      'import/no-named-as-default-member': 'off',
      'no-console': ['error', { allow: ['error'] }],
    },
  },
  // These run on GitHub and print their progress.
  { files: ['tools/**'], rules: { 'no-console': 'off' } },
  {
    files: ['src/**'],
    ignores: ['**/__tests__/**'],
    rules: {
      'no-restricted-properties': [
        'error',
        { property: 'matchAll', message: 'Hermes on Android loses named groups. Use allMatches.' },
      ],
    },
  },
]);
