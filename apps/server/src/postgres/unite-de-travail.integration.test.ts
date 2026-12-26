import type { Contexte, UniteDeTravail } from '@bedenator/application';
import {
  horlogeFixe,
  identifiantsEnSerie,
  MAINTENANT,
  uuid,
} from '@bedenator/application/test/aides';
import { contratStockage } from '@bedenator/application/test/contrat-stockage';
import type { Pool } from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { demarrerPostgres, type PostgresDeTest } from '../test/postgres.ts';
import { migrer } from './migrer.ts';
import { creerUniteDeTravailPostgres, VERROU_JOURNAL } from './unite-de-travail.ts';

const ALICE = uuid(1);
const BIBLIOTHEQUE = uuid(10);
const AUTRE_BIBLIOTHEQUE = uuid(11);
const FLUX = `serie-${uuid(20)}`;
const EVENEMENT = { type: 'SerieAjoutee', donnees: { nom: 'Ténébreuse' } };

const operation = (n: number, bibliothequeId = BIBLIOTHEQUE): Contexte => ({
  auteurId: ALICE,
  bibliothequeId,
  operationId: uuid(100 + n),
  typeOperation: 'simple',
});

let postgres: PostgresDeTest;
let pool: Pool;
let uow: UniteDeTravail;

async function creer(): Promise<UniteDeTravail> {
  pool = await postgres.creerBase();
  await migrer(pool);
  return creerUniteDeTravailPostgres({ pool, horloge: horlogeFixe, ids: identifiantsEnSerie() });
}

beforeAll(async () => {
  postgres = await demarrerPostgres();
});
afterAll(() => postgres?.arreter());

contratStockage(creer);

