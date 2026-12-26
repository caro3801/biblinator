import { describe, expect, it } from 'vitest';
import { horlogeFixe, identifiantsEnSerie, uuid } from '../test/aides.ts';
import { contratStockage } from '../test/contrat-stockage.ts';
import { creerUniteDeTravailMemoire } from './unite-de-travail.ts';

const deps = () => ({ horloge: horlogeFixe, ids: identifiantsEnSerie() });

contratStockage(async () => creerUniteDeTravailMemoire(deps()));

describe('comptes en mémoire', () => {
  it('rend les noms des seuls comptes connus', async () => {
    const comptes = new Map([
      [uuid(1), 'Alice'],
      [uuid(2), 'Bruno'],
    ]);
    const uow = creerUniteDeTravailMemoire({ ...deps(), comptes });

    expect(await uow.lire((t) => t.comptes.noms([uuid(1), uuid(3)]))).toEqual(
      new Map([[uuid(1), 'Alice']]),
    );
  });
});
