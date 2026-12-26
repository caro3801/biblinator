import type { Pool } from 'pg';
import { enEvenement, type LigneEvenement } from './event-store.ts';
import { projeter } from './projeter.ts';
import { enTransaction } from './transaction.ts';
import { VERROU_JOURNAL } from './unite-de-travail.ts';

const VUES = [
  'v_membres',
  'v_invitations',
  'v_emplacements',
  'v_series',
  'v_manquants',
  'v_trous_ignores',
  'v_albums',
  'v_exemplaires',
  'v_souhaits',
];

const EVENEMENTS_PAR_LOT = 1_000;

/**
 * Recalcule toutes les vues depuis le journal, et rend le nombre d'événements rejoués. Les
 * écritures attendent la fin ; les lectures continuent, sur les anciennes vues.
 */
export async function reconstruireVues(pool: Pool): Promise<number> {
  return enTransaction(pool, 'begin', async (client) => {
    await client.query('select pg_advisory_xact_lock($1, $2)', [...VERROU_JOURNAL]);
    // `delete` et non `truncate`, qui bloquerait les lectures
    for (const vue of VUES) await client.query(`delete from ${vue}`);

    let nombre = 0;
    let position = 0;
    for (;;) {
      const { rows } = await client.query<LigneEvenement>(
        'select * from evenements where position > $1 order by position limit $2',
        [position, EVENEMENTS_PAR_LOT],
      );
      for (const evt of rows.map(enEvenement)) {
        await projeter(client, evt);
        position = evt.position;
      }
      nombre += rows.length;
      if (rows.length < EVENEMENTS_PAR_LOT) return nombre;
    }
  });
}
