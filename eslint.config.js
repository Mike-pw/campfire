// Flat config with no extra plugins. The restricted-* rules enforce the security rules (§6)
// mechanically, so a grep audit isn't the only line of defence.
export default [
  { ignores: ['dist/', 'dev-dist/', 'node_modules/', 'android/'] },
  {
    files: ['**/*.js'],
    languageOptions: { ecmaVersion: 'latest', sourceType: 'module' },
    rules: {
      'no-unused-vars': 'error',
      'no-dupe-keys': 'error',
      'no-undef': 'off',
      'no-eval': 'error',
      'no-implied-eval': 'error',
      'no-new-func': 'error',
      'no-restricted-properties': [
        'error',
        { object: 'Math', property: 'random', message: 'Use crypto.getRandomValues.' },
      ],
      'no-restricted-syntax': [
        'error',
        {
          selector: 'AssignmentExpression[left.property.name=/^(innerHTML|outerHTML)$/]',
          message: 'Use textContent / DOM APIs. Never innerHTML.',
        },
        {
          selector: "CallExpression[callee.property.name='insertAdjacentHTML']",
          message: 'Never inject HTML strings.',
        },
        {
          selector:
            "CallExpression[callee.object.name='document'][callee.property.name=/^write(ln)?$/]",
          message: 'Never use document.write.',
        },
      ],
    },
  },
  {
    // App code must not log at all: easiest way to guarantee secrets/messages never hit a log.
    files: ['src/**/*.js', 'worker/**/*.js'],
    rules: { 'no-console': 'error' },
  },
]
