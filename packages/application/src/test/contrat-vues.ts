import type { AlbumVue, CaseVue, SerieVue } from '@bedenator/contracts';
import {
  lireTome,
  type CleAlbum,
  type EvenementExemplaire,
  type EvenementMetier,
  type FicheAlbum,
  type Id,
} from '@bedenator/domain';
import { beforeEach, describe, expect, it } from 'vitest';
import type { UniteDeTravail, Vues } from '../ports.ts';
import { lireCollection, lireMembres, lireSouhaits } from '../requetes/collection.ts';
import { lireHistorique } from '../requetes/historique.ts';
import { horlogeFixe, identifiantsEnSerie, MAINTENANT, uuid } from './aides.ts';
import {
  ALICE,
  AUTRE_BIBLIOTHEQUE,
  BIBLIOTHEQUE,
  BRUNO,
  CAMILLE_INVITEE,
  COMPTES,
  creerCollection,
  DORA_ETRANGERE,
  EXEMPLAIRE,
  EXEMPLAIRE_RETIRE,
  exemplaireAjoute,
  FICHE_OKKO_1,
  FICHE_OKKO_2,
  GRENIER,
  INVITATION,
  OKKO,
  OKKO_1,
  OKKO_2_SOUHAITE,
  SALON,
  SOUHAIT,
  SUITE_MANQUANTE,
  TOME_5_MANQUANT,
  type Collection,
  type CreerUniteDeTravail,
} from './collection.ts';

const SERIE = uuid(70);
const ALBUM = uuid(71);
const ETAGERE = uuid(72);
/** A supprimé son compte. */
const EVE = uuid(5);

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

/** Ce que toute réalisation des vues doit respecter. `creer` rend un stockage vide. */
export function contratVues(creer: CreerUniteDeTravail): void {
  describe('recherches', () => contratRecherches(creer));
  describe('lectures', () => contratLectures(creer));
}

