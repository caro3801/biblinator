import { Commande } from '@bedenator/contracts';
import type { EvenementMetier } from '@bedenator/domain';
import { beforeEach, describe, expect, it } from 'vitest';
import { uuid } from '../test/aides.ts';
import {
  ALICE,
  BIBLIOTHEQUE,
  BRUNO,
  CAMILLE_INVITEE,
  creerCollection,
  DORA_ETRANGERE,
  EXEMPLAIRE,
  EXEMPLAIRE_RETIRE,
  GRENIER,
  INVITATION,
  OKKO,
  OKKO_1,
  SOUHAIT,
  TOME_5_MANQUANT,
  type Collection,
  type CommandeSaisie,
} from '../test/collection.ts';

const details = { proprietaires: [], emplacementId: null, dedicace: null, remarque: null };
const fiche = {
  serie: 'Aâma',
  tome: { libelle: '1', numero: 1 },
  titre: null,
  auteurs: [],
  editeur: null,
  isbn: null,
};
const bibliotheque = { version: 7 };
const serie = { id: OKKO, version: 5 };

/** Au moins un exemple accepté par commande, sur la collection de `creerCollection`. */
const EXEMPLES: CommandeSaisie[] = [
  { type: 'AjouterExemplaire', album: { albumId: OKKO_1 }, ...details },
  {
    type: 'ModifierExemplaires',
    changements: [{ cible: { id: EXEMPLAIRE, version: 1 }, modification: { remarque: 'Usé' } }],
  },
  { type: 'RetirerExemplaire', cible: { id: EXEMPLAIRE, version: 1 } },
  { type: 'RetablirExemplaire', cible: { id: EXEMPLAIRE_RETIRE, version: 2 } },
  { type: 'CorrigerAlbum', cible: { id: OKKO_1, version: 1 }, fiche },
  { type: 'AjouterSouhait', album: { fiche }, statut: 'a_acheter' },
  { type: 'AjouterSouhait', serieId: OKKO, manquantId: TOME_5_MANQUANT, statut: 'commande' },
  { type: 'CommanderSouhait', cible: { id: SOUHAIT, version: 1 } },
  { type: 'AbandonnerSouhait', cible: { id: SOUHAIT, version: 1 } },
  { type: 'RecevoirSouhait', cible: { id: SOUHAIT, version: 1 }, ...details },
  { type: 'SuivreSerie', cible: serie, suivie: false },
  { type: 'RenommerSerie', cible: serie, nom: 'Okko (Hub)' },
  {
    type: 'NoterManquant',
    serieId: OKKO,
    tome: { libelle: '7', numero: 7 },
    titre: null,
    fiabilite: 'sur',
    verifie: false,
    remarque: null,
  },
  { type: 'RetirerManquant', serieId: OKKO, version: 5, manquantId: TOME_5_MANQUANT },
  { type: 'IgnorerTrou', serieId: OKKO, version: 5, numero: 3 },
  { type: 'RetablirTrou', serieId: OKKO, version: 5, numero: 9 },
  { type: 'InviterMembre', role: 'invite' },
  { type: 'RevoquerInvitation', invitationId: INVITATION },
  { type: 'ChangerRole', ...bibliotheque, compteId: BRUNO, role: 'invite' },
  { type: 'RetirerMembre', ...bibliotheque, compteId: BRUNO },
  { type: 'AjouterEmplacement', nom: 'Bureau' },
  { type: 'RenommerEmplacement', ...bibliotheque, emplacementId: GRENIER, nom: 'Cave' },
  { type: 'RetirerEmplacement', ...bibliotheque, emplacementId: GRENIER },
];

/** Lus dans l'union : une commande ajoutée sans exemple fait échouer les tests. */
const [discriminees, ...autres] = Commande.options;
const TYPES = [
  ...new Set([...discriminees.options, ...autres].map((option) => option.shape.type.value)),
];

