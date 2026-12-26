import type { EvenementMetier, Id } from '@bedenator/domain';
import { beforeEach, describe, expect, it } from 'vitest';
import { uuid } from '../test/aides.ts';
import {
  ALICE,
  creerCollection,
  exemplaireAjoute,
  FICHE_OKKO_1,
  OKKO,
  OKKO_1,
  OKKO_2_SOUHAITE,
  SALON,
  SERIE_AILLEURS,
  SOUHAIT,
  SUITE_MANQUANTE,
  TOME_5_MANQUANT,
  type Collection,
} from '../test/collection.ts';

let collection: Collection;
beforeEach(async () => {
  collection = await creerCollection();
});
const types = async () => (await collection.nouveaux()).map(({ type }) => type);

describe('AjouterSouhait sur un album', () => {
  it.each([
    ['a_acheter', ['SouhaitAjoute']],
    ['commande', ['SouhaitAjoute', 'SouhaitCommande']],
  ] as const)('au statut %s', async (statut, attendus) => {
    const { ids } = await collection.envoyer({
      type: 'AjouterSouhait',
      album: { albumId: OKKO_1 },
      statut,
    });

    expect(await types()).toEqual(attendus);
    expect(await collection.etat.souhait(ids.souhaitId!)).toEqual({ statut });
    expect((await collection.nouveaux())[0]!.donnees).toEqual({
      albumId: OKKO_1,
      manquantId: null,
    });
  });
});

