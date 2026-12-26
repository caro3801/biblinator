import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import vue from 'eslint-plugin-vue';
import tseslint from 'typescript-eslint';

export default defineConfig(
  globalIgnores(['**/dist/', 'fixtures/architecture/', 'data/', '.superpowers/']),
  js.configs.recommended,
  tseslint.configs.recommended,
  vue.configs['flat/essential'],
  // Avec `verbatimModuleSyntax`, `import { type X }` et `export { type X } from` laissent un import
  // à l'exécution, que dependency-cruiser prend pour un import de types seuls.
  {
    files: ['**/*.ts', '**/*.vue'],
    rules: {
      '@typescript-eslint/no-import-type-side-effects': 'error',
      'no-restricted-syntax': [
        'error',
        {
          selector:
            'ExportNamedDeclaration[source][exportKind="value"]:has(ExportSpecifier[exportKind="type"]):not(:has(ExportSpecifier[exportKind="value"]))',
          message: 'Que des types : écrire `export type { X } from`.',
        },
      ],
    },
  },
  {
    files: ['**/*.vue'],
    languageOptions: { parserOptions: { parser: tseslint.parser } },
    rules: {
      // vue-tsc le vérifie déjà, et connaît les globales que cette règle ignore
      'no-undef': 'off',
      // nos composants sont importés par leur nom, français et en majuscule : aucun conflit avec HTML
      'vue/multi-word-component-names': 'off',
    },
  },
  {
    files: ['**/*.cjs'],
    languageOptions: {
      sourceType: 'commonjs',
      globals: { require: 'readonly', module: 'writable', __dirname: 'readonly' },
    },
    rules: { '@typescript-eslint/no-require-imports': 'off' },
  },
);