const enCas = (exemples: CommandeSaisie[]) => exemples.map((cmd) => [cmd.type, cmd] as const);

describe('executerCommande', () => {
  let collection: Collection;
  beforeEach(async () => {
    collection = await creerCollection();
  });

  it('chaque type de commande a son exemple', () => {
    expect(new Set(EXEMPLES.map(({ type }) => type))).toEqual(new Set(TYPES));
  });

  it.each(enCas(EXEMPLES))('%s : un membre peut', async (_type, cmd) => {
    Commande.parse({ ...cmd, operationId: uuid(1) });

    await collection.envoyer(cmd);

    expect(await collection.nouveaux()).not.toEqual([]);
  });

  describe.each([
    ['un invité', CAMILLE_INVITEE],
    ['un compte étranger à la bibliothèque', DORA_ETRANGERE],
  ])('%s', (_qui, auteurId) => {
    it.each(enCas(EXEMPLES))('ne peut pas %s', async (_type, cmd) => {
      await expect(collection.envoyer(cmd, { auteurId })).rejects.toMatchObject({
        code: 'INTERDIT',
      });

      expect(await collection.nouveaux()).toEqual([]);
    });
  });

  it('un ancien membre ne peut plus rien', async () => {
    await collection.envoyer({ type: 'RetirerMembre', ...bibliotheque, compteId: BRUNO });

    await expect(
      collection.envoyer({ type: 'AjouterEmplacement', nom: 'Bureau' }, { auteurId: BRUNO }),
    ).rejects.toMatchObject({ code: 'INTERDIT' });
  });

  describe('version affichée', () => {
    const remarque: EvenementMetier = {
      type: 'RemarqueModifiee',
      donnees: { remarque: 'Coin plié' },
    };
    const versionnees = EXEMPLES.filter((cmd) => JSON.stringify(cmd).includes('"version"'));

    it('accompagne toute commande sur ce qui existe déjà', () => {
      expect(TYPES.filter((type) => !versionnees.some((cmd) => cmd.type === type))).toEqual([
        'AjouterExemplaire',
        'NoterManquant',
        'InviterMembre',
        'RevoquerInvitation',
        'AjouterEmplacement',
        'AjouterSouhait',
      ]);
    });

    it.each(enCas(versionnees))('%s : dépassée, elle est refusée', async (_type, cmd) => {
      // quelqu'un d'autre a changé chaque agrégat depuis l'affichage
      await collection.semer({
        [`bibliotheque-${BIBLIOTHEQUE}`]: [
          { type: 'EmplacementAjoute', donnees: { emplacementId: uuid(23), nom: 'Entrée' } },
        ],
        [`serie-${OKKO}`]: [{ type: 'TrouIgnore', donnees: { numero: 8 } }],
        [`album-${OKKO_1}`]: [{ type: 'IsbnAssocie', donnees: { isbn: '9782344000000' } }],
        [`exemplaire-${EXEMPLAIRE}`]: [remarque],
        [`exemplaire-${EXEMPLAIRE_RETIRE}`]: [remarque],
        [`souhait-${SOUHAIT}`]: [{ type: 'SouhaitCommande', donnees: {} }],
      });
      const { length } = await collection.nouveaux();

      await expect(collection.envoyer(cmd)).rejects.toMatchObject({ code: 'CONFLIT_VERSION' });

      expect(await collection.nouveaux()).toHaveLength(length);
    });
  });

  it('rejouer la même opération n’ajoute qu’un exemplaire et rend le même résultat', async () => {
    const cmd = EXEMPLES[0]!;
    const operationId = uuid(900);

    const premier = await collection.envoyer(cmd, { operationId });
    const second = await collection.envoyer(cmd, { operationId });

    expect(second).toEqual(premier);
    expect(await collection.nouveaux()).toMatchObject([
      { type: 'ExemplaireAjoute', auteurId: ALICE, operationId },
    ]);
  });
});
