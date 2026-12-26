import type { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { demarrerPostgres, type PostgresDeTest } from '../test/postgres.ts';
import { enTransaction } from './transaction.ts';

describe('enTransaction', () => {
  let postgres: PostgresDeTest;
  let pool: Pool;
  beforeAll(async () => {
    postgres = await demarrerPostgres();
    pool = await postgres.creerBase();
  });
  afterAll(() => postgres?.arreter());

  it('rejette si la connexion est coupée pendant que l’action attend, et le pool sert encore', async () => {
    const ecriture = enTransaction(pool, 'begin', async (client) => {
      const { rows } = await client.query<{ pid: number }>('select pg_backend_pid() as pid');
      const coupee = new Promise((resolve) => client.once('end', resolve));
      // aucune requête en cours sur `client` : la coupure n'arrive que par son événement `error`
      await pool.query('select pg_terminate_backend($1)', [rows[0]?.pid]);
      await coupee;
      return 'fait';
    });

    await expect(ecriture).rejects.toThrow('not queryable');

    // la connexion perdue est jetée, celle qui a servi à la couper reste
    expect([pool.totalCount, pool.idleCount]).toEqual([1, 1]);
    expect(await enTransaction(pool, 'begin', async () => 'fait')).toBe('fait');
  });

  it('ne laisse aucun écouteur sur la connexion rendue', async () => {
    const ecouteurs = () =>
      enTransaction(pool, 'begin', async (client) => client.listenerCount('error'));

    const avant = await ecouteurs();
    expect(await ecouteurs()).toBe(avant);
  });
});
