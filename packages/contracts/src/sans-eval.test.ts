import { afterEach, expect, it, vi } from 'vitest';

afterEach(() => vi.unstubAllGlobals());

it('charger et vérifier un contrat ne fabrique aucun code, que la CSP du site refuserait', async () => {
  const fabrique = vi.fn(function () {});
  vi.stubGlobal('Function', fabrique);

  const { Identifiants } = await import('./index.ts');
  Identifiants.parse({ email: 'alice@exemple.fr', motDePasse: 'x' });

  expect(fabrique).not.toHaveBeenCalled();
});