describe('unité de travail PostgreSQL', () => {
  beforeEach(async () => {
    uow = await creer();
  });

  const lignes = async (requete: string) => (await pool.query(requete)).rows as unknown[];

  describe('journal protégé', () => {
    it.each([
      ['update', `update evenements set type = 'Autre'`],
      ['delete', 'delete from evenements'],
      ['truncate', 'truncate evenements'],
    ])('refuse %s sur evenements', async (_cas, requete) => {
      await uow.executer(operation(1), (t) => t.evenements.ajouter(FLUX, 0, [EVENEMENT]));

      await expect(pool.query(requete)).rejects.toThrow('jamais modifié ni supprimé');

      expect(await lignes('select type from evenements')).toEqual([{ type: 'SerieAjoutee' }]);
    });
  });

  describe('operations', () => {
    it('garde le type, le résumé et le résultat', async () => {
      await uow.executer({ ...operation(1), typeOperation: 'import' }, async (t) => {
        t.definirResume({ texte: 'Import de 2 BD', empreinte: 'abc' });
        return { ids: { exemplaire: uuid(60) } };
      });

      expect(await lignes('select * from operations')).toEqual([
        {
          id: uuid(101),
          bibliotheque_id: BIBLIOTHEQUE,
          auteur_id: ALICE,
          type: 'import',
          date: new Date(MAINTENANT),
          resume: { texte: 'Import de 2 BD', empreinte: 'abc' },
          resultat: { ids: { exemplaire: uuid(60) } },
        },
      ]);
    });

    it('executerCompte n’en ouvre que dans les bibliothèques où il écrit', async () => {
      await uow.executerCompte(
        { auteurId: ALICE, bibliothequeIds: [BIBLIOTHEQUE, AUTRE_BIBLIOTHEQUE] },
        (t) => t.evenements(BIBLIOTHEQUE).ajouter(FLUX, 0, [EVENEMENT]),
      );

      expect(await lignes('select bibliotheque_id, type from operations')).toEqual([
        { bibliotheque_id: BIBLIOTHEQUE, type: 'simple' },
      ]);
    });
  });

  it('rend les noms des seuls comptes connus', async () => {
    await pool.query(`insert into comptes (id, nom) values ($1, 'Alice'), ($2, 'Bruno')`, [
      ALICE,
      uuid(2),
    ]);

    expect(await uow.lire((t) => t.comptes.noms([ALICE, uuid(3)]))).toEqual(
      new Map([[ALICE, 'Alice']]),
    );
  });

  describe('verrous', () => {
    /** Garde un verrou dans une autre session tant que `pendant` s'exécute. */
    async function avecVerrou(prise: string, valeurs: unknown[], pendant: () => Promise<void>) {
      const session = await pool.connect();
      try {
        await session.query('begin');
        await session.query(prise, valeurs);
        await pendant();
      } finally {
        await session.query('rollback');
        session.release();
      }
    }

    const enAttente = async (nombre: number) =>
      vi.waitFor(async () => {
        expect(
          await lignes(
            `select pid from pg_locks join pg_database on pg_database.oid = database
             where datname = current_database() and locktype = 'advisory' and not granted`,
          ),
        ).toHaveLength(nombre);
      }, 10_000);

    const VERROU_BIBLIOTHEQUE = 'select pg_advisory_xact_lock(hashtextextended($1, 0))';

    it('une écriture attend la fin d’une reconstruction', async () => {
      let ecriture: Promise<void> | undefined;
      await avecVerrou('select pg_advisory_xact_lock($1, $2)', [...VERROU_JOURNAL], async () => {
        ecriture = uow.executer(operation(1), (t) => t.evenements.ajouter(FLUX, 0, [EVENEMENT]));
        await enAttente(1);
        expect(await lignes('select id from evenements')).toEqual([]);
      });

      await ecriture;
      expect(await lignes('select version from evenements')).toEqual([{ version: 1 }]);
    });

    it('une écriture attend la fin de la précédente dans la même bibliothèque', async () => {
      let seconde: Promise<number> | undefined;
      await uow.executer(operation(1), async (t) => {
        seconde = uow.executer(operation(2), async ({ evenements }) => {
          return (await evenements.charger(FLUX)).length;
        });
        await enAttente(1);
        await t.evenements.ajouter(FLUX, 0, [EVENEMENT]);
      });

      expect(await seconde).toBe(1);
    });

    it('deux bibliothèques s’écrivent sans s’attendre', async () => {
      const dedans = await uow.executer(operation(1), () =>
        uow.executer(operation(2, AUTRE_BIBLIOTHEQUE), async () => 'passé'),
      );

      expect(dedans).toBe('passé');
    });

    it('la casse d’un identifiant ne change pas son verrou', async () => {
      let ecriture: Promise<string> | undefined;
      await avecVerrou(VERROU_BIBLIOTHEQUE, [BIBLIOTHEQUE], async () => {
        ecriture = uow.executer(operation(1, BIBLIOTHEQUE.toUpperCase()), async () => 'fait');
        await enAttente(1);
      });

      expect(await ecriture).toBe('fait');
    });

    it('un flux créé en même temps par deux bibliothèques est un conflit de version', async () => {
      let seconde: Promise<unknown> | undefined;
      await uow.executer(operation(1), async (t) => {
        await t.evenements.ajouter(FLUX, 0, [EVENEMENT]);
        seconde = uow
          .executer(operation(2, AUTRE_BIBLIOTHEQUE), ({ evenements }) =>
            evenements.ajouter(FLUX, 0, [EVENEMENT]),
          )
          .catch((erreur: unknown) => erreur);
        // la version est déjà contrôlée : l'insertion attend l'issue de la première
        await vi.waitFor(async () => {
          expect(
            await lignes(
              `select pid from pg_stat_activity
               where datname = current_database() and wait_event = 'transactionid'`,
            ),
          ).toHaveLength(1);
        }, 10_000);
      });

      expect(await seconde).toMatchObject({ name: 'ErreurMetier', code: 'CONFLIT_VERSION' });
    });

    it.each([
      ['', AUTRE_BIBLIOTHEQUE],
      [', quelle que soit leur casse', AUTRE_BIBLIOTHEQUE.toUpperCase()],
    ])('executerCompte prend ses verrous dans l’ordre des identifiants%s', async (_cas, autre) => {
      let ecriture: Promise<string> | undefined;
      await avecVerrou(VERROU_BIBLIOTHEQUE, [BIBLIOTHEQUE], async () => {
        ecriture = uow.executerCompte(
          { auteurId: ALICE, bibliothequeIds: [autre, BIBLIOTHEQUE] },
          async () => 'fait',
        );
        await enAttente(1);
        // bloqué sur la première, il ne tient pas encore la seconde
        const { rows } = await pool.query(
          'select pg_try_advisory_xact_lock(hashtextextended($1, 0)) as libre',
          [AUTRE_BIBLIOTHEQUE],
        );
        expect(rows).toEqual([{ libre: true }]);
      });

      expect(await ecriture).toBe('fait');
    });
  });

  it('une erreur SQL ignorée par l’action ne passe pas pour un succès', async () => {
    const ecriture = uow.executerCompte(
      { auteurId: ALICE, bibliothequeIds: [BIBLIOTHEQUE] },
      async (t) => {
        const journal = t.evenements(BIBLIOTHEQUE);
        await journal.ajouter(FLUX, 0, [EVENEMENT]);
        await journal.lire({ bibliothequeId: 'pas un uuid', limite: 1 }).catch(() => undefined);
      },
    );

    await expect(ecriture).rejects.toThrow('annulée');
    expect(await lignes('select id from evenements')).toEqual([]);
  });

  it('rend ses connexions, même après un échec', async () => {
    const echec = uow.executer(operation(1), async () => {
      throw new Error('panne');
    });

    await expect(echec).rejects.toThrow('panne');
    expect(pool.idleCount).toBe(pool.totalCount);
  });
});
