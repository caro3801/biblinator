import { execFile } from 'node:child_process';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';

const racine = import.meta.dirname;
const exemples = join(racine, 'fixtures/architecture');

interface Resultat {
  modules: { source: string }[];
  summary: { violations: { rule: { name: string }; from: string; to: string }[] };
}

function analyser(dossier: string, chemins: string[]): Promise<Resultat> {
  return new Promise((resoudre, rejeter) => {
    execFile(
      join(racine, 'node_modules/.bin/depcruise'),
      ['--config', join(racine, '.dependency-cruiser.cjs'), '--output-type', 'json', ...chemins],
      { cwd: dossier, maxBuffer: 64 * 1024 * 1024 },
      (erreur, stdout, stderr) => {
        if (stdout) resoudre(JSON.parse(stdout) as Resultat);
        else rejeter(new Error(stderr, { cause: erreur }));
      },
    );
  });
}

describe('architecture', () => {
  let depot: Resultat;
  let exemplesAnalyses: Resultat;
  // les deux analyses en même temps : le démarrage de depcruise est le plus long
  beforeAll(async () => {
    [depot, exemplesAnalyses] = await Promise.all([
      analyser(racine, ['packages', 'apps']),
      analyser(exemples, ['packages', 'apps']),
    ]);
  });

  it('le dépôt ne viole aucune règle', () => {
    const { modules, summary } = depot;

    expect(modules.map((module) => module.source)).toEqual(
      expect.arrayContaining([
        'packages/domain/src/index.ts',
        'packages/application/src/index.ts',
        'packages/contracts/src/index.ts',
        'apps/server/src/index.ts',
        'apps/web/src/main.ts',
      ]),
    );
    expect(summary.violations).toEqual([]);
  });

  const reglesEnfreintes = (fichier: string) => {
    expect(exemplesAnalyses.modules.map((module) => module.source)).toContain(fichier);
    return exemplesAnalyses.summary.violations
      .filter((violation) => violation.from === fichier)
      .map((violation) => violation.rule.name);
  };

  it.each([
    ['packages/domain/src/importe-pg.ts', 'domaine-sans-dependance'],
    ['packages/domain/src/importe-pg.test.ts', 'domaine-sans-dependance'],
    ['packages/application/src/importe-serveur.ts', 'application-vers-domaine-et-contrats'],
    ['packages/application/src/importe-contrat.ts', 'application-contrats-en-types'],
    ['packages/contracts/src/importe-pg.ts', 'contrats-vers-zod-et-domaine'],
    ['packages/contracts/src/importe-domaine.ts', 'contrats-domaine-en-types'],
    ['apps/web/src/importe-application.ts', 'interface-sans-application-ni-serveur'],
    ['apps/web/src/importe-serveur.ts', 'interface-sans-application-ni-serveur'],
    ['packages/domain/src/importe-aide.ts', 'code-sans-aide-de-test'],
  ])('%s enfreint seulement %s', (fichier, regle) => {
    expect(reglesEnfreintes(fichier)).toEqual([regle]);
  });

  it.each([
    'packages/domain/src/permis.test.ts',
    // les aides de `src/test/` sont du code de test
    'packages/domain/src/test/aide.ts',
    'packages/application/src/permis.ts',
    'packages/application/src/permis.test.ts',
    'packages/contracts/src/permis.ts',
    'apps/web/src/permis.ts',
  ])('%s est permis', (fichier) => {
    expect(reglesEnfreintes(fichier)).toEqual([]);
  });
});