describe('AjouterSouhait sur un manquant', () => {
  const souhaiter = (manquantId: Id | null, tome?: string, serieId = OKKO) =>
    collection.envoyer({
      type: 'AjouterSouhait',
      serieId,
      manquantId,
      ...(tome !== undefined && { tome }),
      statut: 'a_acheter',
    });

  const noter = (manquantId: Id, libelle: string): EvenementMetier => ({
    type: 'ManquantNote',
    donnees: {
      manquantId,
      tome: { libelle, numero: null },
      titre: null,
      fiabilite: 'sur',
      verifie: true,
      remarque: null,
    },
  });

  it('un tome précis : le souhait est lié à la note, sur un album créé d’après elle', async () => {
    const { ids } = await souhaiter(TOME_5_MANQUANT);

    expect(await collection.nouveaux()).toMatchObject([
      {
        type: 'AlbumAjoute',
        donnees: {
          serieId: OKKO,
          tome: { libelle: '5', numero: 5 },
          titre: "Le Cycle de l'air",
          auteurs: [],
          editeur: null,
          isbn: null,
        },
      },
      {
        type: 'SouhaitAjoute',
        donnees: { albumId: ids.albumId, manquantId: TOME_5_MANQUANT },
      },
    ]);
  });

  it.each([undefined, '', '  ', '3 et +', '5 à 8', '5-6', '1-1000'])(
    'un libellé ouvert avec le tome %j demande un tome précis',
    async (tome) => {
      await expect(souhaiter(SUITE_MANQUANTE, tome)).rejects.toMatchObject({ code: 'TOME_REQUIS' });
      expect(await types()).toEqual([]);
    },
  );

  it('un libellé ouvert avec un tome : nouveau manquant lié, libellé intact', async () => {
    const avant = (await collection.etat.serie(OKKO)).manquants;

    const { ids } = await souhaiter(SUITE_MANQUANTE, '2');

    const { manquants } = await collection.etat.serie(OKKO);
    expect(ids.manquantId).not.toBe(SUITE_MANQUANTE);
    expect(manquants.size).toBe(avant.size + 1);
    expect(manquants.get(SUITE_MANQUANTE)).toEqual(avant.get(SUITE_MANQUANTE));
    expect(manquants.get(ids.manquantId!)).toMatchObject({ tome: { libelle: '2', numero: 2 } });
    expect((await collection.nouveaux()).at(-1)).toMatchObject({
      type: 'SouhaitAjoute',
      donnees: { albumId: ids.albumId, manquantId: ids.manquantId },
    });
  });

  it('un trou détecté : manquant, album et souhait liés dans la même opération', async () => {
    const { ids } = await souhaiter(null, '3');

    const nouveaux = await collection.nouveaux();
    expect(nouveaux).toMatchObject([
      {
        type: 'ManquantNote',
        donnees: { manquantId: ids.manquantId, tome: { libelle: '3', numero: 3 }, verifie: false },
      },
      { type: 'AlbumAjoute', donnees: { serieId: OKKO, tome: { libelle: '3', numero: 3 } } },
      { type: 'SouhaitAjoute', donnees: { albumId: ids.albumId, manquantId: ids.manquantId } },
    ]);
    expect(new Set(nouveaux.map(({ operationId }) => operationId)).size).toBe(1);
  });

  it('un trou détecté sans tome est refusé', async () => {
    await expect(souhaiter(null)).rejects.toMatchObject({ code: 'TOME_REQUIS' });
  });

  it('un trou demandé en plage est refusé', async () => {
    await expect(souhaiter(null, '5 à 8')).rejects.toMatchObject({ code: 'TOME_REQUIS' });
  });

  it('une plage notée demande un tome précis, comme un libellé ouvert', async () => {
    const PLAGE = uuid(34);
    await collection.semer({ [`serie-${OKKO}`]: [noter(PLAGE, '6 à 8')] });

    await expect(souhaiter(PLAGE)).rejects.toMatchObject({ code: 'TOME_REQUIS' });

    const { ids } = await souhaiter(PLAGE, '6');
    expect((await collection.etat.serie(OKKO)).manquants.get(ids.manquantId!)).toMatchObject({
      tome: { libelle: '6', numero: 6 },
    });
  });

  it.each([
    ['un libellé ouvert', SUITE_MANQUANTE],
    ['un trou', null],
  ])('%s, avec un tome déjà noté : la note est réutilisée', async (_cas, manquantId) => {
    const { ids } = await souhaiter(manquantId, '5');

    expect(ids.manquantId).toBe(TOME_5_MANQUANT);
    expect(await collection.nouveaux()).toMatchObject([
      { type: 'AlbumAjoute', donnees: { titre: "Le Cycle de l'air" } },
      { type: 'SouhaitAjoute', donnees: { manquantId: TOME_5_MANQUANT } },
    ]);
  });

  it('une note sans numéro est réutilisée d’après son libellé', async () => {
    const INTEGRALE = uuid(34);
    await collection.semer({ [`serie-${OKKO}`]: [noter(INTEGRALE, 'Intégrale')] });

    expect((await souhaiter(null, 'integrale')).ids.manquantId).toBe(INTEGRALE);
  });

  it('une note retirée n’est pas réutilisée', async () => {
    await collection.semer({
      [`serie-${OKKO}`]: [{ type: 'ManquantRetire', donnees: { manquantId: TOME_5_MANQUANT } }],
    });

    expect((await souhaiter(null, '5')).ids.manquantId).not.toBe(TOME_5_MANQUANT);
  });

  describe('quand des albums correspondent déjà au manquant', () => {
    const [ALBUM, JUMEAU] = [uuid(43), uuid(44)];
    const ficheDuTome5 = {
      ...FICHE_OKKO_1,
      tome: { libelle: '5', numero: 5 },
      titre: "Le Cycle de l'air",
    };
    const album = (id: Id) => ({
      [`album-${id}`]: [{ type: 'AlbumAjoute' as const, donnees: ficheDuTome5 }],
    });
    const refuse = async (albums: Id[]) => {
      const { length } = await collection.nouveaux();
      await expect(souhaiter(TOME_5_MANQUANT)).rejects.toMatchObject({
        code: 'ALBUM_SEMBLABLE',
        details: {
          albums: albums.map((id) => ({ id, version: 1, titre: ficheDuTome5.titre })),
          souhaitOuvertId: null,
        },
      });
      expect(await collection.nouveaux()).toHaveLength(length);
    };

    it('un album possédé est signalé', async () => {
      await collection.semer({
        ...album(ALBUM),
        [`exemplaire-${uuid(52)}`]: [exemplaireAjoute(ALBUM, [], null)],
      });

      await refuse([ALBUM]);
    });

    it('un album dont l’exemplaire est retiré est repris', async () => {
      await collection.semer({
        ...album(ALBUM),
        [`exemplaire-${uuid(52)}`]: [
          exemplaireAjoute(ALBUM, [], null),
          { type: 'ExemplaireRetire', donnees: {} },
        ],
      });

      expect((await souhaiter(TOME_5_MANQUANT)).ids.albumId).toBe(ALBUM);
    });

    it('plusieurs albums sont signalés, même sans exemplaire', async () => {
      await collection.semer({ ...album(ALBUM), ...album(JUMEAU) });

      await refuse([ALBUM, JUMEAU]);
    });
  });

  it('après un abandon, le même manquant reprend le même album', async () => {
    const premier = await souhaiter(TOME_5_MANQUANT);
    await collection.envoyer({
      type: 'AbandonnerSouhait',
      cible: { id: premier.ids.souhaitId!, version: 1 },
    });

    const second = await souhaiter(TOME_5_MANQUANT);

    expect(second.ids.albumId).toBe(premier.ids.albumId);
    expect(second.ids.souhaitId).not.toBe(premier.ids.souhaitId);
  });

  it('un manquant déjà souhaité ne l’est pas deux fois', async () => {
    const { ids } = await souhaiter(TOME_5_MANQUANT);

    await expect(souhaiter(TOME_5_MANQUANT)).rejects.toMatchObject({
      code: 'ALBUM_SEMBLABLE',
      details: { albums: [{ id: ids.albumId }], souhaitOuvertId: ids.souhaitId },
    });
  });

  it('un manquant déjà souhaité est reconnu après correction du titre de l’album', async () => {
    const { ids } = await souhaiter(TOME_5_MANQUANT);
    await collection.envoyer({
      type: 'CorrigerAlbum',
      cible: { id: ids.albumId!, version: 1 },
      fiche: {
        serie: 'Okko',
        tome: { libelle: '5', numero: 5 },
        titre: 'Titre corrigé',
        auteurs: [],
        editeur: null,
        isbn: null,
      },
    });

    for (const [manquantId, tome] of [[TOME_5_MANQUANT], [null, '5']] as const) {
      await expect(souhaiter(manquantId, tome)).rejects.toMatchObject({
        code: 'ALBUM_SEMBLABLE',
        details: {
          albums: [{ id: ids.albumId, version: 2, titre: 'Titre corrigé' }],
          souhaitOuvertId: ids.souhaitId,
        },
      });
    }
  });

  it('un manquant inconnu ou une série d’une autre bibliothèque sont introuvables', async () => {
    await expect(souhaiter(uuid(999))).rejects.toMatchObject({ code: 'INTROUVABLE' });
    await expect(souhaiter(null, '3', SERIE_AILLEURS)).rejects.toMatchObject({
      code: 'INTROUVABLE',
    });
  });
});

