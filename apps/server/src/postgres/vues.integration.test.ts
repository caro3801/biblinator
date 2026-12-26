import type { UniteDeTravail } from '@bedenator/application';
import type { CreerUniteDeTravail } from '@bedenator/application/test/collection';
import { contratVues } from '@bedenator/application/test/contrat-vues';
import { afterAll, beforeAll } from 'vitest';
import { demarrerPostgres, type PostgresDeTest } from '../test/postgres.ts';
import { migrer } from './migrer.ts';
import { creerUniteDeTravailPostgres } from './unite-de-travail.ts';

let postgres: PostgresDeTest;
beforeAll(async () => {
  postgres = await demarrerPostgres();
});
afterAll(() => postgres?.arreter());

const creer: CreerUniteDeTravail = async ({ comptes, ...deps }): Promise<UniteDeTravail> => {
  const pool = await postgres.creerBase();
  await migrer(pool);
  for (const [id, nom] of comptes) {
    await pool.query('insert into comptes (id, nom) values ($1, $2)', [id, nom]);
  }
  return creerUniteDeTravailPostgres({ pool, ...deps });
};

contratVues(creer);
