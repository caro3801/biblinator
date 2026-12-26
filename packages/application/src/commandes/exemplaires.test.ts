import type { Commande } from '@bedenator/contracts';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { uuid } from '../test/aides.ts';
import {
  AILLEURS,
  ALICE,
  BRUNO,
  CAMILLE_INVITEE,
  creerCollection,
  EXEMPLAIRE,
  EXEMPLAIRE_RETIRE,
  exemplaireAjoute,
  GRENIER,
  OKKO_1,
  OKKO_2_SOUHAITE,
  SALON,
  SOUHAIT,
  SOUHAIT_AILLEURS,
  type Collection,
} from '../test/collection.ts';

type Changements = Extract<Commande, { type: 'ModifierExemplaires' }>['changements'];

const details = { proprietaires: [], emplacementId: null, dedicace: null, remarque: null };

let collection: Collection;
beforeEach(async () => {
  collection = await creerCollection();
});
const types = async () => (await collection.nouveaux()).map(({ type }) => type);
const operations = async () =>
  new Set((await collection.nouveaux()).map(({ operationId }) => operationId));

describe('AjouterExemplaire', () => {
  const ajouter = (ecart: object) =>
    collection.envoyer({
      type: 'AjouterExemplaire',
      album: { albumId: OKKO_1 },
      ...details,
      ...ecart,
    });

  it('garde propriétaires, emplacement, dédicace et remarque', async () => {
    const saisie = {
      proprietaires: [ALICE, BRUNO],
      emplacementId: SALON,
      dedicace: { auteur: 'Hub', date: '2024-05', lieu: null },
      remarque: 'Coin corné',
    };

    const { ids } = await ajouter(saisie);

    expect(await collection.etat.exemplaire(ids.exemplaireId!)).toMatchObject(saisie);
  });

  it.each([
    ['un invité comme propriétaire', { proprietaires: [CAMILLE_INVITEE] }, 'PROPRIETAIRE_INVALIDE'],
    ['un emplacement inconnu', { emplacementId: uuid(999) }, 'INTROUVABLE'],
    ['l’emplacement d’une autre bibliothèque', { emplacementId: AILLEURS }, 'INTROUVABLE'],
    ['un souhait inconnu', { souhaitRecuId: uuid(999) }, 'INTROUVABLE'],
    ['le souhait d’une autre bibliothèque', { souhaitRecuId: SOUHAIT_AILLEURS }, 'INTROUVABLE'],
    ['le souhait d’un autre album', { souhaitRecuId: SOUHAIT }, 'INTROUVABLE'],
  ])('refuse %s', async (_cas, ecart, code) => {
    await expect(ajouter(ecart)).rejects.toMatchObject({ code });
    expect(await types()).toEqual([]);
  });

  it('avec `souhaitRecuId`, clôt le souhait dans la même opération', async () => {
    const { ids } = await ajouter({
      album: { albumId: OKKO_2_SOUHAITE },
      souhaitRecuId: SOUHAIT,
    });

    expect(await collection.nouveaux()).toMatchObject([
      { type: 'ExemplaireAjoute', donnees: { albumId: OKKO_2_SOUHAITE } },
      { type: 'SouhaitRecu', donnees: { exemplaireId: ids.exemplaireId } },
    ]);
    expect((await operations()).size).toBe(1);
  });
});

