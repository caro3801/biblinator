import type { Commande } from '@bedenator/contracts';
import type { FicheAlbum } from '@bedenator/domain';
import { beforeEach, describe, expect, it } from 'vitest';
import { uuid } from '../test/aides.ts';
import {
  ALBUM_AILLEURS,
  creerCollection,
  FICHE_OKKO_1,
  FICHE_OKKO_2,
  OKKO,
  OKKO_1,
  OKKO_2_SOUHAITE,
  SOUHAIT,
  type Collection,
} from '../test/collection.ts';

const details = { proprietaires: [], emplacementId: null, dedicace: null, remarque: null };

type FicheSaisie = Extract<Commande, { type: 'CorrigerAlbum' }>['fiche'];
const saisir = ({ tome, titre, auteurs, editeur, isbn }: FicheAlbum): FicheSaisie => ({
  serie: 'Okko',
  tome,
  titre,
  auteurs,
  editeur,
  isbn,
});
const okko1 = saisir(FICHE_OKKO_1);
const okko2 = saisir(FICHE_OKKO_2);
const okko3 = { ...okko1, tome: { libelle: '3', numero: 3 }, titre: 'Le Cycle de la terre' };

describe('choix de l’album', () => {
  let collection: Collection;
  beforeEach(async () => {
    collection = await creerCollection();
  });

  const ajouter = (album: Extract<Commande, { type: 'AjouterExemplaire' }>['album']) =>
    collection.envoyer({ type: 'AjouterExemplaire', album, ...details });
  const types = async () => (await collection.nouveaux()).map(({ type }) => type);

  it('un album connu reçoit un second exemplaire', async () => {
    const { ids } = await ajouter({ albumId: OKKO_1 });

    expect(ids).toEqual({ albumId: OKKO_1, exemplaireId: expect.any(String) });
    expect(await types()).toEqual(['ExemplaireAjoute']);
  });

  it.each([
    ['inconnu', uuid(999)],
    ['d’une autre bibliothèque', ALBUM_AILLEURS],
  ])('un album %s est introuvable', async (_cas, albumId) => {
    await expect(ajouter({ albumId })).rejects.toMatchObject({ code: 'INTROUVABLE' });
    expect(await types()).toEqual([]);
  });

  it('un nouvel album rejoint la série retrouvée par son nom normalisé', async () => {
    const { ids } = await ajouter({ fiche: { ...okko3, serie: '  OKKÔ ' } });

    expect(await types()).toEqual(['AlbumAjoute', 'ExemplaireAjoute']);
    expect((await collection.etat.album(ids.albumId!)).fiche).toEqual({
      ...FICHE_OKKO_1,
      tome: okko3.tome,
      titre: okko3.titre,
    });
  });

  it('une série inconnue est créée, dans la même opération', async () => {
    const { ids } = await ajouter({ fiche: { ...okko3, serie: 'Aâma' } });

    expect(await types()).toEqual(['SerieAjoutee', 'AlbumAjoute', 'ExemplaireAjoute']);
    const { fiche } = await collection.etat.album(ids.albumId!);
    expect((await collection.etat.serie(fiche!.serieId!)).nom).toBe('Aâma');
    const operations = (await collection.nouveaux()).map(({ operationId }) => operationId);
    expect(new Set(operations).size).toBe(1);
  });

  it.each([null, '', '  '])('sans nom de série (%j), l’album est hors série', async (serie) => {
    const { ids } = await ajouter({ fiche: { ...okko3, serie } });

    expect((await collection.etat.album(ids.albumId!)).fiche!.serieId).toBeNull();
  });

  it('un album semblable est signalé et rien n’est écrit', async () => {
    await expect(ajouter({ fiche: okko1 })).rejects.toMatchObject({
      code: 'ALBUM_SEMBLABLE',
      details: {
        albums: [{ id: OKKO_1, version: 1, titre: FICHE_OKKO_1.titre }],
        souhaitOuvertId: null,
      },
    });
    expect(await types()).toEqual([]);
  });

  it('le souhait ouvert sur un album semblable est signalé', async () => {
    await expect(ajouter({ fiche: okko2 })).rejects.toMatchObject({
      code: 'ALBUM_SEMBLABLE',
      details: { albums: [{ id: OKKO_2_SOUHAITE }], souhaitOuvertId: SOUHAIT },
    });
  });

  it('le même ISBN suffit, quelle que soit son écriture', async () => {
    await ajouter({ fiche: { ...okko3, isbn: '978-2-07-036822-8' } });

    await expect(
      ajouter({ fiche: { ...okko3, titre: 'Autre titre', isbn: '2-07-036822-X' } }),
    ).rejects.toMatchObject({ code: 'ALBUM_SEMBLABLE' });
  });

  it('le tome est comparé d’après son libellé lu, « 1.0 » valant « 1 »', async () => {
    const tome = { libelle: '1.0', numero: null };

    await expect(ajouter({ fiche: { ...okko1, tome } })).rejects.toMatchObject({
      code: 'ALBUM_SEMBLABLE',
    });
  });

  it('confirmé nouveau, un album semblable est créé', async () => {
    const { ids } = await ajouter({ fiche: okko1, confirmeNouveau: true });

    expect(ids.albumId).not.toBe(OKKO_1);
    expect((await collection.etat.album(ids.albumId!)).fiche).toEqual(FICHE_OKKO_1);
  });

  it('un souhait signale aussi un album semblable', async () => {
    await expect(
      collection.envoyer({ type: 'AjouterSouhait', album: { fiche: okko1 }, statut: 'a_acheter' }),
    ).rejects.toMatchObject({ code: 'ALBUM_SEMBLABLE' });
  });
});

describe('CorrigerAlbum', () => {
  let collection: Collection;
  beforeEach(async () => {
    collection = await creerCollection();
  });
  const cible = { id: OKKO_1, version: 1 };

  it('remplace la fiche et garde la série retrouvée par son nom', async () => {
    await collection.envoyer({
      type: 'CorrigerAlbum',
      cible,
      fiche: { ...okko1, serie: 'okko', editeur: 'Glénat' },
    });

    expect((await collection.etat.album(OKKO_1)).fiche).toEqual({
      ...FICHE_OKKO_1,
      serieId: OKKO,
      editeur: 'Glénat',
    });
  });

  it('peut changer la série, créée au besoin', async () => {
    await collection.envoyer({ type: 'CorrigerAlbum', cible, fiche: { ...okko1, serie: 'Aâma' } });

    const { serieId } = (await collection.etat.album(OKKO_1)).fiche!;
    expect((await collection.etat.serie(serieId!)).nom).toBe('Aâma');
  });
});
