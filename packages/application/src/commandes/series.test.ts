import { beforeEach, describe, expect, it } from 'vitest';
import { uuid } from '../test/aides.ts';
import {
  creerCollection,
  OKKO,
  SERIE_AILLEURS,
  SUITE_MANQUANTE,
  TOME_5_MANQUANT,
  type Collection,
} from '../test/collection.ts';

const manquant = {
  tome: { libelle: '7', numero: 7 },
  titre: 'Le Cycle du feu',
  fiabilite: 'probable',
  verifie: true,
  remarque: 'vu en librairie',
} as const;

describe('commandes des séries', () => {
  let collection: Collection;
  beforeEach(async () => {
    collection = await creerCollection();
  });
  const etat = () => collection.etat.serie(OKKO);

  it('SuivreSerie puis RenommerSerie', async () => {
    await collection.envoyer({
      type: 'SuivreSerie',
      cible: { id: OKKO, version: 5 },
      suivie: false,
    });
    await collection.envoyer({
      type: 'RenommerSerie',
      cible: { id: OKKO, version: 6 },
      nom: 'Okko (Hub)',
    });

    expect(await etat()).toMatchObject({ suivie: false, nom: 'Okko (Hub)' });
  });

  describe('RenommerSerie', () => {
    const AAMA = uuid(34);
    beforeEach(() =>
      collection.semer({ [`serie-${AAMA}`]: [{ type: 'SerieAjoutee', donnees: { nom: 'Aâma' } }] }),
    );
    const renommer = (nom: string) =>
      collection.envoyer({ type: 'RenommerSerie', cible: { id: OKKO, version: 5 }, nom });

    it('refuse le nom d’une autre série, à la casse et aux accents près', async () => {
      await expect(renommer(' AAMA ')).rejects.toMatchObject({ code: 'SERIE_EXISTE' });

      expect((await etat()).nom).toBe('Okko');
    });

    it('permet de changer la casse et les accents de son propre nom', async () => {
      await renommer('OKKÔ');

      expect((await etat()).nom).toBe('OKKÔ');
    });

    it('le permet même si une autre série porte déjà ce nom', async () => {
      await collection.semer({
        [`serie-${uuid(29)}`]: [{ type: 'SerieAjoutee', donnees: { nom: 'okko' } }],
      });

      await renommer('OKKO');

      expect((await etat()).nom).toBe('OKKO');
    });

    it('permet le nom d’une série d’une autre bibliothèque', async () => {
      await collection.semer({
        [`serie-${AAMA}`]: [{ type: 'SerieRenommee', donnees: { nom: 'Thorgal' } }],
      });

      await renommer('Aâma');

      expect((await etat()).nom).toBe('Aâma');
    });
  });

  it('NoterManquant garde tous les champs et rend l’identifiant du manquant', async () => {
    const { ids } = await collection.envoyer({
      type: 'NoterManquant',
      serieId: OKKO,
      ...manquant,
    });

    const manquantId = ids.manquantId!;
    expect((await etat()).manquants.get(manquantId)).toEqual({ manquantId, ...manquant });
  });

  it('RetirerManquant ne retire que celui-là', async () => {
    await collection.envoyer({
      type: 'RetirerManquant',
      serieId: OKKO,
      version: 5,
      manquantId: TOME_5_MANQUANT,
    });

    expect([...(await etat()).manquants.keys()]).toEqual([SUITE_MANQUANTE]);
  });

  it('IgnorerTrou puis RetablirTrou', async () => {
    await collection.envoyer({ type: 'IgnorerTrou', serieId: OKKO, version: 5, numero: 3 });
    await collection.envoyer({ type: 'RetablirTrou', serieId: OKKO, version: 6, numero: 9 });

    expect((await etat()).ignores).toEqual(new Set([3]));
  });

  it('la série d’une autre bibliothèque est introuvable', async () => {
    await expect(
      collection.envoyer({ type: 'NoterManquant', serieId: SERIE_AILLEURS, ...manquant }),
    ).rejects.toMatchObject({ code: 'INTROUVABLE' });
  });
});
