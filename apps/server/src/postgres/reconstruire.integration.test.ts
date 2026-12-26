import type { EvenementMetier } from '@bedenator/domain';
import { uuid } from '@bedenator/application/test/aides';
import {
  AUTRE_BIBLIOTHEQUE,
  BIBLIOTHEQUE,
  BRUNO,
  CAMILLE_INVITEE,
  creerCollection,
  EXEMPLAIRE,
  EXEMPLAIRE_RETIRE,
  FICHE_OKKO_1,
  GRENIER,
  INVITATION,
  OKKO,
  OKKO_1,
  SALON,
  SOUHAIT,
  TOME_5_MANQUANT,
  type Collection,
} from '@bedenator/application/test/collection';
import type { Pool } from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { demarrerPostgres, type PostgresDeTest } from '../test/postgres.ts';
import { migrer } from './migrer.ts';
import { reconstruireVues } from './reconstruire.ts';
import { creerUniteDeTravailPostgres } from './unite-de-travail.ts';

/** Le compilateur refuse un type d'événement oublié ici ; le test, un type absent du journal. */
const TYPES: Record<EvenementMetier['type'], true> = {
  AlbumAjoute: true,
  AlbumCorrige: true,
  BibliothequeCreee: true,
  DedicaceNotee: true,
  DedicaceRetiree: true,
  EmplacementAjoute: true,
  EmplacementRenomme: true,
  EmplacementRetire: true,
  ExemplaireAjoute: true,
  ExemplaireDeplace: true,
  ExemplaireRetabli: true,
  ExemplaireRetire: true,
  InvitationRevoquee: true,
  IsbnAssocie: true,
  ManquantNote: true,
  ManquantRetire: true,
  MembreArrive: true,
  MembreInvite: true,
  MembreParti: true,
  ProprietairesDefinis: true,
  RemarqueModifiee: true,
  RoleChange: true,
  SerieAjoutee: true,
  SerieRenommee: true,
  SouhaitAbandonne: true,
  SouhaitAjoute: true,
  SouhaitCommande: true,
  SouhaitRecu: true,
  SuiviActive: true,
  SuiviArrete: true,
  TrouIgnore: true,
  TrouRetabli: true,
};

