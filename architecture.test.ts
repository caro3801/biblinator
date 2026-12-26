import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';

const racine = import.meta.dirname;
const exemples = join(racine, 'fixtures/architecture');

interface Resultat {
  modules: { source: string }[];
  summary: { violations: { rule: { name: string }; from: string; to: string }[] };
}

function analyser(dossier: string, chemins: string[]): Resultat {
  const { stdout, stderr } = spawnSync(
    join(racine, 'node_modules/.bin/depcruise'),
    ['--config', join(racine, '.dependency-cruiser.cjs'), '--output-type', 'json', ...chemins],
    { cwd: dossier, encoding: 'utf8' },
  );
  if (!stdout) throw new Error(stderr);
  return JSON.parse(stdout) as Resultat;
}

describe('architecture', () => {
  it('le dépôt ne viole aucune règle', () => {
    const { modules, summary } = analyser(racine, ['packages', 'apps']);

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

  let exemplesAnalyses: Resultat;
  beforeAll(() => {
    exemplesAnalyses = analyser(exemples, ['packages', 'apps']);
  });

  const reglesEnfreintes = (fichier: string) => {
    expect(exemplesAnalyses.modules.map((module) => module.source)).toContain(fichier);
    return exemplesAnalyses.summary.violations
      .filter((violation) => violation.from === fichier)
      .map((violation) => violation.rule.name);
  };

  it.each([
    ['packages/domain/src/importe-pg.ts', 'domaine-sans-dependance'],
    ['packages/application/src/importe-serveur.ts', 'application-vers-domaine-et-contrats'],
    ['packages/application/src/importe-contrat.ts', 'application-contrats-en-types'],
    ['packages/contracts/src/importe-pg.ts', 'contrats-vers-zod-et-domaine'],
    ['packages/contracts/src/importe-domaine.ts', 'contrats-domaine-en-types'],
    ['apps/web/src/importe-application.ts', 'interface-sans-application-ni-serveur'],
    ['apps/web/src/importe-serveur.ts', 'interface-sans-application-ni-serveur'],
  ])('%s enfreint seulement %s', (fichier, regle) => {
    expect(reglesEnfreintes(fichier)).toEqual([regle]);
  });

  it.each([
    'packages/domain/src/permis.test.ts',
    'packages/application/src/permis.ts',
    'packages/application/src/permis.test.ts',
    'packages/contracts/src/permis.ts',
    'apps/web/src/permis.ts',
  ])('%s est permis', (fichier) => {
    expect(reglesEnfreintes(fichier)).toEqual([]);
  });
});
