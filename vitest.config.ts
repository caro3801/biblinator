import { configDefaults, defineConfig } from 'vitest/config';

const INTEGRATION = '**/*.integration.test.ts';
const CHARGE = '**/*.charge.test.ts';
// démarrage du conteneur, téléchargement de l'image compris
const DEMARRAGE = 180_000;

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: 'unit',
          include: ['{architecture,eslint,paquets}.test.ts', '{packages,apps}/*/src/**/*.test.ts'],
          exclude: [...configDefaults.exclude, INTEGRATION, CHARGE],
          testTimeout: 30_000,
          hookTimeout: 30_000,
        },
      },
      {
        test: {
          name: 'integration',
          include: [`{packages,apps}/*/src/${INTEGRATION}`],
          testTimeout: 30_000,
          hookTimeout: DEMARRAGE,
        },
      },
      {
        test: {
          name: 'charge',
          include: [`{packages,apps}/*/src/${CHARGE}`],
          testTimeout: 60_000,
          hookTimeout: DEMARRAGE,
        },
      },
    ],
  },
});
