// The lint: rules that make the type checker a stricter reviewer. `npm run lint` runs it, and CI with it.
//
// - No `any`, and nothing done with an `any` value: every value has a real type.
// - No `as` (but `as const`): a value's type is checked or proved, never asserted. Outside data (a save, a JSON
//   file, the DOM) is checked by a type guard where it comes in.
// - No `!`: where the code knows a value is there, `must` (src/must.ts) says so and checks it.
// - A switch over a union names every case, so adding a member shows every switch that has to handle it.
// - No comment switches a check off: no `eslint-disable`, `@ts-ignore` or `@ts-expect-error`.
//
// The rules cover STRICT less LATER. tsconfig.strict.json and tests/tsconfig.strict.json list what the compiler's
// index check covers. Once LATER is empty and those list everything, both cover the whole repo.
import tseslint from 'typescript-eslint';

const STRICT = ['src/**/*.ts', 'tests/**/*.ts', 'scripts/**/*.ts'];
// Files left out for now: two other pieces of work are changing them (the renderer's scenery upload and its shadows).
const LATER = [
  'src/main.ts', 'src/assetUrls.ts', 'src/engine/diorama.ts', 'src/engine/assets.ts',
  'src/scenes/hdView.ts', 'src/scenes/hdModels.ts', 'src/scenes/play.ts',
  'src/dev/lab/lab.ts', 'src/dev/lab/index.ts', 'src/dev/lab/catalogue.ts',
];

export default tseslint.config(
  { ignores: ['dist*/**', 'node_modules/**', 'android/**', 'release/**', 'electron/**', 'shots/**'] },
  {
    files: STRICT,
    ignores: LATER,
    languageOptions: {
      parser: tseslint.parser,
      parserOptions: { project: ['./tsconfig.json', './tests/tsconfig.json'], tsconfigRootDir: import.meta.dirname },
    },
    plugins: { '@typescript-eslint': tseslint.plugin },
    // no `eslint-disable` comments: a rule is met, never switched off on a line
    linterOptions: { noInlineConfig: true },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unsafe-assignment': 'error',
      '@typescript-eslint/no-unsafe-member-access': 'error',
      '@typescript-eslint/no-unsafe-call': 'error',
      '@typescript-eslint/no-unsafe-return': 'error',
      '@typescript-eslint/no-unsafe-argument': 'error',
      '@typescript-eslint/consistent-type-assertions': ['error', { assertionStyle: 'never' }],
      '@typescript-eslint/no-non-null-assertion': 'error',
      '@typescript-eslint/ban-ts-comment': ['error', { 'ts-expect-error': true, 'ts-ignore': true, 'ts-nocheck': true }],
      '@typescript-eslint/switch-exhaustiveness-check': ['error', { considerDefaultExhaustiveForUnions: false, requireDefaultForNonUnion: false }],
    },
  },
);
