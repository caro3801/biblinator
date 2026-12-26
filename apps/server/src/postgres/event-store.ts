import type {
  EvenementEnregistre,
  EventStore,
  GenerateurIdentifiants,
} from '@bedenator/application';
import { ErreurMetier, type Id } from '@bedenator/domain';
import { DatabaseError, type ClientBase } from 'pg';
import { projeter } from './projeter.ts';

export interface LigneEvenement {
  id: Id;
  /** `bigint`, que `pg` rend en texte. */
  position: string;
  flux: string;
  version: number;
  bibliotheque_id: Id;
  type: string;
  version_schema: number;
  date: Date;
  auteur_id: Id;
  operation_id: Id;
  donnees: unknown;
}

export const enEvenement = (ligne: LigneEvenement): EvenementEnregistre => ({
  id: ligne.id,
  position: Number(ligne.position),
  flux: ligne.flux,
  version: ligne.version,
  bibliothequeId: ligne.bibliotheque_id,
  type: ligne.type,
  versionSchema: ligne.version_schema,
  date: ligne.date.toISOString(),
  auteurId: ligne.auteur_id,
  operationId: ligne.operation_id,
  donnees: ligne.donnees,
});

export function journalLu(client: ClientBase): EventStore {
  return {
    async charger(flux) {
      const { rows } = await client.query<LigneEvenement>(
        'select * from evenements where flux = $1 order by version',
        [flux],
      );
      return rows.map(enEvenement);
    },
    async ajouter() {
      throw new Error('transaction en lecture seule');
    },
    async lire({ bibliothequeId, avantPosition = null, limite }) {
      const { rows } = await client.query<LigneEvenement>(
        `select * from evenements
         where bibliotheque_id = $1 and ($2::bigint is null or position < $2)
         order by position desc limit $3`,
        [bibliothequeId, avantPosition, limite],
      );
      return rows.map(enEvenement);
    },
  };
}

/** L'opération à laquelle rattacher les événements ajoutés. */
export interface OperationOuverte {
  id: Id;
  auteurId: Id;
  date: Date;
}

/**
 * Journal d'une bibliothèque dont la transaction tient le verrou : la version contrôlée ne peut
 * plus changer avant l'ajout. `ouvrirOperation` est appelé avant chaque ajout. Les vues suivent
 * chaque événement, dans la même transaction.
 */
export function journalEcrit(
  client: ClientBase,
  bibliothequeId: Id,
  ids: GenerateurIdentifiants,
  ouvrirOperation: () => Promise<OperationOuverte>,
): EventStore {
  const lu = journalLu(client);
  return {
    ...lu,
    async charger(flux) {
      const evenements = await lu.charger(flux);
      return evenements.filter((evt) => evt.bibliothequeId === bibliothequeId);
    },
    async ajouter(flux, versionAttendue, evenements) {
      const { rows } = await client.query<Pick<LigneEvenement, 'version' | 'bibliotheque_id'>>(
        `select version, bibliotheque_id from evenements
         where flux = $1 order by version desc limit 1`,
        [flux],
      );
      const dernier = rows[0];
      const version = dernier?.version ?? 0;
      const ailleurs = dernier !== undefined && dernier.bibliotheque_id !== bibliothequeId;
      if (ailleurs || version !== versionAttendue) throw new ErreurMetier('CONFLIT_VERSION');
      if (evenements.length === 0) return;

      const { id: operationId, auteurId, date } = await ouvrirOperation();
      for (const [rang, { type, donnees }] of evenements.entries()) {
        const suivante = version + rang + 1;
        await client
          .query(
            `insert into evenements (id, flux, version, bibliotheque_id, type, version_schema,
               date, auteur_id, operation_id, donnees)
             values ($1, $2, $3, $4, $5, 1, $6, $7, $8, $9)`,
            [
              ids.nouveau(),
              flux,
              suivante,
              bibliothequeId,
              type,
              date,
              auteurId,
              operationId,
              JSON.stringify(donnees),
            ],
          )
          .catch(refuserVersionPrise);
        await projeter(client, { flux, version: suivante, bibliothequeId, type, donnees });
      }
    },
  };
}

/** Une autre bibliothèque, dont le verrou est distinct, vient d'écrire dans ce flux. */
function refuserVersionPrise(erreur: unknown): never {
  if (erreur instanceof DatabaseError && erreur.constraint === 'evenements_flux_version_key') {
    throw new ErreurMetier('CONFLIT_VERSION');
  }
  throw erreur;
}
