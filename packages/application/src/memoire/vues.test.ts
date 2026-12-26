import {
  lireTome,
  type CleAlbum,
  type EvenementAlbum,
  type EvenementBibliotheque,
  type EvenementExemplaire,
  type EvenementSerie,
  type EvenementSouhait,
  type FicheAlbum,
  type Id,
} from '@bedenator/domain';
import { beforeEach, describe, expect, it } from 'vitest';
import type { UniteDeTravail, Vues } from '../ports.ts';
import { horlogeFixe, identifiantsEnSerie, MAINTENANT, uuid } from '../test/aides.ts';
import { creerUniteDeTravailMemoire } from './unite-de-travail.ts';

const BIBLIOTHEQUE = uuid(10);
const AUTRE_BIBLIOTHEQUE = uuid(11);
const SERIE = uuid(20);
const ALBUM = uuid(30);
const SOUHAIT = uuid(40);
const ETAGERE = uuid(50);

const fiche: FicheAlbum = {
  serieId: null,
  tome: null,
  titre: null,
  auteurs: [],
  editeur: null,
  isbn: null,
};
const cle: CleAlbum = { isbn: null, serie: null, tome: null, titre: null };

const exemplaire = (emplacementId: Id | null): EvenementExemplaire => ({
  type: 'ExemplaireAjoute',
  donnees: { albumId: ALBUM, proprietaires: [], emplacementId, dedicace: null, remarque: null },
});

