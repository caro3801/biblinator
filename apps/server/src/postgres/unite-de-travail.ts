import type {
  Contexte,
  GenerateurIdentifiants,
  Horloge,
  Transaction,
  UniteDeTravail,
} from '@bedenator/application';
import { ErreurMetier, type Id } from '@bedenator/domain';
import type { ClientBase, Pool } from 'pg';
import { comptesPostgres } from './comptes.ts';
import { journalEcrit, journalLu, type OperationOuverte } from './event-store.ts';
import { enTransaction } from './transaction.ts';
import { vuesPostgres } from './vues.ts';

/**
 * Verrou de tout le journal : partagé par les écritures, exclusif pour une reconstruction.
 * La forme à deux entiers ne peut pas se confondre avec le verrou d'une bibliothèque.
 */
export const VERROU_JOURNAL = [1, 1] as const;

interface Dependances {
  pool: Pool;
  horloge: Horloge;
  ids: GenerateurIdentifiants;
}

export function creerUniteDeTravailPostgres(deps: Dependances): UniteDeTravail {
  const { pool, horloge, ids } = deps;

  return {
    executer: <R>(ctx: Contexte, action: (t: Transaction) => Promise<R>) =>
      enTransaction(pool, 'begin', async (client) => {
        const { auteurId, bibliothequeId, operationId: id } = ctx;
        await verrouiller(client, [bibliothequeId]);
        const operation = { id, auteurId, date: horloge.maintenant() };
        if (!(await inserer(client, operation, bibliothequeId, ctx.typeOperation))) {
          return (await resultatEnregistre(client, ctx)) as R;
        }

        let resume: string | null = null;
        const resultat = await action({
          evenements: journalEcrit(client, bibliothequeId, ids, async () => operation),
          vues: vuesPostgres(client),
          comptes: comptesPostgres(client),
          definirResume: (nouveau) => {
            resume = JSON.stringify(nouveau);
          },
        });
        await client.query('update operations set resume = $2, resultat = $3 where id = $1', [
          id,
          resume,
          // `undefined` reste absent, à la différence du `null` JSON
          JSON.stringify(resultat),
        ]);
        return resultat;
      }),

    executerCompte: ({ auteurId, bibliothequeIds }, action) =>
      enTransaction(pool, 'begin', async (client) => {
        await verrouiller(client, bibliothequeIds);
        const journaux = new Map(
          bibliothequeIds.map((bibliothequeId) => {
            let operation: OperationOuverte | undefined;
            const ouvrir = async () => {
              if (auteurId === null) throw new Error('événement sans auteur');
              if (!operation) {
                operation = { id: ids.nouveau(), auteurId, date: horloge.maintenant() };
                await inserer(client, operation, bibliothequeId, 'simple');
              }
              return operation;
            };
            return [bibliothequeId, journalEcrit(client, bibliothequeId, ids, ouvrir)];
          }),
        );
        return action({
          comptes: comptesPostgres(client),
          vues: vuesPostgres(client),
          evenements(bibliothequeId) {
            const journal = journaux.get(bibliothequeId);
            if (!journal) throw new Error(`bibliothèque non annoncée : ${bibliothequeId}`);
            return journal;
          },
        });
      }),

    // une seule image de la base pour toutes les requêtes d'une lecture
    lire: (action) =>
      enTransaction(pool, 'begin isolation level repeatable read read only', (client) =>
        action({
          evenements: journalLu(client),
          vues: vuesPostgres(client),
          comptes: comptesPostgres(client),
        }),
      ),
  };
}

/** Toujours dans le même ordre : deux écritures ne peuvent pas s'attendre l'une l'autre. */
async function verrouiller(client: ClientBase, bibliothequeIds: Id[]): Promise<void> {
  if (bibliothequeIds.length === 0) return;
  await client.query('select pg_advisory_xact_lock_shared($1, $2)', [...VERROU_JOURNAL]);
  for (const id of bibliothequeIds.map((id) => id.toLowerCase()).toSorted()) {
    await client.query('select pg_advisory_xact_lock(hashtextextended($1::uuid::text, 0))', [
      id,
    ]);
  }
}

/** Faux si l'opération existe déjà. Attend la fin d'une transaction qui insère la même. */
async function inserer(
  client: ClientBase,
  { id, auteurId, date }: OperationOuverte,
  bibliothequeId: Id,
  type: Contexte['typeOperation'],
): Promise<boolean> {
  const { rowCount } = await client.query(
    `insert into operations (id, bibliotheque_id, auteur_id, type, date)
     values ($1, $2, $3, $4, $5) on conflict (id) do nothing`,
    [id, bibliothequeId, auteurId, type, date],
  );
  return rowCount === 1;
}

async function resultatEnregistre(client: ClientBase, ctx: Contexte): Promise<unknown> {
  const { rows } = await client.query<{ resultat: unknown; absent: boolean }>(
    `select resultat, resultat is null as absent from operations
     where id = $1 and auteur_id = $2 and bibliotheque_id = $3`,
    [ctx.operationId, ctx.auteurId, ctx.bibliothequeId],
  );
  const operation = rows[0];
  if (!operation) throw new ErreurMetier('INTERDIT');
  return operation.absent ? undefined : operation.resultat;
}
