import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Pool } from 'pg';
import { enTransaction } from './transaction.ts';

const DOSSIER = join(import.meta.dirname, 'migrations');

/** Applique les migrations manquantes, dans l'ordre de leur nom, et rend leurs noms. */
export async function migrer(pool: Pool): Promise<string[]> {
  const fichiers = (await readdir(DOSSIER)).filter((nom) => nom.endsWith('.sql')).sort();

  return enTransaction(pool, 'begin', async (client) => {
    // deux démarrages simultanés : le second attend, puis ne trouve plus rien à faire
    await client.query(`select pg_advisory_xact_lock(hashtextextended('migrations', 0))`);
    await client.query('create table if not exists migrations (nom text primary key)');
    const { rows } = await client.query<{ nom: string }>('select nom from migrations');
    const faites = new Set(rows.map(({ nom }) => nom));

    const manquantes = fichiers.filter((nom) => !faites.has(nom));
    for (const nom of manquantes) {
      await client.query(await readFile(join(DOSSIER, nom), 'utf8'));
      await client.query('insert into migrations (nom) values ($1)', [nom]);
    }
    return manquantes;
  });
}
