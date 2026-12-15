// ESLint fijado en ci/calidad.sh. Solo reglas de corrección y mantenibilidad; ninguna de seguridad.
// Sin dependencias: los globales se declaran aquí para que `pnpm dlx eslint@<versión>` baste.
const node = {
  require: 'readonly',
  module: 'writable',
  exports: 'writable',
  __dirname: 'readonly',
  __filename: 'readonly',
  process: 'readonly',
  console: 'readonly',
  fetch: 'readonly',
  URL: 'readonly',
  setTimeout: 'readonly',
  clearTimeout: 'readonly',
};
const jest = {
  describe: 'readonly',
  test: 'readonly',
  expect: 'readonly',
  beforeAll: 'readonly',
  afterAll: 'readonly',
  beforeEach: 'readonly',
  afterEach: 'readonly',
};

const correccion = {
  'array-callback-return': 'error',
  'no-cond-assign': 'error',
  'no-constant-condition': 'error',
  'no-dupe-else-if': 'error',
  'no-dupe-keys': 'error',
  'no-duplicate-case': 'error',
  'no-fallthrough': 'error',
  'no-redeclare': 'error',
  'no-self-assign': 'error',
  'no-self-compare': 'error',
  'no-undef': 'error',
  'no-unreachable': 'error',
  'no-unsafe-finally': 'error',
  'no-unsafe-negation': 'error',
  'no-unused-vars': 'error',
  'no-use-before-define': ['error', { functions: false }],
  'use-isnan': 'error',
  'valid-typeof': 'error',
};
const mantenibilidad = {
  complexity: ['error', 10],
  eqeqeq: 'error',
  'max-depth': ['error', 3],
  'max-params': ['error', 4],
  'no-var': 'error',
  'prefer-const': 'error',
};

export default [
  { ignores: ['coverage/', 'node_modules/'] },
  {
    files: ['**/*.js'],
    languageOptions: { ecmaVersion: 2024, sourceType: 'commonjs', globals: node },
    rules: { ...correccion, ...mantenibilidad },
  },
  {
    files: ['**/*.mjs'],
    languageOptions: { ecmaVersion: 2024, sourceType: 'module', globals: node },
    rules: { ...correccion, ...mantenibilidad },
  },
  {
    files: ['tests/**/*.js'],
    languageOptions: { globals: { ...node, ...jest } },
  },
];
