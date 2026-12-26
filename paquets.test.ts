import { execFile } from 'node:child_process';
import { globSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { promisify } from 'node:util';
import { describe, expect, it } from 'vitest';

const racine = import.meta.dirname;
const executer = promisify(execFile);

describe('test:unit d’un paquet', () => {
  it.concurrent.each(globSync('{packages,apps}/*', { cwd: racine }))(
    '%s lance ses tests et eux seuls',
    async (dossier) => {
      const manifeste = readFileSync(join(racine, dossier, 'package.json'), 'utf8');
      const { scripts } = JSON.parse(manifeste) as { scripts: Record<string, string> };
      // aucun autre caractère du shell : les arguments sont repris tels quels
      const commande = /^vitest run ([\w./ -]+)$/.exec(scripts['test:unit'] ?? '');
      expect(commande, 'le script doit être un simple `vitest run …`').not.toBeNull();
      // `list` choisit les mêmes fichiers que `run`, sans les exécuter
      const { stdout } = await executer(
        join(racine, 'node_modules/.bin/vitest'),
        ['list', ...commande![1]!.split(' '), '--filesOnly', '--json'],
        { cwd: join(racine, dossier) },
      );
      const fichiers = JSON.parse(stdout) as { file: string }[];

      const attendus = globSync(`${dossier}/src/**/*.test.ts`, {
        cwd: racine,
        exclude: ['**/*.integration.test.ts', '**/*.charge.test.ts'],
      });
      expect(fichiers.map(({ file }) => relative(racine, file)).sort()).toEqual(
        attendus.sort(),
      );
    },
  );
});