describe('ModifierExemplaires', () => {
  const [A, B, C] = [uuid(71), uuid(72), uuid(73)];
  beforeEach(() =>
    collection.semer({
      [`exemplaire-${A}`]: [exemplaireAjoute(OKKO_1, [ALICE], SALON)],
      [`exemplaire-${B}`]: [exemplaireAjoute(OKKO_1, [BRUNO], GRENIER)],
      [`exemplaire-${C}`]: [exemplaireAjoute(OKKO_1, [], null)],
    }),
  );
  const modifier = (changements: Changements) =>
    collection.envoyer({ type: 'ModifierExemplaires', changements });
  const etats = () => Promise.all([A, B, C].map(collection.etat.exemplaire));

  it('une cible périmée sur trois : aucune n’est modifiée', async () => {
    const avant = await etats();

    await expect(
      modifier([
        { cible: { id: A, version: 1 }, modification: { proprietaires: [BRUNO] } },
        { cible: { id: B, version: 1 }, modification: { proprietaires: [ALICE] } },
        { cible: { id: C, version: 2 }, modification: { proprietaires: [ALICE] } },
      ]),
    ).rejects.toMatchObject({ code: 'CONFLIT_VERSION' });

    expect(await etats()).toEqual(avant);
  });

  it('un lot s’annule en rendant à chaque BD ses anciennes valeurs', async () => {
    const avant = await etats();
    const debut = (await collection.nouveaux()).length;
    const enCommun = { proprietaires: [ALICE, BRUNO], emplacementId: SALON };

    await modifier([A, B, C].map((id) => ({ cible: { id, version: 1 }, modification: enCommun })));
    expect(await etats()).toMatchObject([enCommun, enCommun, enCommun]);

    const versions = new Map<string, number>();
    for (const { flux, version } of await collection.nouveaux()) versions.set(flux, version);
    await modifier(
      [A, B, C].map((id, rang) => {
        const { proprietaires, emplacementId } = avant[rang]!;
        return {
          cible: { id, version: versions.get(`exemplaire-${id}`)! },
          modification: { proprietaires, emplacementId },
        };
      }),
    );

    expect(await etats()).toEqual(avant);
    const depuis = (await collection.nouveaux()).slice(debut);
    expect(new Set(depuis.map(({ operationId }) => operationId)).size).toBe(2);
  });

  it.each([
    [1, 'simple'],
    [200, 'lot'],
  ])('%i cible(s) : une seule opération, de type « %s »', async (nombre, typeOperation) => {
    const ids = Array.from({ length: nombre }, (_, rang) => uuid(2000 + rang));
    await collection.semer(
      Object.fromEntries(
        ids.map((id) => [`exemplaire-${id}`, [exemplaireAjoute(OKKO_1, [], null)]]),
      ),
    );
    const debut = (await collection.nouveaux()).length;
    const executer = vi.spyOn(collection.uow, 'executer');

    await modifier(
      ids.map((id) => ({ cible: { id, version: 1 }, modification: { proprietaires: [ALICE] } })),
    );

    const depuis = (await collection.nouveaux()).slice(debut);
    expect(depuis).toHaveLength(nombre);
    expect(new Set(depuis.map(({ operationId }) => operationId)).size).toBe(1);
    expect(executer).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ typeOperation }),
      expect.any(Function),
    );
  });

  it.each([
    ['un emplacement inconnu', { emplacementId: AILLEURS }, 'INTROUVABLE'],
    ['un invité comme propriétaire', { proprietaires: [CAMILLE_INVITEE] }, 'PROPRIETAIRE_INVALIDE'],
  ])('refuse %s', async (_cas, modification, code) => {
    await expect(modifier([{ cible: { id: A, version: 1 }, modification }])).rejects.toMatchObject({
      code,
    });
  });

  it('un exemplaire inconnu est introuvable', async () => {
    await expect(
      modifier([{ cible: { id: uuid(999), version: 1 }, modification: { remarque: 'Usé' } }]),
    ).rejects.toMatchObject({ code: 'INTROUVABLE' });
  });
});

describe('RetirerExemplaire et RetablirExemplaire', () => {
  it('retirer puis rétablir rend l’exemplaire à son emplacement', async () => {
    await collection.envoyer({ type: 'RetirerExemplaire', cible: { id: EXEMPLAIRE, version: 1 } });
    expect((await collection.etat.exemplaire(EXEMPLAIRE)).retire).toBe(true);

    await collection.envoyer({ type: 'RetablirExemplaire', cible: { id: EXEMPLAIRE, version: 2 } });
    expect(await collection.etat.exemplaire(EXEMPLAIRE)).toMatchObject({
      retire: false,
      emplacementId: SALON,
    });
  });

  it('rétablir dans un emplacement disparu le rend « à ranger »', async () => {
    await collection.envoyer({ type: 'RetirerExemplaire', cible: { id: EXEMPLAIRE, version: 1 } });
    await collection.envoyer({ type: 'RetirerEmplacement', version: 7, emplacementId: SALON });

    await collection.envoyer({
      type: 'RetablirExemplaire',
      cible: { id: EXEMPLAIRE_RETIRE, version: 2 },
    });

    expect(await collection.etat.exemplaire(EXEMPLAIRE_RETIRE)).toMatchObject({
      retire: false,
      emplacementId: null,
    });
  });
});
