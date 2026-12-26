import { execFile } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';

const racine = import.meta.dirname;
const exemples = join(racine, 'fixtures/architecture');

interface Resultat {
  modules: { source: string }[];
  summary: { violations: { rule: { name: string }; from: string; to: string }[] };
}

function analyser(
  dossier: string,
  chemins: string[],
  executable = join(racine, 'node_modules/.bin/depcruise'),
): Promise<Resultat> {
  return new Promise((resoudre, rejeter) => {
    execFile(
      executable,
      ['--config', join(racine, '.dependency-cruiser.cjs'), '--output-type', 'json', ...chemins],
      { cwd: dossier, maxBuffer: 64 * 1024 * 1024 },
      (erreur, stdout, stderr) => {
        // depcruise sort en erreur dès qu'il trouve une violation : seul le JSON fait foi
        try {
          resoudre(JSON.parse(stdout) as Resultat);
        } catch (illisible) {
          rejeter(new Error(stderr, { cause: erreur ?? illisible }));
        }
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
  }, 120_000);

  it('une sortie illisible fait échouer l’analyse avec la sortie d’erreur', async () => {
    const dossier = mkdtempSync(join(tmpdir(), 'bedenator-architecture-'));
    const enPanne = join(dossier, 'depcruise');
    writeFileSync(enPanne, '#!/bin/sh\necho "{ tronqu"\necho "panne du cruiser" >&2\n', {
      mode: 0o755,
    });

    try {
      await expect(analyser(dossier, [], enPanne)).rejects.toThrow('panne du cruiser');
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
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
    ['packages/domain/src/test/importe-pg.ts', 'domaine-sans-dependance'],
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
    'packages/application/src/test/aide.ts',
    'packages/application/src/permis.ts',
    'packages/application/src/permis.test.ts',
    'packages/contracts/src/permis.ts',
    'apps/web/src/permis.ts',
  ])('%s est permis', (fichier) => {
    expect(reglesEnfreintes(fichier)).toEqual([]);
  });
});
