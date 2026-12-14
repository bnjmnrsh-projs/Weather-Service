export default {
  extends: ['stylelint-config-standard-scss'],
  ignoreFiles: ['**/*.js', '**/vendor/**/*.{css,scss,sass}', 'docs/**'],
  plugins: [
    '@double-great/stylelint-a11y',
    'stylelint-high-performance-animation',
    'stylelint-no-unsupported-browser-features',
    'stylelint-use-nesting',
    'stylelint-order'
  ],
  rules: {
    // browserslist supported (Sass compiles nesting away)
    'plugin/no-unsupported-browser-features': [
      true,
      {
        severity: 'warning',
        ignorePartialSupport: true,
        ignore: ['css-nesting']
      }
    ],
    // a11y
    'a11y/media-prefers-reduced-motion': true,
    'a11y/no-outline-none': true,
    'a11y/selector-pseudo-class-focus': true,
    // nesting
    'csstools/use-nesting': 'always',
    // animations
    'plugin/no-low-performance-animation-properties': [
      true,
      {
        ignoreProperties: ['color', 'background-color', 'box-shadow']
      }
    ],
    // SCSS recommended
    'at-rule-no-unknown': null,
    'scss/at-rule-no-unknown': true,
    'scss/dollar-variable-pattern': '^[a-z][a-zA-Z0-9]+$',
    'scss/selector-no-redundant-nesting-selector': true,
    // Project conventions (Utopia --step--1 scale, legacy color/media syntax)
    'custom-property-pattern': '^([a-z][a-z0-9]*)(-{1,2}[a-z0-9]+)*$',
    'media-feature-range-notation': 'prefix',
    'color-function-notation': null,
    'color-function-alias-notation': null,
    'hue-degree-notation': null,
    'alpha-value-notation': null,
    'rule-empty-line-before': null,
    'at-rule-empty-line-before': null,
    'comment-empty-line-before': null,
    'scss/double-slash-comment-empty-line-before': null
  }
}
