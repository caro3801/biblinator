import { uuid } from '@bedenator/application/test/aides';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Pool } from 'pg';
import { demarrerPostgres, type PostgresDeTest } from '../test/postgres.ts';
import { migrer } from './migrer.ts';

const MIGRATIONS = ['001_journal.sql', '002_vues.sql'];

describe('migrer', () => {
  let postgres: PostgresDeTest;
  beforeAll(async () => {
    postgres = await demarrerPostgres();
  });
  afterAll(() => postgres?.arreter());

  const colonnes = async (pool: Pool) => {
    const { rows } = await pool.query(
      `select table_name, column_name, data_type from information_schema.columns
       where table_schema = 'public' order by table_name, ordinal_position`,
    );
    return rows as { table_name: string }[];
  };

  it('crée les tables du journal et des vues', async () => {
    const pool = await postgres.creerBase();

    expect(await migrer(pool)).toEqual(MIGRATIONS);

    const tables = new Set((await colonnes(pool)).map(({ table_name }) => table_name));
    expect([...tables]).toEqual([
      'comptes',
      'evenements',
      'migrations',
      'operations',
      'v_albums',
      'v_emplacements',
      'v_exemplaires',
      'v_invitations',
      'v_manquants',
      'v_membres',
      'v_series',
      'v_souhaits',
      'v_trous_ignores',
    ]);
  });

  it('migrer deux fois ne change rien', async () => {
    const pool = await postgres.creerBase();
    await migrer(pool);
    await pool.query(`insert into comptes (id, nom) values ($1, 'Alice')`, [uuid(1)]);
    const avant = await colonnes(pool);

    expect(await migrer(pool)).toEqual([]);

    expect(await colonnes(pool)).toEqual(avant);
    const { rows } = await pool.query('select id, nom from comptes');
    expect(rows).toEqual([{ id: uuid(1), nom: 'Alice' }]);
  });

  it('deux démarrages simultanés appliquent chaque migration une seule fois', async () => {
    const pool = await postgres.creerBase();

    const appliquees = await Promise.all([migrer(pool), migrer(pool)]);

    expect(appliquees.flat()).toEqual(MIGRATIONS);
  });
});