describe('vues en mémoire', () => {
  let uow: UniteDeTravail;
  let operations: number;
  beforeEach(() => {
    uow = creerUniteDeTravailMemoire({ horloge: horlogeFixe, ids: identifiantsEnSerie() });
    operations = 0;
  });

  const contexte = (bibliothequeId: Id) => ({
    auteurId: uuid(1),
    bibliothequeId,
    operationId: uuid(100 + ++operations),
    typeOperation: 'simple' as const,
  });

  async function ajouter(
    flux: string,
    evenements: (
      | EvenementAlbum
      | EvenementBibliotheque
      | EvenementExemplaire
      | EvenementSerie
      | EvenementSouhait
    )[],
    bibliothequeId = BIBLIOTHEQUE,
  ): Promise<void> {
    await uow.executer(contexte(bibliothequeId), async (t) => {
      const { length } = await t.evenements.charger(flux);
      await t.evenements.ajouter(flux, length, evenements);
    });
  }

  const vue = <R>(lecture: (vues: Vues) => Promise<R>) => uow.lire(({ vues }) => lecture(vues));

  const ajouterSerie = (nom: string) =>
    ajouter(`serie-${SERIE}`, [{ type: 'SerieAjoutee', donnees: { nom } }]);

  it('trouve une série par son nom actuel, sans casse ni accents', async () => {
    await ajouterSerie('Ancien nom');
    await ajouter(`serie-${SERIE}`, [{ type: 'SerieRenommee', donnees: { nom: 'Ténébreuse' } }]);

    expect(await vue((v) => v.serieParNom(BIBLIOTHEQUE, ' tenebreuse '))).toEqual({
      id: SERIE,
      version: 2,
    });
    expect(await vue((v) => v.serieParNom(BIBLIOTHEQUE, 'Ancien nom'))).toBeNull();
    expect(await vue((v) => v.serieParNom(AUTRE_BIBLIOTHEQUE, 'Ténébreuse'))).toBeNull();
  });

  it('trouve les albums semblables par ISBN, ou par série, tome et titre', async () => {
    await ajouterSerie('Les Passagers du vent');
    await ajouter(`album-${ALBUM}`, [
      {
        type: 'AlbumAjoute',
        donnees: { ...fiche, serieId: SERIE, tome: lireTome('6'), titre: 'Bois d’ébène' },
      },
      { type: 'IsbnAssocie', donnees: { isbn: '9782344000000' } },
    ]);
    const trouve = [{ id: ALBUM, version: 2, titre: 'Bois d’ébène' }];
    const memeAlbum = {
      ...cle,
      serie: 'les passagers du vent',
      tome: lireTome('6'),
      titre: "Bois d'ebene",
    };
    const semblables = (b: Id, cherche: CleAlbum) =>
      vue((v) => v.albumsSemblables(b, cherche));

    expect(await semblables(BIBLIOTHEQUE, memeAlbum)).toEqual(trouve);
    expect(await semblables(BIBLIOTHEQUE, { ...cle, isbn: '9782344000000' })).toEqual(
      trouve,
    );
    expect(await semblables(BIBLIOTHEQUE, { ...memeAlbum, titre: 'Autre tome 6' })).toEqual([]);
    expect(await semblables(AUTRE_BIBLIOTHEQUE, memeAlbum)).toEqual([]);
  });

  it('trouve le souhait ouvert d’un album, tant qu’il n’est pas clos', async () => {
    const ouvert = () => vue((v) => v.souhaitOuvert(BIBLIOTHEQUE, ALBUM));
    const flux = `souhait-${SOUHAIT}`;
    expect(await ouvert()).toBeNull();

    await ajouter(flux, [
      { type: 'SouhaitAjoute', donnees: { albumId: ALBUM, manquantId: null } },
      { type: 'SouhaitCommande', donnees: {} },
    ]);
    expect(await ouvert()).toEqual({ id: SOUHAIT, version: 2 });
    expect(await vue((v) => v.souhaitOuvert(BIBLIOTHEQUE, uuid(31)))).toBeNull();
    expect(await vue((v) => v.souhaitOuvert(AUTRE_BIBLIOTHEQUE, ALBUM))).toBeNull();

    await ajouter(flux, [{ type: 'SouhaitAbandonne', donnees: {} }]);
    expect(await ouvert()).toBeNull();
  });

  it('compte les exemplaires actifs d’un emplacement', async () => {
    await ajouter(`exemplaire-${uuid(60)}`, [exemplaire(ETAGERE)]);
    await ajouter(`exemplaire-${uuid(61)}`, [
      exemplaire(null),
      { type: 'ExemplaireDeplace', donnees: { emplacementId: ETAGERE } },
    ]);
    await ajouter(`exemplaire-${uuid(62)}`, [
      exemplaire(ETAGERE),
      { type: 'ExemplaireRetire', donnees: {} },
    ]);
    await ajouter(`exemplaire-${uuid(63)}`, [exemplaire(null)]);

    expect(await vue((v) => v.exemplairesActifs(BIBLIOTHEQUE, ETAGERE))).toBe(2);
    expect(await vue((v) => v.exemplairesActifs(AUTRE_BIBLIOTHEQUE, ETAGERE))).toBe(0);
  });

  it('une bibliothèque sans série, album, exemplaire ni souhait est vide', async () => {
    const vide = () => vue((v) => v.bibliothequeVide(BIBLIOTHEQUE));
    await ajouter(`bibliotheque-${BIBLIOTHEQUE}`, [
      { type: 'BibliothequeCreee', donnees: { nom: 'Maison' } },
      { type: 'EmplacementAjoute', donnees: { emplacementId: ETAGERE, nom: 'Étagère' } },
    ]);
    await ajouter(
      `serie-${uuid(21)}`,
      [{ type: 'SerieAjoutee', donnees: { nom: 'Ailleurs' } }],
      AUTRE_BIBLIOTHEQUE,
    );
    expect(await vide()).toBe(true);

    await ajouterSerie('Ici');
    expect(await vide()).toBe(false);
  });

  it('retrouve la date d’un import par l’empreinte du fichier', async () => {
    const importer = (empreinte: string, typeOperation: 'import' | 'simple') =>
      uow.executer({ ...contexte(BIBLIOTHEQUE), typeOperation }, async (t) =>
        t.definirResume({ texte: 'Import', empreinte }),
      );
    await importer('abc', 'import');
    await importer('def', 'simple');

    expect(await vue((v) => v.importParEmpreinte(BIBLIOTHEQUE, 'abc'))).toBe(MAINTENANT);
    expect(await vue((v) => v.importParEmpreinte(BIBLIOTHEQUE, 'def'))).toBeNull();
    expect(await vue((v) => v.importParEmpreinte(BIBLIOTHEQUE, 'ghi'))).toBeNull();
    expect(await vue((v) => v.importParEmpreinte(AUTRE_BIBLIOTHEQUE, 'abc'))).toBeNull();
  });

  it('une écriture voit dans les vues ses propres ajouts', async () => {
    const trouvee = await uow.executer(contexte(BIBLIOTHEQUE), async (t) => {
      await t.evenements.ajouter(`serie-${SERIE}`, 0, [
        { type: 'SerieAjoutee', donnees: { nom: 'Neuve' } },
      ]);
      return t.vues.serieParNom(BIBLIOTHEQUE, 'Neuve');
    });

    expect(trouvee).toEqual({ id: SERIE, version: 1 });
  });
});