describe('reconstruireVues', () => {
  let postgres: PostgresDeTest;
  let pool: Pool;
  let collection: Collection;
  beforeAll(async () => {
    postgres = await demarrerPostgres();
  });
  afterAll(() => postgres?.arreter());
  beforeEach(async () => {
    pool = await postgres.creerBase();
    await migrer(pool);
    collection = await creerCollection((deps) => creerUniteDeTravailPostgres({ pool, ...deps }));
  });

  const lignes = async <L>(requete: string, valeurs: unknown[] = []) =>
    (await pool.query(requete, valeurs)).rows as L[];

  async function tablesDeVues(): Promise<string[]> {
    const tables = await lignes<{ table_name: string }>(
      `select table_name from information_schema.tables
       where table_schema = 'public' and table_name like 'v\\_%' order by table_name`,
    );
    return tables.map(({ table_name }) => table_name);
  }

  async function copier(): Promise<Record<string, unknown[]>> {
    const copie: Record<string, unknown[]> = {};
    for (const table of await tablesDeVues()) {
      copie[table] = await lignes(`select * from ${table} t order by t::text`);
    }
    return copie;
  }

  /** Complète la collection de test, qui passe déjà par une partie des types. */
  async function jouerScenario(): Promise<void> {
    const exemplaire = `exemplaire-${EXEMPLAIRE}`;
    await collection.semer({
      [`bibliotheque-${BIBLIOTHEQUE}`]: [
        {
          type: 'MembreArrive',
          donnees: { compteId: uuid(5), role: 'invite', invitationId: INVITATION },
        },
        {
          type: 'MembreInvite',
          donnees: {
            invitationId: uuid(13),
            role: 'membre',
            expireLe: '2027-01-02T00:00:00.000Z',
          },
        },
        {
          type: 'MembreInvite',
          donnees: {
            invitationId: uuid(14),
            role: 'invite',
            expireLe: '2027-01-02T00:00:00.000Z',
          },
        },
        { type: 'InvitationRevoquee', donnees: { invitationId: uuid(14) } },
        { type: 'RoleChange', donnees: { compteId: CAMILLE_INVITEE, role: 'membre' } },
        { type: 'MembreParti', donnees: { compteId: BRUNO } },
        { type: 'EmplacementRenomme', donnees: { emplacementId: SALON, nom: 'Séjour' } },
        { type: 'EmplacementRetire', donnees: { emplacementId: GRENIER } },
      ],
      [`serie-${OKKO}`]: [
        { type: 'SerieRenommee', donnees: { nom: 'Okko le rônin' } },
        { type: 'ManquantRetire', donnees: { manquantId: TOME_5_MANQUANT } },
        { type: 'TrouIgnore', donnees: { numero: 8 } },
        { type: 'TrouRetabli', donnees: { numero: 9 } },
        { type: 'SuiviArrete', donnees: {} },
      ],
      [`album-${OKKO_1}`]: [
        { type: 'AlbumCorrige', donnees: { ...FICHE_OKKO_1, titre: 'Corrigé', serieId: null } },
        { type: 'IsbnAssocie', donnees: { isbn: '9782344000000' } },
      ],
      [exemplaire]: [
        { type: 'ProprietairesDefinis', donnees: { proprietaires: [CAMILLE_INVITEE, BRUNO] } },
        { type: 'ExemplaireDeplace', donnees: { emplacementId: null } },
        { type: 'DedicaceNotee', donnees: { auteur: 'Hub', date: '2024', lieu: null } },
        { type: 'RemarqueModifiee', donnees: { remarque: 'Coin plié' } },
      ],
      [`exemplaire-${EXEMPLAIRE_RETIRE}`]: [
        { type: 'ExemplaireRetabli', donnees: { emplacementId: SALON } },
        { type: 'DedicaceNotee', donnees: { auteur: null, date: null, lieu: 'Angoulême' } },
        { type: 'DedicaceRetiree', donnees: {} },
      ],
      [`souhait-${SOUHAIT}`]: [
        { type: 'SouhaitCommande', donnees: {} },
        { type: 'SouhaitRecu', donnees: { exemplaireId: EXEMPLAIRE } },
      ],
      [`souhait-${uuid(62)}`]: [
        { type: 'SouhaitAjoute', donnees: { albumId: OKKO_1, manquantId: TOME_5_MANQUANT } },
        { type: 'SouhaitAbandonne', donnees: {} },
      ],
    });
  }

  it('retrouve les mêmes vues après tous les types d’événement', async () => {
    await jouerScenario();
    const types = await lignes<{ type: string }>('select distinct type from evenements');
    expect(types.map(({ type }) => type).sort()).toEqual(Object.keys(TYPES).sort());

    const avant = await copier();
    expect(Object.keys(avant)).toHaveLength(9);
    for (const [table, contenu] of Object.entries(avant)) {
      expect(contenu, table).not.toEqual([]);
      // abîme chaque ligne : une table oubliée par la reconstruction resterait fausse
      await pool.query(`update ${table} set bibliotheque_id = $1`, [uuid(99)]);
    }

    const [journal] = await lignes<{ nombre: number }>(
      'select count(*)::int as nombre from evenements',
    );
    expect(await reconstruireVues(pool)).toBe(journal?.nombre);

    expect(await copier()).toEqual(avant);
  });

  it('rejoue un journal plus long qu’un lot de lecture', async () => {
    const series: Record<string, EvenementMetier[]> = {};
    for (let n = 0; n < 1_100; n++) {
      series[`serie-${uuid(5_000 + n)}`] = [{ type: 'SerieAjoutee', donnees: { nom: `S ${n}` } }];
    }
    await collection.semer(series, AUTRE_BIBLIOTHEQUE);
    const avant = await copier();
    await pool.query('delete from v_series');

    await reconstruireVues(pool);

    expect(await copier()).toEqual(avant);
  });

  it('attend la fin d’une écriture en cours, et compte ses événements', async () => {
    const avant = await reconstruireVues(pool);
    let reconstruction: Promise<number> | undefined;
    const operation = {
      auteurId: BRUNO,
      bibliothequeId: BIBLIOTHEQUE,
      operationId: uuid(5_000),
      typeOperation: 'simple' as const,
    };

    await collection.uow.executer(operation, async ({ evenements }) => {
      reconstruction = reconstruireVues(pool);
      await vi.waitFor(async () => {
        const attentes = await lignes(
          `select pid from pg_locks join pg_database on pg_database.oid = database
           where datname = current_database() and locktype = 'advisory' and not granted`,
        );
        expect(attentes).toHaveLength(1);
      }, 10_000);
      await evenements.ajouter(`serie-${uuid(70)}`, 0, [
        { type: 'SerieAjoutee', donnees: { nom: 'Aâma' } },
      ]);
    });

    expect(await reconstruction).toBe(avant + 1);
    expect(await lignes('select nom from v_series where id = $1', [uuid(70)])).toEqual([
      { nom: 'Aâma' },
    ]);
  });

  it('si elle échoue, laisse les vues comme elles étaient', async () => {
    const avant = await copier();
    // un type inconnu, comme après un retour à une ancienne version du site
    await pool.query(
      `insert into evenements (id, flux, version, bibliotheque_id, type, version_schema, date,
         auteur_id, operation_id, donnees)
       select $1::uuid, 'serie-' || $1::text, 1, bibliotheque_id, 'TypeInconnu', 1, date, auteur_id,
         operation_id, '{}' from evenements limit 1`,
      [uuid(70)],
    );

    await expect(reconstruireVues(pool)).rejects.toThrow('TypeInconnu');

    expect(await copier()).toEqual(avant);
  });
});
