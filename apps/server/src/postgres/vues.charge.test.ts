import { lireCollection, lireHistorique, type UniteDeTravail } from '@bedenator/application';
import { horlogeFixe, identifiantsEnSerie } from '@bedenator/application/test/aides';
import { ALICE, BIBLIOTHEQUE } from '@bedenator/application/test/collection';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { demarrerPostgres, type PostgresDeTest } from '../test/postgres.ts';
import { migrer } from './migrer.ts';
import { creerUniteDeTravailPostgres } from './unite-de-travail.ts';

const LIMITE_MS = 1_000;

describe('10 000 exemplaires', () => {
  let postgres: PostgresDeTest;
  let uow: UniteDeTravail;
  beforeAll(async () => {
    postgres = await demarrerPostgres();
    const pool = await postgres.creerBase();
    await migrer(pool);
    uow = creerUniteDeTravailPostgres({
      pool,
      horloge: horlogeFixe,
      ids: identifiantsEnSerie(),
    });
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
    // le journal des mêmes BD : une opération par ajout
    await pool.query(`
      insert into operations (id, bibliotheque_id, auteur_id, type, date)
      select md5('operation' || n)::uuid, '${BIBLIOTHEQUE}', '${ALICE}', 'simple', now()
      from generate_series(0, 9999) n`);
    await pool.query(`
      insert into evenements (id, flux, version, bibliotheque_id, type, version_schema, date,
        auteur_id, operation_id, donnees)
      select md5(nom || n)::uuid, nom || '-' || md5(nom || n)::uuid, 1, '${BIBLIOTHEQUE}', type, 1,
        now(), '${ALICE}', md5('operation' || n)::uuid, donnees
      from generate_series(0, 9999) n, lateral (values
        (1, 'album', 'AlbumAjoute', jsonb_build_object('serieId', md5('serie' || 1 + n / 20)::uuid,
          'tome', null, 'titre', 'Album ' || n, 'auteurs', '[]'::jsonb, 'editeur', null,
          'isbn', null)),
        (2, 'exemplaire', 'ExemplaireAjoute', jsonb_build_object('albumId',
          md5('album' || n)::uuid, 'proprietaires', jsonb_build_array('${ALICE}'),
          'emplacementId', null, 'dedicace', null, 'remarque', null))
      ) as evt (rang, nom, type, donnees)
      order by n, rang`);
  });
  afterAll(() => postgres?.arreter());

  /** Une lecture d'échauffement, puis trois mesures, toutes sous la limite. */
  async function mesurer<R>(lecture: () => Promise<R>): Promise<R> {
    const resultat = await lecture();
    const durees: number[] = [];
    for (let essai = 0; essai < 3; essai++) {
      const debut = performance.now();
      await lecture();
      durees.push(Math.round(performance.now() - debut));
    }
    expect(Math.max(...durees), `durées en ms : ${durees.join(', ')}`).toBeLessThan(LIMITE_MS);
    return resultat;
  }

  const ctx = { auteurId: ALICE, bibliothequeId: BIBLIOTHEQUE };

  it('la collection se lit en moins d’une seconde', async () => {
    const { series } = await mesurer(() => lireCollection({ uow }, ctx));

    const cases = series.flatMap((serie) => serie.cases);
    expect(cases.filter(({ type }) => type === 'album')).toHaveLength(10_000);
    expect(cases.filter(({ type }) => type === 'manquant')).toHaveLength(1_000);
  });

  it('la première page de l’historique se lit en moins d’une seconde', async () => {
    const { lignes, suite } = await mesurer(() => lireHistorique({ uow }, ctx));

    expect(lignes).toHaveLength(50);
    expect(lignes[0]!.resume).toBe('a ajouté « Série 500 22, Album 9999 »');
    expect(suite).not.toBeNull();
  });
});