function contratRecherches(creer: CreerUniteDeTravail): void {
  let uow: UniteDeTravail;
  let operations: number;
  beforeEach(async () => {
    uow = await creer({ horloge: horlogeFixe, ids: identifiantsEnSerie(), comptes: COMPTES });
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
    evenements: EvenementMetier[],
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

  it('rend le plus ancien de deux albums semblables ou de deux séries de même nom', async () => {
    // écrits dans l'ordre inverse : c'est l'identifiant qui porte l'ancienneté
    for (const id of [uuid(82), uuid(81)]) {
      await ajouter(`serie-${id}`, [{ type: 'SerieAjoutee', donnees: { nom: 'Aâma' } }]);
      await ajouter(`album-${id}`, [
        { type: 'AlbumAjoute', donnees: { ...fiche, titre: 'Vents contraires' } },
      ]);
    }

    expect(await vue((v) => v.serieParNom(BIBLIOTHEQUE, 'aama'))).toMatchObject({ id: uuid(81) });
    const cherche = { ...cle, titre: 'vents  CONTRAIRES' };
    expect(await vue((v) => v.albumsSemblables(BIBLIOTHEQUE, cherche))).toMatchObject([
      { id: uuid(81) },
      { id: uuid(82) },
    ]);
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
}

function contratLectures(creer: CreerUniteDeTravail): void {
  let collection: Collection;
  beforeEach(async () => {
    collection = await creerCollection(creer);
  });

  const ctx = (auteurId: Id = ALICE) => ({ auteurId, bibliothequeId: BIBLIOTHEQUE });
  const lire = (auteurId?: Id) => lireCollection(collection.deps, ctx(auteurId));
  const historique = (page = {}) => lireHistorique(collection.deps, ctx(), page);
  const derniere = async () => (await historique()).lignes[0]!;

  const serieLue = async (id: Id, auteurId?: Id): Promise<SerieVue | undefined> =>
    (await lire(auteurId)).series.find((serie) => serie.id === id);
  const enBref = (cases: CaseVue[] = []) =>
    cases.map((c) =>
      c.type === 'album' ? `album ${c.album.tome?.libelle}` : `${c.statut} ${c.tome.libelle}`,
    );
  const casesOkko = async () => enBref((await serieLue(OKKO))?.cases);

  const okko1: AlbumVue = {
    id: OKKO_1,
    version: 1,
    ...FICHE_OKKO_1,
    exemplaires: [
      {
        id: EXEMPLAIRE,
        version: 1,
        proprietaires: [ALICE],
        emplacementId: SALON,
        dedicace: null,
        remarque: null,
      },
    ],
  };
  const okko2: AlbumVue = { id: OKKO_2_SOUHAITE, version: 1, ...FICHE_OKKO_2, exemplaires: [] };

  /** L'album `n` et son exemplaire `n + 1000`. */
  const possede = (n: number, ecart: Partial<FicheAlbum>) => ({
    [`album-${uuid(n)}`]: [
      { type: 'AlbumAjoute' as const, donnees: { ...FICHE_OKKO_1, ...ecart } },
    ],
    [`exemplaire-${uuid(n + 1000)}`]: [exemplaireAjoute(uuid(n), [], null)],
  });
  const serieNommee = (id: Id, nom: string): Record<string, EvenementMetier[]> => ({
    [`serie-${id}`]: [{ type: 'SerieAjoutee', donnees: { nom } }],
  });

  describe('collection', () => {
    it('rend à un membre séries, manquants, emplacements et personnes', async () => {
      expect(await lire()).toEqual({
        version: 7,
        series: [
          {
            id: OKKO,
            version: 5,
            nom: 'Okko',
            suivie: true,
            cases: [
              { type: 'album', album: okko1 },
              {
                type: 'manquant',
                manquantId: TOME_5_MANQUANT,
                tome: { libelle: '5', numero: 5 },
                titre: "Le Cycle de l'air",
                statut: 'manquant',
                fiabilite: 'sur',
                verifie: true,
                remarque: null,
              },
              {
                type: 'manquant',
                manquantId: SUITE_MANQUANTE,
                tome: { libelle: '2 et +', numero: null },
                titre: null,
                statut: 'manquant',
                fiabilite: 'a_verifier',
                verifie: false,
                remarque: null,
              },
            ],
          },
        ],
        horsSerie: [],
        emplacements: [
          { id: GRENIER, nom: 'Grenier' },
          { id: SALON, nom: 'Salon' },
        ],
        personnes: [
          { id: ALICE, nom: 'Alice', role: 'membre' },
          { id: BRUNO, nom: 'Bruno', role: 'membre' },
          { id: CAMILLE_INVITEE, nom: 'Camille', role: 'invite' },
        ],
      });
    });

    it('oublie un album dont le seul exemplaire est retiré, puis le retrouve', async () => {
      await collection.semer({
        ...serieNommee(SERIE, 'Aâma'),
        ...possede(80, { serieId: SERIE }),
        ...possede(81, { serieId: null, tome: null, titre: 'Seul' }),
      });
      const presents = async () => {
        const { series, horsSerie } = await lire();
        return [...series.map(({ nom }) => nom), ...horsSerie.map(({ titre }) => titre)];
      };
      expect(await presents()).toEqual(['Aâma', 'Okko', 'Seul']);

      for (const id of [uuid(1080), uuid(1081)]) {
        await collection.envoyer({ type: 'RetirerExemplaire', cible: { id, version: 1 } });
      }
      expect(await presents()).toEqual(['Okko']);

      await collection.envoyer({
        type: 'RetablirExemplaire',
        cible: { id: uuid(1081), version: 2 },
      });
      expect(await presents()).toEqual(['Okko', 'Seul']);
    });

    it('garde une série suivie dont il ne reste aucun exemplaire', async () => {
      await collection.envoyer({
        type: 'RetirerExemplaire',
        cible: { id: EXEMPLAIRE, version: 1 },
      });

      expect(await casesOkko()).toEqual(['manquant 5', 'manquant 2 et +']);
      expect(await serieLue(OKKO, CAMILLE_INVITEE)).toBeUndefined();
    });

    it('sans suivi, masque les manquants et les rend quand le suivi reprend', async () => {
      await collection.semer(possede(80, { tome: lireTome('3') }));
      const toutes = ['album 1', 'manquant 2', 'album 3', 'manquant 5', 'manquant 2 et +'];
      expect(await casesOkko()).toEqual(toutes);

      const suivre = (version: number, suivie: boolean) =>
        collection.envoyer({ type: 'SuivreSerie', cible: { id: OKKO, version }, suivie });
      await suivre(5, false);
      expect(await casesOkko()).toEqual(['album 1', 'album 3']);

      await suivre(6, true);
      expect(await casesOkko()).toEqual(toutes);
    });

    it('ne signale ni un trou ignoré ni un manquant retiré', async () => {
      await collection.semer(possede(80, { tome: lireTome('3') }));
      await collection.envoyer({ type: 'IgnorerTrou', serieId: OKKO, version: 5, numero: 2 });
      await collection.envoyer({
        type: 'RetirerManquant',
        serieId: OKKO,
        version: 6,
        manquantId: TOME_5_MANQUANT,
      });
      expect(await casesOkko()).toEqual(['album 1', 'album 3', 'manquant 2 et +']);

      await collection.envoyer({ type: 'RetablirTrou', serieId: OKKO, version: 7, numero: 2 });
      expect(await casesOkko()).toEqual(['album 1', 'manquant 2', 'album 3', 'manquant 2 et +']);
    });

    it('ne donne à un invité ni manquant, ni album sans exemplaire, ni la liste des membres', async () => {
      await collection.semer(possede(80, { tome: lireTome('3') }));

      const vue = await lire(CAMILLE_INVITEE);

      expect(enBref(vue.series[0]?.cases)).toEqual(['album 1', 'album 3']);
      expect(vue.horsSerie).toEqual([]);
      // Alice possède une BD : son nom se lit sur la fiche
      expect(vue.personnes).toEqual([{ id: ALICE, nom: 'Alice', role: 'membre' }]);
      const texte = JSON.stringify(vue);
      for (const cache of [OKKO_2_SOUHAITE, TOME_5_MANQUANT, SOUHAIT, 'manquant', INVITATION]) {
        expect(texte).not.toContain(cache);
      }
    });

    it('range les cases par numéro, puis les libellés sans numéro', async () => {
      const passagers = { serieId: SERIE };
      await collection.semer({
        ...serieNommee(SERIE, 'Les Passagers du vent'),
        ...possede(80, { ...passagers, tome: lireTome('Intégrale'), titre: null }),
        ...possede(81, { ...passagers, tome: lireTome('10'), titre: null }),
        ...possede(82, { ...passagers, tome: lireTome('6'), titre: 'Le Bois d’ébène' }),
        ...possede(83, { ...passagers, tome: lireTome('6'), titre: 'La Petite Fille' }),
        ...possede(84, { ...passagers, tome: null, titre: 'Carnets' }),
        ...possede(85, { ...passagers, tome: lireTome('2'), titre: null }),
      });

      const cases = (await serieLue(SERIE))?.cases ?? [];

      expect(
        cases.map((c) => c.type === 'album' && [c.album.tome?.libelle, c.album.titre]),
      ).toEqual([
        ['2', null],
        ['6', 'La Petite Fille'],
        ['6', 'Le Bois d’ébène'],
        ['10', null],
        [undefined, 'Carnets'],
        ['Intégrale', null],
      ]);
    });

    it('range séries, albums hors série et emplacements par nom', async () => {
      await collection.semer({
        ...serieNommee(uuid(73), 'Zaï'),
        ...serieNommee(uuid(74), 'Élan'),
        ...possede(80, { serieId: uuid(73) }),
        ...possede(81, { serieId: uuid(74) }),
        ...possede(82, { serieId: null, titre: 'Tome 10' }),
        ...possede(83, { serieId: null, titre: 'été' }),
        ...possede(84, { serieId: null, titre: 'Tome 9' }),
      });
      await collection.envoyer({ type: 'AjouterEmplacement', nom: 'étagère' });

      const { series, horsSerie, emplacements } = await lire();

      expect(series.map(({ nom }) => nom)).toEqual(['Élan', 'Okko', 'Zaï']);
      expect(horsSerie.map(({ titre }) => titre)).toEqual(['été', 'Tome 9', 'Tome 10']);
      expect(emplacements.map(({ nom }) => nom)).toEqual(['étagère', 'Grenier', 'Salon']);
    });

    it('rend chaque champ modifié d’un exemplaire', async () => {
      const dedicace = { auteur: 'Hub', date: '2024-05', lieu: null };
      const modification = { proprietaires: [BRUNO, ALICE], emplacementId: null, dedicace };
      const modifier = (version: number, modification: object) =>
        collection.envoyer({
          type: 'ModifierExemplaires',
          changements: [{ cible: { id: EXEMPLAIRE, version }, modification }],
        });
      const exemplaireLu = async () => {
        const [premiere] = (await serieLue(OKKO))?.cases ?? [];
        return premiere?.type === 'album' ? premiere.album.exemplaires : [];
      };

      await modifier(1, { ...modification, remarque: 'Coin plié' });
      expect(await exemplaireLu()).toEqual([
        { id: EXEMPLAIRE, version: 5, ...modification, remarque: 'Coin plié' },
      ]);

      await modifier(5, { dedicace: null, remarque: null });
      expect(await exemplaireLu()).toEqual([
        { id: EXEMPLAIRE, version: 7, ...modification, dedicace: null, remarque: null },
      ]);
    });

    it('suit une fiche corrigée et une série renommée', async () => {
      await collection.envoyer({
        type: 'RenommerSerie',
        cible: { id: OKKO, version: 5 },
        nom: 'Okko le rônin',
      });
      await collection.envoyer({
        type: 'CorrigerAlbum',
        cible: { id: OKKO_1, version: 1 },
        fiche: {
          serie: null,
          tome: null,
          titre: FICHE_OKKO_1.titre,
          auteurs: ['Hub', 'Pelayo'],
          editeur: FICHE_OKKO_1.editeur,
          isbn: null,
        },
      });
      await collection.semer({
        [`album-${OKKO_1}`]: [{ type: 'IsbnAssocie', donnees: { isbn: '9782344000000' } }],
      });

      const { series, horsSerie } = await lire();

      expect(series).toMatchObject([{ nom: 'Okko le rônin', version: 6 }]);
      expect(horsSerie).toEqual([
        {
          ...okko1,
          version: 3,
          serieId: null,
          tome: null,
          auteurs: ['Hub', 'Pelayo'],
          isbn: '9782344000000',
        },
      ]);
    });

    it('nomme les anciens membres, sauf si leur compte est supprimé', async () => {
      await collection.semer({
        [`bibliotheque-${BIBLIOTHEQUE}`]: [
          { type: 'MembreArrive', donnees: { compteId: EVE, role: 'membre', invitationId: null } },
          { type: 'MembreParti', donnees: { compteId: EVE } },
        ],
      });
      await collection.envoyer({ type: 'RetirerMembre', version: 9, compteId: BRUNO });

      expect((await lire()).personnes).toEqual([
        { id: ALICE, nom: 'Alice', role: 'membre' },
        { id: BRUNO, nom: 'Bruno', role: 'ancien' },
        { id: CAMILLE_INVITEE, nom: 'Camille', role: 'invite' },
        { id: EVE, nom: null, role: 'ancien' },
      ]);
    });

    it('n’affiche plus un emplacement retiré', async () => {
      await collection.envoyer({
        type: 'RenommerEmplacement',
        version: 7,
        emplacementId: SALON,
        nom: 'Séjour',
      });
      await collection.envoyer({ type: 'RetirerEmplacement', version: 8, emplacementId: GRENIER });

      expect(await lire()).toMatchObject({
        version: 9,
        emplacements: [{ id: SALON, nom: 'Séjour' }],
      });
    });
  });

  describe('manquants liés à un souhait', () => {
    const DETAILS = { proprietaires: [], emplacementId: null, dedicace: null, remarque: null };
    let souhaitId: Id;
    let albumId: Id;
    beforeEach(async () => {
      const { ids } = await collection.envoyer({
        type: 'AjouterSouhait',
        serieId: OKKO,
        manquantId: TOME_5_MANQUANT,
        statut: 'a_acheter',
      });
      souhaitId = ids['souhaitId']!;
      albumId = ids['albumId']!;
    });

    const corriger = (serie: string | null) =>
      collection.envoyer({
        type: 'CorrigerAlbum',
        cible: { id: albumId, version: 1 },
        fiche: {
          serie,
          tome: lireTome('5'),
          titre: 'Un autre titre',
          auteurs: [],
          editeur: null,
          isbn: null,
        },
      });
    const recevoir = () =>
      collection.envoyer({
        type: 'RecevoirSouhait',
        cible: { id: souhaitId, version: 1 },
        ...DETAILS,
      });

    it('portent son statut, et redeviennent manquants s’il est abandonné', async () => {
      const cinq = async () => (await casesOkko())[1];
      expect(await cinq()).toBe('souhaite 5');

      const cible = { id: souhaitId, version: 1 };
      await collection.envoyer({ type: 'CommanderSouhait', cible });
      expect(await cinq()).toBe('commande 5');

      await collection.envoyer({ type: 'AbandonnerSouhait', cible: { ...cible, version: 2 } });
      expect(await cinq()).toBe('manquant 5');
    });

    it('disparaissent à la réception, même si l’album a un autre titre', async () => {
      await corriger('Okko');
      expect(await casesOkko()).toContain('souhaite 5');

      const { ids } = await recevoir();
      expect(await casesOkko()).toEqual([
        'album 1',
        // 2, 3 et 4 sont maintenant entre deux tomes possédés
        'manquant 2',
        'manquant 3',
        'manquant 4',
        'album 5',
        'manquant 2 et +',
      ]);

      await collection.envoyer({
        type: 'RetirerExemplaire',
        cible: { id: ids['exemplaireId']!, version: 1 },
      });
      expect(await casesOkko()).toEqual(['album 1', 'manquant 5', 'manquant 2 et +']);
    });

    it('disparaissent même si l’album reçu est rangé hors de la série', async () => {
      await corriger(null);
      await recevoir();

      expect(await casesOkko()).toEqual(['album 1', 'manquant 2 et +']);
    });
  });

  describe('souhaits', () => {
    const souhaits = () => lireSouhaits(collection.deps, ctx());

    it('rend les souhaits ouverts, avec leur album et sa série', async () => {
      const ouvert = {
        id: SOUHAIT,
        version: 1,
        album: okko2,
        serie: 'Okko',
        statut: 'a_acheter',
        manquantId: null,
      };
      expect(await souhaits()).toEqual([ouvert]);

      await collection.envoyer({ type: 'CommanderSouhait', cible: { id: SOUHAIT, version: 1 } });
      expect(await souhaits()).toEqual([{ ...ouvert, version: 2, statut: 'commande' }]);
    });

    it('un souhait lié garde son manquant, et montre les exemplaires de l’album', async () => {
      await collection.envoyer({ type: 'AbandonnerSouhait', cible: { id: SOUHAIT, version: 1 } });
      expect(await souhaits()).toEqual([]);

      await collection.semer({
        [`souhait-${uuid(62)}`]: [
          { type: 'SouhaitAjoute', donnees: { albumId: OKKO_1, manquantId: TOME_5_MANQUANT } },
        ],
      });
      expect(await souhaits()).toMatchObject([{ album: okko1, manquantId: TOME_5_MANQUANT }]);
    });

    it('un souhait reçu n’y est plus', async () => {
      await collection.envoyer({
        type: 'RecevoirSouhait',
        cible: { id: SOUHAIT, version: 1 },
        proprietaires: [],
        emplacementId: null,
        dedicace: null,
        remarque: null,
      });

      expect(await souhaits()).toEqual([]);
    });
  });

  describe('membres', () => {
    const membres = () => lireMembres(collection.deps, ctx());

    it('rend les membres actuels et les invitations en attente', async () => {
      const expireLe = '2027-01-01T00:00:00.000Z';
      expect(await membres()).toEqual({
        version: 7,
        membres: [
          { compteId: ALICE, nom: 'Alice', role: 'membre' },
          { compteId: BRUNO, nom: 'Bruno', role: 'membre' },
          { compteId: CAMILLE_INVITEE, nom: 'Camille', role: 'invite' },
        ],
        invitations: [{ invitationId: INVITATION, role: 'invite', expireLe }],
      });

      await collection.envoyer({
        type: 'ChangerRole',
        version: 7,
        compteId: CAMILLE_INVITEE,
        role: 'membre',
      });
      await collection.envoyer({ type: 'RetirerMembre', version: 8, compteId: BRUNO });
      expect((await membres()).membres).toEqual([
        { compteId: ALICE, nom: 'Alice', role: 'membre' },
        { compteId: CAMILLE_INVITEE, nom: 'Camille', role: 'membre' },
      ]);
    });

    it('oublie une invitation révoquée, acceptée ou expirée', async () => {
      const [acceptee, expiree] = [uuid(13), uuid(14)];
      const invitation = (invitationId: Id, expireLe: string): EvenementMetier => ({
        type: 'MembreInvite',
        donnees: { invitationId, role: 'membre', expireLe },
      });
      await collection.semer({
        [`bibliotheque-${BIBLIOTHEQUE}`]: [
          invitation(acceptee, '2027-01-01T00:00:00.000Z'),
          invitation(expiree, '2026-12-26T09:59:59.999Z'),
          // encore valable à l'instant même de son échéance
          invitation(uuid(15), MAINTENANT),
          {
            type: 'MembreArrive',
            donnees: { compteId: EVE, role: 'membre', invitationId: acceptee },
          },
        ],
      });
      await collection.envoyer({ type: 'RevoquerInvitation', invitationId: INVITATION });

      const { invitations } = await membres();
      expect(invitations.map(({ invitationId }) => invitationId)).toEqual([uuid(15)]);
    });
  });

  describe('historique', () => {
    it('rend une opération par ligne, de la plus récente à la plus ancienne', async () => {
      const { ids } = await collection.envoyer({ type: 'AjouterEmplacement', nom: 'Cave' });
      await collection.envoyer(
        { type: 'RetirerEmplacement', version: 8, emplacementId: ids['emplacementId']! },
        { auteurId: BRUNO, operationId: uuid(5000) },
      );

      const { lignes, suite } = await historique();

      expect(suite).toBeNull();
      expect(lignes).toHaveLength(3);
      expect(lignes[0]).toEqual({
        operationId: uuid(5000),
        position: expect.any(Number),
        date: MAINTENANT,
        auteurId: BRUNO,
        type: 'simple',
        // retiré, il est encore nommé
        resume: 'a retiré l’emplacement « Cave »',
        nombre: 1,
        retablissable: null,
        details: [],
      });
      expect(lignes[1]).toMatchObject({
        auteurId: ALICE,
        resume: 'a ajouté l’emplacement « Cave »',
      });
      expect(lignes[0]!.position).toBeGreaterThan(lignes[1]!.position);
    });

    it('un import de 236 exemplaires est une seule ligne', async () => {
      const flux: Record<string, EvenementMetier[]> = {};
      for (let n = 0; n < 236; n++) {
        Object.assign(
          flux,
          possede(10_000 + n, { serieId: null, tome: null, titre: `BD ${n + 1}` }),
        );
      }
      await collection.semer(flux, BIBLIOTHEQUE, 'import');

      const { lignes } = await historique();

      expect(lignes).toHaveLength(2);
      expect(lignes[0]).toMatchObject({ type: 'import', nombre: 236, resume: 'a importé 236 BD' });
      expect(lignes[0]!.details).toHaveLength(236);
      expect(lignes[0]!.details[0]).toBe('a ajouté « BD 1 »');
    });

    it('reprend le résumé donné par l’opération', async () => {
      const operation = {
        auteurId: ALICE,
        bibliothequeId: BIBLIOTHEQUE,
        operationId: uuid(5000),
        typeOperation: 'import' as const,
      };
      await collection.uow.executer(operation, async ({ evenements, definirResume }) => {
        await evenements.ajouter(`serie-${SERIE}`, 0, [
          { type: 'SerieAjoutee', donnees: { nom: 'Aâma' } },
        ]);
        definirResume({ texte: 'a importé un inventaire', empreinte: 'abc' });
      });

      expect(await derniere()).toMatchObject({ resume: 'a importé un inventaire', nombre: 1 });
    });

    it('une page ne coupe jamais une opération, et les pages se suivent sans trou', async () => {
      // 52 opérations de deux événements, après celle qui a créé la collection
      for (let n = 1; n <= 52; n++) {
        await collection.semer({
          [`serie-${uuid(5000 + n)}`]: [
            { type: 'SerieAjoutee', donnees: { nom: `Série ${n}` } },
            { type: 'SuiviActive', donnees: {} },
          ],
        });
      }

      const premiere = await historique();
      const seconde = await historique({ avantPosition: premiere.suite });

      expect(premiere.lignes).toHaveLength(50);
      expect(seconde.lignes).toHaveLength(3);
      expect(seconde.suite).toBeNull();
      const lignes = [...premiere.lignes, ...seconde.lignes];
      expect(new Set(lignes.map(({ operationId }) => operationId)).size).toBe(53);
      for (const [rang, { details }] of lignes.slice(0, 52).entries()) {
        expect(details).toEqual([
          `a ajouté la série « Série ${52 - rang} »`,
          `a activé les tomes manquants de « Série ${52 - rang} »`,
        ]);
      }
    });

    it('une dernière page pleine n’annonce pas de suite', async () => {
      for (let n = 1; n <= 49; n++) {
        await collection.semer(serieNommee(uuid(5000 + n), `Série ${n}`));
      }

      const { lignes, suite } = await historique();

      expect(lignes).toHaveLength(50);
      expect(suite).toBeNull();
    });

    it('un exemplaire se rétablit depuis son dernier retrait seulement', async () => {
      const retablissables = async () =>
        // sans la création de la collection de test, tout en bas
        (await historique()).lignes.slice(0, -1).map(({ retablissable }) => retablissable);
      const cible = { id: EXEMPLAIRE, version: 1 };

      await collection.envoyer({ type: 'RetirerExemplaire', cible });
      expect(await retablissables()).toEqual([{ id: EXEMPLAIRE, version: 2 }]);

      await collection.envoyer({ type: 'RetablirExemplaire', cible: { ...cible, version: 2 } });
      expect(await retablissables()).toEqual([null, null]);

      await collection.envoyer({ type: 'RetirerExemplaire', cible: { ...cible, version: 3 } });
      expect(await retablissables()).toEqual([{ id: EXEMPLAIRE, version: 4 }, null, null]);
    });

    it('un lot compte ses exemplaires et détaille chaque changement', async () => {
      await collection.semer(possede(80, { serieId: null, tome: null, titre: 'Seul' }));
      await collection.envoyer({
        type: 'ModifierExemplaires',
        changements: [
          {
            cible: { id: EXEMPLAIRE, version: 1 },
            modification: { proprietaires: [ALICE, BRUNO], emplacementId: null },
          },
          { cible: { id: uuid(1080), version: 1 }, modification: { emplacementId: SALON } },
        ],
      });

      expect(await derniere()).toMatchObject({
        type: 'lot',
        nombre: 2,
        resume: 'a modifié 2 BD',
        details: [
          "a attribué « Okko 1, Le Cycle de l'eau » à Alice et Bruno",
          "a mis « Okko 1, Le Cycle de l'eau » à ranger",
          'a rangé « Seul » dans « Salon »',
        ],
      });
    });

    it('résume un geste de plusieurs événements par ce qu’il a accompli', async () => {
      const cible = { id: SOUHAIT, version: 1 };
      const details = { emplacementId: null, dedicace: null, remarque: null };
      await collection.envoyer({
        type: 'RecevoirSouhait',
        cible,
        proprietaires: [],
        ...details,
      });
      expect(await derniere()).toMatchObject({
        resume: "a reçu « Okko 2, Le Cycle de l'eau II »",
        nombre: 1,
        details: [
          "a ajouté « Okko 2, Le Cycle de l'eau II »",
          "a reçu « Okko 2, Le Cycle de l'eau II »",
        ],
      });

      await collection.envoyer({
        type: 'ModifierExemplaires',
        changements: [
          {
            cible: { id: EXEMPLAIRE, version: 1 },
            modification: { proprietaires: [], remarque: 'Coin plié' },
          },
        ],
      });
      expect(await derniere()).toMatchObject({
        resume: "a modifié « Okko 1, Le Cycle de l'eau »",
        details: [
          "a retiré le propriétaire de « Okko 1, Le Cycle de l'eau »",
          "a modifié la remarque de « Okko 1, Le Cycle de l'eau »",
        ],
      });

      expect((await historique()).lignes.at(-1)).toMatchObject({
        resume: 'a créé la bibliothèque « Chez nous »',
      });
    });

    it('nomme les personnes d’après leur compte, au moment de la lecture', async () => {
      await collection.envoyer({
        type: 'ChangerRole',
        version: 7,
        compteId: CAMILLE_INVITEE,
        role: 'membre',
      });
      expect((await derniere()).resume).toBe('a donné à Camille le rôle « Membre »');

      const evenements = (donnees: EvenementMetier[]) =>
        collection.semer({ [`bibliotheque-${BIBLIOTHEQUE}`]: donnees });
      await evenements([
        { type: 'MembreArrive', donnees: { compteId: EVE, role: 'membre', invitationId: null } },
      ]);
      expect((await derniere()).resume).toBe('a ajouté un ancien membre à la bibliothèque');

      await collection.envoyer({ type: 'RetirerMembre', version: 9, compteId: BRUNO });
      expect((await derniere()).resume).toBe('a retiré Bruno de la bibliothèque');

      await evenements([{ type: 'MembreParti', donnees: { compteId: ALICE } }]);
      const { lignes } = await lireHistorique(collection.deps, ctx(CAMILLE_INVITEE));
      expect(lignes[0]!.resume).toBe('a quitté la bibliothèque');
    });
  });

  describe('droits', () => {
    const lectures = {
      lireCollection,
      lireSouhaits,
      lireMembres,
      lireHistorique: (...[deps, c]: Parameters<typeof lireSouhaits>) => lireHistorique(deps, c),
    };
    const INTERDIT = { name: 'ErreurMetier', code: 'INTERDIT' };

    it.each(Object.entries(lectures))('%s refuse un compte sans rôle', async (_nom, lecture) => {
      await collection.envoyer({ type: 'RetirerMembre', version: 7, compteId: BRUNO });

      for (const compte of [DORA_ETRANGERE, EVE, BRUNO]) {
        await expect(lecture(collection.deps, ctx(compte))).rejects.toMatchObject(INTERDIT);
      }
      const inconnue = { auteurId: ALICE, bibliothequeId: uuid(99) };
      await expect(lecture(collection.deps, inconnue)).rejects.toMatchObject(INTERDIT);
    });

    it.each([
      ['lireSouhaits', lectures.lireSouhaits],
      ['lireMembres', lectures.lireMembres],
      ['lireHistorique', lectures.lireHistorique],
    ])('%s refuse un invité', async (_nom, lecture) => {
      const invitee = lecture(collection.deps, ctx(CAMILLE_INVITEE));

      await expect(invitee).rejects.toMatchObject(INTERDIT);
    });

    it('ne rend rien d’une autre bibliothèque', async () => {
      const ailleurs = { auteurId: DORA_ETRANGERE, bibliothequeId: AUTRE_BIBLIOTHEQUE };

      const lu = JSON.stringify([
        await lireCollection(collection.deps, ailleurs),
        await lireSouhaits(collection.deps, ailleurs),
        await lireMembres(collection.deps, ailleurs),
        await lireHistorique(collection.deps, ailleurs),
      ]);

      expect(lu).toContain('Ailleurs');
      for (const ici of [OKKO, OKKO_1, EXEMPLAIRE_RETIRE, SALON, 'Okko', 'Chez nous']) {
        expect(lu).not.toContain(ici);
      }
    });
  });
}