describe('suite d’un souhait', () => {
  const cible = { id: SOUHAIT, version: 1 };
  const details = { proprietaires: [], emplacementId: null, dedicace: null, remarque: null };

  it('CommanderSouhait puis AbandonnerSouhait', async () => {
    await collection.envoyer({ type: 'CommanderSouhait', cible });
    expect(await collection.etat.souhait(SOUHAIT)).toEqual({ statut: 'commande' });

    await collection.envoyer({ type: 'AbandonnerSouhait', cible: { id: SOUHAIT, version: 2 } });
    expect(await collection.etat.souhait(SOUHAIT)).toEqual({ statut: 'clos' });
  });

  it('RecevoirSouhait crée l’exemplaire de l’album souhaité et clôt le souhait', async () => {
    const saisie = { ...details, proprietaires: [ALICE], emplacementId: SALON };

    const { ids } = await collection.envoyer({ type: 'RecevoirSouhait', cible, ...saisie });

    const nouveaux = await collection.nouveaux();
    expect(nouveaux).toMatchObject([
      { type: 'ExemplaireAjoute', donnees: { albumId: OKKO_2_SOUHAITE, ...saisie } },
      { type: 'SouhaitRecu', donnees: { exemplaireId: ids.exemplaireId } },
    ]);
    expect(new Set(nouveaux.map(({ operationId }) => operationId)).size).toBe(1);
  });

  it('un souhait clos ne se reçoit plus, et aucun exemplaire n’est créé', async () => {
    await collection.envoyer({ type: 'AbandonnerSouhait', cible });
    const { length } = await collection.nouveaux();

    await expect(
      collection.envoyer({
        type: 'RecevoirSouhait',
        cible: { id: SOUHAIT, version: 2 },
        ...details,
      }),
    ).rejects.toMatchObject({ code: 'SOUHAIT_CLOS' });

    expect(await collection.nouveaux()).toHaveLength(length);
  });
});
