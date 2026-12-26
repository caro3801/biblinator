import { ErreurMetier, type Id } from '@bedenator/domain';
import type {
  DepotComptes,
  EventStore,
  GenerateurIdentifiants,
  Horloge,
  TypeOperation,
  UniteDeTravail,
} from '../ports.ts';
import type { Journal, Operation } from './journal.ts';
import { creerVuesMemoire } from './vues.ts';

interface Dependances {
  horloge: Horloge;
  ids: GenerateurIdentifiants;
  /** Nom de chaque compte. */
  comptes?: ReadonlyMap<Id, string>;
}

/** Pour les tests : respecte le même contrat que PostgreSQL, sans rien garder sur disque. */
export function creerUniteDeTravailMemoire(deps: Dependances): UniteDeTravail {
  const { horloge, ids, comptes: nomsDesComptes = new Map<Id, string>() } = deps;
  // remplacé en bloc à la fin d'une écriture, jamais modifié : une lecture en cours reste stable
  let enregistre: Journal = { evenements: [], operations: new Map() };
  let derniereEcriture: Promise<unknown> = Promise.resolve();

  const comptes: DepotComptes = {
    async noms(demandes) {
      return new Map([...nomsDesComptes].filter(([id]) => demandes.includes(id)));
    },
  };

  /** Une écriture à la fois, sur une copie qui n'est gardée que si `action` réussit. */
  function ecrire<R>(action: (brouillon: Journal) => Promise<R>): Promise<R> {
    const ecriture = derniereEcriture.then(async () => {
      const brouillon: Journal = {
        evenements: [...enregistre.evenements],
        operations: new Map(enregistre.operations),
      };
      const resultat = await action(brouillon);
      enregistre = brouillon;
      return resultat;
    });
    derniereEcriture = ecriture.catch(() => undefined);
    return ecriture;
  }

  function ouvrirOperation(
    { operations }: Journal,
    id: Id,
    bibliothequeId: Id,
    auteurId: Id,
    type: TypeOperation,
  ): Operation {
    const date = horloge.maintenant().toISOString();
    const operation = { id, bibliothequeId, auteurId, type, date, resume: null, resultat: null };
    operations.set(id, operation);
    return operation;
  }

  return {
    executer: (ctx, action) =>
      ecrire(async (brouillon) => {
        const { auteurId, bibliothequeId, operationId, typeOperation } = ctx;
        const faite = brouillon.operations.get(operationId);
        if (faite) {
          if (faite.auteurId !== auteurId || faite.bibliothequeId !== bibliothequeId) {
            throw new ErreurMetier('INTERDIT');
          }
          return copier(faite.resultat) as Awaited<ReturnType<typeof action>>;
        }

        const operation = ouvrirOperation(
          brouillon,
          operationId,
          bibliothequeId,
          auteurId,
          typeOperation,
        );
        const resultat = await action({
          evenements: journalEcrit(brouillon, bibliothequeId, ids, () => operation),
          vues: creerVuesMemoire(brouillon),
          comptes,
          definirResume: (resume) => {
            operation.resume = copier(resume);
          },
        });
        operation.resultat = copier(resultat);
        return resultat;
      }),

    executerCompte: ({ auteurId, bibliothequeIds }, action) =>
      ecrire((brouillon) => {
        const journaux = new Map(
          bibliothequeIds.map((bibliothequeId) => {
            let operation: Operation | undefined;
            const ouvrir = () => {
              if (auteurId === null) throw new Error('événement sans auteur');
              return (operation ??= ouvrirOperation(
                brouillon,
                ids.nouveau(),
                bibliothequeId,
                auteurId,
                'simple',
              ));
            };
            return [bibliothequeId, journalEcrit(brouillon, bibliothequeId, ids, ouvrir)];
          }),
        );
        return action({
          comptes,
          vues: creerVuesMemoire(brouillon),
          evenements(bibliothequeId) {
            const journal = journaux.get(bibliothequeId);
            if (!journal) throw new Error(`bibliothèque non annoncée : ${bibliothequeId}`);
            return journal;
          },
        });
      }),

    async lire(action) {
      const journal = enregistre;
      return action({ evenements: journalLu(journal), vues: creerVuesMemoire(journal), comptes });
    },
  };
}

function journalLu({ evenements }: Journal): EventStore {
  return {
    async charger(flux) {
      return copier(evenements.filter((evt) => evt.flux === flux));
    },
    async ajouter() {
      throw new Error('transaction en lecture seule');
    },
    async lire({ bibliothequeId, avantPosition = Infinity, limite }) {
      const trouves = evenements.filter(
        (evt) => evt.bibliothequeId === bibliothequeId && evt.position < avantPosition,
      );
      return copier(trouves.reverse().slice(0, limite));
    },
  };
}

function journalEcrit(
  brouillon: Journal,
  bibliothequeId: Id,
  ids: GenerateurIdentifiants,
  operationEnCours: () => Operation,
): EventStore {
  const { evenements } = brouillon;
  const lu = journalLu(brouillon);
  return {
    ...lu,
    async charger(flux) {
      const charges = await lu.charger(flux);
      return charges.filter((evt) => evt.bibliothequeId === bibliothequeId);
    },
    async ajouter(flux, versionAttendue, ajouts) {
      const dernier = evenements.findLast((evt) => evt.flux === flux);
      const version = dernier?.version ?? 0;
      const ailleurs = dernier !== undefined && dernier.bibliothequeId !== bibliothequeId;
      if (ailleurs || version !== versionAttendue) throw new ErreurMetier('CONFLIT_VERSION');

      for (const [rang, { type, donnees }] of ajouts.entries()) {
        if (donnees === undefined) throw new Error(`événement sans données : ${type}`);
        const { id: operationId, auteurId, date } = operationEnCours();
        evenements.push({
          id: ids.nouveau(),
          position: evenements.length + 1,
          flux,
          version: version + rang + 1,
          bibliothequeId,
          type,
          versionSchema: 1,
          date,
          auteurId,
          operationId,
          donnees: copier(donnees),
        });
      }
    },
  };
}

/** Passe par JSON, comme PostgreSQL : un test en mémoire voit les mêmes pertes. */
function copier<T>(valeur: T): T {
  return valeur === undefined ? valeur : JSON.parse(JSON.stringify(valeur));
}
