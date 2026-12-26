import { execFile } from 'node:child_process';
import { globSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { promisify } from 'node:util';
import { afterAll, describe, expect, it } from 'vitest';

const racine = import.meta.dirname;
const executer = promisify(execFile);
// le rapport JSON de Vitest va dans un fichier, pas sur la sortie standard
const rapports = mkdtempSync(join(tmpdir(), 'bedenator-paquets-'));

interface Rapport {
  testResults: { name: string }[];
}

describe('test:unit d’un paquet', () => {
  afterAll(() => rmSync(rapports, { recursive: true, force: true }));

  it.concurrent.each(globSync('{packages,apps}/*', { cwd: racine }))(
    '%s lance ses tests et eux seuls',
    async (dossier) => {
      const manifeste = readFileSync(join(racine, dossier, 'package.json'), 'utf8');
      const { name } = JSON.parse(manifeste) as { name: string };
      const rapport = join(rapports, `${dossier.replace('/', '-')}.json`);
      await executer(
        'corepack',
        ['pnpm', '--filter', name, 'test:unit', '--reporter=json', `--outputFile=${rapport}`],
        { cwd: racine },
      );
      const { testResults } = JSON.parse(readFileSync(rapport, 'utf8')) as Rapport;

      const attendus = globSync(`${dossier}/src/**/*.test.ts`, {
        cwd: racine,
        exclude: ['**/*.integration.test.ts'],
      });
      expect(testResults.map((resultat) => relative(racine, resultat.name)).sort()).toEqual(
        attendus.sort(),
      );
    },
  );
});
