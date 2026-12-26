import type { Commande, ResultatCommande } from '@bedenator/contracts';
import {
  album,
  bibliotheque,
  exemplaire,
  serie,
  souhait,
  type Decideur,
  type EvenementExemplaire,
  type EvenementMetier,
  type FicheAlbum,
  type Id,
} from '@bedenator/domain';
import { executerCommande } from '../commandes/executer.ts';
import { creerUniteDeTravailMemoire } from '../memoire/unite-de-travail.ts';
import type {
  EvenementEnregistre,
  GenerateurIdentifiants,
  Horloge,
  TypeOperation,
  UniteDeTravail,
} from '../ports.ts';
import { horlogeFixe, identifiantsEnSerie, uuid } from './aides.ts';

export const ALICE = uuid(1);
export const BRUNO = uuid(2);
export const CAMILLE_INVITEE = uuid(3);
export const DORA_ETRANGERE = uuid(4);

/** Un autre identifiant est celui d'un compte supprimé. */
export const COMPTES: ReadonlyMap<Id, string> = new Map([
  [ALICE, 'Alice'],
  [BRUNO, 'Bruno'],
  [CAMILLE_INVITEE, 'Camille'],
]);

export const BIBLIOTHEQUE = uuid(10);
export const AUTRE_BIBLIOTHEQUE = uuid(11);
export const INVITATION = uuid(12);

export const SALON = uuid(20);
/** Aucun exemplaire n'y est rangé. */
export const GRENIER = uuid(21);
export const AILLEURS = uuid(22);

export const OKKO = uuid(30);
export const TOME_5_MANQUANT = uuid(31);
export const SUITE_MANQUANTE = uuid(32);
export const SERIE_AILLEURS = uuid(33);

export const OKKO_1 = uuid(40);
export const OKKO_2_SOUHAITE = uuid(41);
export const ALBUM_AILLEURS = uuid(42);

/** Okko 1, au salon, à Alice. */
export const EXEMPLAIRE = uuid(50);
export const EXEMPLAIRE_RETIRE = uuid(51);
export const SOUHAIT = uuid(60);
export const SOUHAIT_AILLEURS = uuid(61);

export const FICHE_OKKO_1: FicheAlbum = {
  serieId: OKKO,
  tome: { libelle: '1', numero: 1 },
  titre: "Le Cycle de l'eau",
  auteurs: ['Hub'],
  editeur: 'Delcourt',
  isbn: null,
};
export const FICHE_OKKO_2: FicheAlbum = {
  ...FICHE_OKKO_1,
  tome: { libelle: '2', numero: 2 },
  titre: "Le Cycle de l'eau II",
};

const COLLECTION: Record<string, EvenementMetier[]> = {
  [`bibliotheque-${BIBLIOTHEQUE}`]: [
    { type: 'BibliothequeCreee', donnees: { nom: 'Chez nous' } },
    { type: 'MembreArrive', donnees: { compteId: ALICE, role: 'membre', invitationId: null } },
    { type: 'MembreArrive', donnees: { compteId: BRUNO, role: 'membre', invitationId: null } },
    {
      type: 'MembreArrive',
      donnees: { compteId: CAMILLE_INVITEE, role: 'invite', invitationId: null },
    },
    {
      type: 'MembreInvite',
      donnees: { invitationId: INVITATION, role: 'invite', expireLe: '2027-01-01T00:00:00.000Z' },
    },
    { type: 'EmplacementAjoute', donnees: { emplacementId: SALON, nom: 'Salon' } },
    { type: 'EmplacementAjoute', donnees: { emplacementId: GRENIER, nom: 'Grenier' } },
  ],
  [`serie-${OKKO}`]: [
    { type: 'SerieAjoutee', donnees: { nom: 'Okko' } },
    { type: 'SuiviActive', donnees: {} },
    {
      type: 'ManquantNote',
      donnees: {
        manquantId: TOME_5_MANQUANT,
        tome: { libelle: '5', numero: 5 },
        titre: "Le Cycle de l'air",
        fiabilite: 'sur',
        verifie: true,
        remarque: null,
      },
    },
    {
      type: 'ManquantNote',
      donnees: {
        manquantId: SUITE_MANQUANTE,
        tome: { libelle: '2 et +', numero: null },
        titre: null,
        fiabilite: 'a_verifier',
        verifie: false,
        remarque: null,
      },
    },
    { type: 'TrouIgnore', donnees: { numero: 9 } },
  ],
  [`album-${OKKO_1}`]: [{ type: 'AlbumAjoute', donnees: FICHE_OKKO_1 }],
  [`album-${OKKO_2_SOUHAITE}`]: [{ type: 'AlbumAjoute', donnees: FICHE_OKKO_2 }],
  [`exemplaire-${EXEMPLAIRE}`]: [exemplaireAjoute(OKKO_1, [ALICE], SALON)],
  [`exemplaire-${EXEMPLAIRE_RETIRE}`]: [
    exemplaireAjoute(OKKO_1, [], SALON),
    { type: 'ExemplaireRetire', donnees: {} },
  ],
  [`souhait-${SOUHAIT}`]: [
    { type: 'SouhaitAjoute', donnees: { albumId: OKKO_2_SOUHAITE, manquantId: null } },
  ],
};

