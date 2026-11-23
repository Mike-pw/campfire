// Flat config with no extra plugins. The restricted-* rules enforce the security rules (§6)
// mechanically, so a grep audit isn't the only line of defence.
// Browser, worker and Node names the code uses (no plugin needed).
const GLOBALS = {
  AbortSignal: 'readonly',
  Blob: 'readonly',
  Buffer: 'readonly',
  Event: 'readonly',
  FileReader: 'readonly',
  HTMLElement: 'readonly',
  IDBKeyRange: 'readonly',
  Image: 'readonly',
  IntersectionObserver: 'readonly',
  KeyboardEvent: 'readonly',
  MouseEvent: 'readonly',
  MutationObserver: 'readonly',
  Notification: 'readonly',
  PointerEvent: 'readonly',
  Request: 'readonly',
  ResizeObserver: 'readonly',
  Response: 'readonly',
  TextDecoder: 'readonly',
  TextEncoder: 'readonly',
  URL: 'readonly',
  URLSearchParams: 'readonly',
  WebSocket: 'readonly',
  atob: 'readonly',
  btoa: 'readonly',
  caches: 'readonly',
  cancelAnimationFrame: 'readonly',
  clearInterval: 'readonly',
  clearTimeout: 'readonly',
  console: 'readonly',
  crypto: 'readonly',
  document: 'readonly',
  fetch: 'readonly',
  getComputedStyle: 'readonly',
  history: 'readonly',
  indexedDB: 'readonly',
  localStorage: 'readonly',
  location: 'readonly',
  matchMedia: 'readonly',
  navigator: 'readonly',
  performance: 'readonly',
  process: 'readonly',
  queueMicrotask: 'readonly',
  requestAnimationFrame: 'readonly',
  setInterval: 'readonly',
  setTimeout: 'readonly',
  structuredClone: 'readonly',
  window: 'readonly',
}

export default [
  { ignores: ['dist/', 'dev-dist/', 'node_modules/', 'android/'] },
  {
    files: ['**/*.js'],
    languageOptions: { ecmaVersion: 'latest', sourceType: 'module', globals: GLOBALS },
    rules: {
      'no-unused-vars': 'error',
      'no-dupe-keys': 'error',
      // Catches names that don't exist (a missing import once broke draws silently).
      'no-undef': 'error',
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
