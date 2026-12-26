import { lireCollection, type UniteDeTravail } from '@bedenator/application';
import { horlogeFixe, identifiantsEnSerie } from '@bedenator/application/test/aides';
import {
  ALICE,
  BIBLIOTHEQUE,
  type CreerUniteDeTravail,
} from '@bedenator/application/test/collection';
import { contratVues } from '@bedenator/application/test/contrat-vues';
import type { CaseVue } from '@bedenator/contracts';
import type { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { demarrerPostgres, type PostgresDeTest } from '../test/postgres.ts';
import { migrer } from './migrer.ts';
import { creerUniteDeTravailPostgres } from './unite-de-travail.ts';

let postgres: PostgresDeTest;
let pool: Pool;
beforeAll(async () => {
  postgres = await demarrerPostgres();
});
afterAll(() => postgres?.arreter());

const creer: CreerUniteDeTravail = async ({ comptes, ...deps }): Promise<UniteDeTravail> => {
  pool = await postgres.creerBase();
  await migrer(pool);
  for (const [id, nom] of comptes) {
    await pool.query('insert into comptes (id, nom) values ($1, $2)', [id, nom]);
  }
  return creerUniteDeTravailPostgres({ pool, ...deps });
};

contratVues(creer);

describe('charge', () => {
  it('lit 10 000 exemplaires en moins d’une seconde', async () => {
    const deps = { horloge: horlogeFixe, ids: identifiantsEnSerie(), comptes: new Map() };
    const uow = await creer(deps);
    // 500 séries suivies de 20 tomes ; il manque à chacune le 10, noté, et le 21, un trou
    await pool.query(`
      insert into v_membres (bibliotheque_id, compte_id, role)
      values ('${BIBLIOTHEQUE}', '${ALICE}', 'membre')`);
    await pool.query(`
      insert into v_series (id, bibliotheque_id, version, nom, nom_normalise, suivie)
      select md5('serie' || s)::uuid, '${BIBLIOTHEQUE}', 1, 'Série ' || s, 'serie ' || s, true
      from generate_series(1, 500) s`);
    await pool.query(`
      insert into v_manquants (bibliotheque_id, serie_id, id, tome, fiabilite, verifie)
      select '${BIBLIOTHEQUE}', md5('serie' || s)::uuid, md5('manquant' || s)::uuid,
        '{"libelle": "10", "numero": 10}', 'sur', true
      from generate_series(1, 500) s`);
    await pool.query(`
      insert into v_albums (id, bibliotheque_id, version, serie_id, tome, titre, titre_normalise,
        auteurs, editeur, isbn)
      select md5('album' || n)::uuid, '${BIBLIOTHEQUE}', 1, md5('serie' || 1 + n / 20)::uuid,
        jsonb_build_object('libelle', (t + t / 10)::text, 'numero', t + t / 10),
        'Album ' || n, 'album ' || n, '{Auteur}', 'Éditeur', null
      from generate_series(0, 9999) n, lateral (select n % 20 + 1 as t)`);
    await pool.query(`
      insert into v_exemplaires (id, bibliotheque_id, version, album_id, proprietaires, retire)
      select md5('exemplaire' || n)::uuid, '${BIBLIOTHEQUE}', 1, md5('album' || n)::uuid,
        '{${ALICE}}', false
      from generate_series(0, 9999) n`);

    const durees: number[] = [];
    let cases: CaseVue[] = [];
    // la plus rapide de trois : la mesure porte sur la lecture, pas sur la charge de la machine
    for (let essai = 0; essai < 3; essai++) {
      const debut = performance.now();
      const { series } = await lireCollection(
        { uow },
        { auteurId: ALICE, bibliothequeId: BIBLIOTHEQUE },
      );
      durees.push(performance.now() - debut);
      cases = series.flatMap((serie) => serie.cases);
    }

    expect(cases.filter(({ type }) => type === 'album')).toHaveLength(10_000);
    expect(cases.filter(({ type }) => type === 'manquant')).toHaveLength(1_000);
    expect(Math.min(...durees)).toBeLessThan(1_000);
  });
});
