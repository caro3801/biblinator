const { join } = require('node:path');

// Les fichiers `*.test.ts` et les aides rangées dans `src/test/`.
const AIDES = '^(packages|apps)/[^/]+/src/test/';
const TEST = `\\.test\\.ts$|${AIDES}`;
// Vitest est la seule bibliothèque admise en plus, et seulement dans les tests.
const VITEST = '(^|/)node_modules/vitest/|^vitest$';
const ZOD = '(^|/)node_modules/zod/|^zod(/|$)';

/** Depuis `dossier`, seules les cibles `permis` sont admises ; les tests ont en plus Vitest. */
const seulement = (name, dossier, permis) => [
  {
    name,
    severity: 'error',
    from: { path: `^${dossier}/`, pathNot: TEST },
    to: { pathNot: permis },
  },
  {
    name,
    severity: 'error',
    from: { path: `^${dossier}/(.*\\.test\\.ts$|src/test/)` },
    to: { pathNot: [...permis, VITEST] },
  },
];

/** La cible ne peut être importée qu'avec `import type`. */
const enTypes = (name, from, cible) => ({
  name,
  severity: 'error',
  from,
  to: { path: `^${cible}/`, dependencyTypesNot: ['type-only'] },
});

module.exports = {
  forbidden: [
    ...seulement('domaine-sans-dependance', 'packages/domain', ['^packages/domain/']),
    ...seulement('application-vers-domaine-et-contrats', 'packages/application', [
      '^packages/(application|domain|contracts)/',
    ]),
    ...seulement('contrats-vers-zod-et-domaine', 'packages/contracts', [
      '^packages/(contracts|domain)/',
      ZOD,
    ]),
    enTypes(
      'application-contrats-en-types',
      { path: '^packages/application/', pathNot: TEST },
      'packages/contracts',
    ),
    enTypes('contrats-domaine-en-types', { path: '^packages/contracts/' }, 'packages/domain'),
    {
      name: 'code-sans-aide-de-test',
      severity: 'error',
      from: { pathNot: TEST },
      to: { path: AIDES },
    },
    {
      name: 'interface-sans-application-ni-serveur',
      severity: 'error',
      from: { path: '^apps/web/' },
      // le nom du paquet couvre l'import non résolu (dépendance non déclarée)
      to: { path: '^(packages/application|apps/server)/|^@bedenator/(application|server)(/|$)' },
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    // sans cette option, les `import type` disparaissent de l'analyse
    tsPreCompilationDeps: true,
    tsConfig: { fileName: join(__dirname, 'tsconfig.base.json') },
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['types', 'import', 'default'],
    },
  },
};