const COLLECTION_AILLEURS: Record<string, EvenementMetier[]> = {
  [`bibliotheque-${AUTRE_BIBLIOTHEQUE}`]: [
    { type: 'BibliothequeCreee', donnees: { nom: 'Ailleurs' } },
    {
      type: 'MembreArrive',
      donnees: { compteId: DORA_ETRANGERE, role: 'membre', invitationId: null },
    },
    { type: 'EmplacementAjoute', donnees: { emplacementId: AILLEURS, nom: 'Ailleurs' } },
  ],
  [`serie-${SERIE_AILLEURS}`]: [{ type: 'SerieAjoutee', donnees: { nom: 'Aâma' } }],
  [`album-${ALBUM_AILLEURS}`]: [
    { type: 'AlbumAjoute', donnees: { ...FICHE_OKKO_1, serieId: SERIE_AILLEURS } },
  ],
  [`souhait-${SOUHAIT_AILLEURS}`]: [
    { type: 'SouhaitAjoute', donnees: { albumId: ALBUM_AILLEURS, manquantId: null } },
  ],
};

export function exemplaireAjoute(
  albumId: Id,
  proprietaires: Id[],
  emplacementId: Id | null,
): EvenementExemplaire {
  return {
    type: 'ExemplaireAjoute',
    donnees: { albumId, proprietaires, emplacementId, dedicace: null, remarque: null },
  };
}

type SansOperationId<C> = C extends unknown ? Omit<C, 'operationId'> : never;
/** Une commande telle qu'un test l'écrit : `envoyer` lui donne son `operationId`. */
export type CommandeSaisie = SansOperationId<Commande>;

/** Rend un stockage vide, où `comptes` sont les seuls comptes connus. */
export type CreerUniteDeTravail = (deps: {
  horloge: Horloge;
  ids: GenerateurIdentifiants;
  comptes: ReadonlyMap<Id, string>;
}) => UniteDeTravail | Promise<UniteDeTravail>;

/** Une petite collection, à côté d'une autre bibliothèque, et de quoi la commander. */
export async function creerCollection(creer: CreerUniteDeTravail = creerUniteDeTravailMemoire) {
  const deps = { horloge: horlogeFixe, ids: identifiantsEnSerie() };
  const uow = await creer({ ...deps, comptes: COMPTES });
  let operations = 0;

  /** Ajoute des événements à la suite de chaque flux, en une seule opération. */
  async function semer(
    flux: Record<string, EvenementMetier[]>,
    bibliothequeId = BIBLIOTHEQUE,
    typeOperation: TypeOperation = 'simple',
  ): Promise<void> {
    const ctx = {
      auteurId: ALICE,
      bibliothequeId,
      operationId: uuid(1000 + ++operations),
      typeOperation,
    };
    await uow.executer(ctx, async ({ evenements }) => {
      for (const [nom, ajouts] of Object.entries(flux)) {
        const { length } = await evenements.charger(nom);
        await evenements.ajouter(nom, length, ajouts);
      }
    });
  }
  await semer(COLLECTION);
  await semer(COLLECTION_AILLEURS, AUTRE_BIBLIOTHEQUE);

  const journal = async (): Promise<EvenementEnregistre[]> => {
    const recents = await uow.lire((t) =>
      t.evenements.lire({ bibliothequeId: BIBLIOTHEQUE, limite: 10_000 }),
    );
    return recents.reverse();
  };
  const { length: dejaLa } = await journal();

  const etatDe =
    <Etat, Evenement>(nom: string, decideur: Decideur<Etat, never, Evenement>) =>
    async (id: Id): Promise<Etat> => {
      const evenements = await uow.lire((t) => t.evenements.charger(`${nom}-${id}`));
      return evenements.reduce(
        (etat, evt) => decideur.evoluer(etat, evt as unknown as Evenement),
        decideur.initial,
      );
    };

  return {
    deps: { uow, ...deps },
    uow,
    semer,
    envoyer: (
      cmd: CommandeSaisie,
      { auteurId = ALICE, operationId = uuid(1000 + ++operations) } = {},
    ): Promise<ResultatCommande> =>
      executerCommande({ uow, ...deps }, { auteurId, bibliothequeId: BIBLIOTHEQUE }, {
        ...cmd,
        operationId,
      } as Commande),
    /** Les événements ajoutés depuis la création de la collection, du plus ancien au plus récent. */
    nouveaux: async () => (await journal()).slice(dejaLa),
    etat: {
      album: etatDe('album', album),
      bibliotheque: etatDe('bibliotheque', bibliotheque),
      exemplaire: etatDe('exemplaire', exemplaire),
      serie: etatDe('serie', serie),
      souhait: etatDe('souhait', souhait),
    },
  };
}

export type Collection = Awaited<ReturnType<typeof creerCollection>>;
