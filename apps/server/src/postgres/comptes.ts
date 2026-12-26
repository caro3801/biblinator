import type { DepotComptes } from '@bedenator/application';
import type { Id } from '@bedenator/domain';
import type { ClientBase } from 'pg';

export function comptesPostgres(client: ClientBase): DepotComptes {
  return {
    async noms(ids) {
      const { rows } = await client.query<{ id: Id; nom: string }>(
        'select id, nom from comptes where id = any($1::uuid[])',
        [ids],
      );
      return new Map(rows.map(({ id, nom }) => [id, nom]));
    },
  };
}
