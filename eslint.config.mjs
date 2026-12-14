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
      'middlemanAPI/dist/**',
      'middlemanAPI/worker/**',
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
    files: ['middlemanAPI/worker.js'],
    languageOptions: {
      globals: {
        WB_KEY: 'readonly',
        DUMMYRESPONSE: 'readonly',
        Response: 'readonly',
        addEventListener: 'readonly',
        fetch: 'readonly'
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
