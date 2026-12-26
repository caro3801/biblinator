import { join } from 'node:path';
import { ESLint } from 'eslint';
import { describe, expect, it } from 'vitest';

const eslint = new ESLint({ cwd: import.meta.dirname });

async function reglesEnfreintes(fichier: string, code: string) {
  const [resultat] = await eslint.lintText(code, {
    filePath: join(import.meta.dirname, fichier),
  });
  return resultat?.messages.map((message) => message.ruleId);
}

describe('eslint', () => {
  it('laisse vue-tsc vérifier les noms non définis des .vue', async () => {
    const composant = `<script setup lang="ts">
const delai: NodeJS.Timeout | undefined = undefined;
document.title = String(delai);
</script>
<template><p>ok</p></template>
`;
    expect(await reglesEnfreintes('apps/web/src/ExempleEssai.vue', composant)).toEqual([]);
  });

  it.each([
    "export { type A } from './a.ts';\n",
    "export { type A, type B as C } from './a.ts';\n",
  ])('refuse « %s », qui laisse un import à l’exécution', async (code) => {
    expect(await reglesEnfreintes('packages/domain/src/exemple.ts', code)).toEqual([
      'no-restricted-syntax',
    ]);
  });

  it.each([
    "export type { A, B } from './a.ts';\n",
    "export { type A, b } from './a.ts';\n",
    "export * from './a.ts';\n",
    'type A = string;\nexport { type A };\n',
  ])('permet « %s »', async (code) => {
    expect(await reglesEnfreintes('packages/domain/src/exemple.ts', code)).toEqual([]);
  });
});
