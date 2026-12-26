import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import vue from 'eslint-plugin-vue';
import tseslint from 'typescript-eslint';

export default defineConfig(
  globalIgnores(['**/dist/', 'fixtures/architecture/', 'data/', '.superpowers/']),
  js.configs.recommended,
  tseslint.configs.recommended,
  vue.configs['flat/essential'],
  // `import { type X }` laisse un import à l'exécution, que dependency-cruiser ne voit pas
  { files: ['**/*.ts', '**/*.vue'], rules: { '@typescript-eslint/no-import-type-side-effects': 'error' } },
  { files: ['**/*.vue'], languageOptions: { parserOptions: { parser: tseslint.parser } } },
  {
    files: ['**/*.cjs'],
    languageOptions: {
      sourceType: 'commonjs',
      globals: { require: 'readonly', module: 'writable', __dirname: 'readonly' },
    },
    rules: { '@typescript-eslint/no-require-imports': 'off' },
  },
);
