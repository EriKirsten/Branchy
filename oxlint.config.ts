import cloudflare from '@cloudflare/oxlint-config';
import { defineConfig } from 'oxlint';

// The lint rules of @cloudflare/oxlint-config, taken on 9 December 2026 the way its skill says
// (/oxlint-config): every rule that fired on that day is switched off below, with how often it
// fired, so that the lint passes. They are to be looked at one by one: switch one on, mend what it
// finds or say beside it why it stays off, and commit that alone.
export default defineConfig({
  extends: [cloudflare],
  env: cloudflare.env,
  // The screens and the scripts are linted. The C# parts are not JavaScript, the canvas's
  // sources are design pictures, and dist is built.
  ignorePatterns: [...cloudflare.ignorePatterns, 'dist/**', 'design/**', 'service/**', 'desktop/**', 'public/**'],
  rules: {
    'typescript/no-unsafe-member-access':                'off', // 1936
    'typescript/no-unsafe-assignment':                   'off', // 750
    'curly':                                             'off', // 663
    'typescript/no-unsafe-call':                         'off', // 416
    'typescript/no-unsafe-argument':                     'off', // 309
    'typescript/array-type':                             'off', // 148
    'typescript/no-unsafe-return':                       'off', // 123
    'unicorn/numeric-separators-style':                  'off', // 77
    'typescript/no-unsafe-type-assertion':               'off', // 69
    'typescript/no-floating-promises':                   'off', // 68
    'unicorn/consistent-function-scoping':               'off', // 56
    'unicorn/catch-error-name':                          'off', // 52
    'import/consistent-type-specifier-style':            'off', // 31
    'unicorn/prefer-string-replace-all':                 'off', // 27
    'quality/no-known-value-widening':                   'off', // 22
    'typescript/use-unknown-in-catch-callback-variable': 'off', // 20
    'quality/no-chained-type-assertions':                'off', // 20
    'unicorn/prefer-at':                                 'off', // 16
    'quality/no-unsafe-dictionary-type':                 'off', // 16
    'typescript/ban-ts-comment':                         'off', // 13
    'react/button-has-type':                             'off', // 11
    'quality/no-conditional-empty-object-spread':        'off', // 11
    'no-promise-executor-return':                        'off', // 11
    'no-console':                                        'off', // 11
    'quality/no-array-filter-map':                       'off', // 9
    'quality/no-reduce-accumulator-copy':                'off', // 8
    'typescript/no-misused-promises':                    'off', // 6
    'no-empty':                                          'off', // 6
    'unicorn/prefer-number-properties':                  'off', // 5
    'unicorn/no-useless-spread':                         'off', // 5
    'typescript/no-non-null-assertion':                  'off', // 5
    'unicorn/prefer-string-raw':                         'off', // 4
    'unicorn/prefer-set-has':                            'off', // 4
    'oxc/no-accumulating-spread':                        'off', // 3
    'eqeqeq':                                            'off', // 3
    'unicorn/prefer-dom-node-append':                    'off', // 2
    'typescript/no-unnecessary-type-assertion':          'off', // 2
    'react/no-unescaped-entities':                       'off', // 2
    'quality/no-unknown-returns':                        'off', // 2
    'typescript/require-array-sort-compare':             'off', // 1
    'typescript/no-misused-spread':                      'off', // 1
    'typescript/consistent-type-imports':                'off', // 1
    'prefer-object-has-own':                             'off', // 1
    'prefer-const':                                      'off', // 1
    'object-shorthand':                                  'off', // 1
    'no-useless-assignment':                             'off', // 1
    // 'no-unused-vars' is on again since 9 December 2026: the one it found (a leftover of Applications) is gone.
    //'no-unused-vars':                                    'off', // 1
    'no-async-promise-executor':                         'off', // 1
    '@nkzw/no-instanceof': 'off', // 1
  },
  // The preset switches this one on again for TypeScript files: it is switched off there as well (68).
  overrides: [{ files: ['**/*.{ts,tsx,mts,cts}'], rules: { 'typescript/no-floating-promises': 'off' } }],
});
