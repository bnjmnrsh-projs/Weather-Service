import neostandard from 'neostandard'
import eslintConfigPrettier from 'eslint-config-prettier'
import json from '@eslint/json'

export default [
  {
    ignores: [
      'docs/**',
      'dist/**',
      'build/**',
      'src/js/vendor/**',
      'middlemanAPI/.wrangler/**',
      'middlemanAPI/fixtures/kv-bulk.json',
      'node_modules/**',
      'package-lock.json',
      'middlemanAPI/package-lock.json'
    ]
  },
  ...neostandard({
    env: ['browser'],
    noStyle: true
  }),
  {
    // Node based tests and scripts
    files: ['test/**', 'middlemanAPI/test/**', 'middlemanAPI/scripts/**'],
    languageOptions: {
      globals: {
        process: 'readonly'
      }
    }
  },
  {
    files: [
      'sass.js',
      'img.js',
      'rollup.config.mjs',
      'eslint.config.mjs',
      'stylelint.config.mjs',
      'svgo.config.mjs',
      '.browsersyncrc.js',
      '.prettierrc.js'
    ],
    languageOptions: {
      globals: {
        require: 'readonly',
        module: 'readonly',
        process: 'readonly'
      }
    }
  },
  {
    files: ['**/*.json'],
    plugins: { json },
    language: 'json/json',
    rules: {
      'json/no-duplicate-keys': 'error'
    }
  },
  eslintConfigPrettier
]
