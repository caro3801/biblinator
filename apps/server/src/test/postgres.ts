import { PostgreSqlContainer } from '@testcontainers/postgresql';
import { Pool } from 'pg';

const IMAGE = 'postgres:18.7-alpine3.25';

export interface PostgresDeTest {
  /** Une base neuve et vide, sans migration. */
  creerBase(): Promise<Pool>;
  arreter(): Promise<void>;
}

/** Un conteneur par fichier de tests, une base par test. */
export async function demarrerPostgres(): Promise<PostgresDeTest> {
  const conteneur = await new PostgreSqlContainer(IMAGE).start();
  const pools: Pool[] = [];
  const fermetures: Promise<void>[] = [];

  function ouvrir(connectionString: string): Pool {
    const pool = new Pool({ connectionString });
    pool.on('connect', (client) => {
      fermetures.push(new Promise((fermee) => client.once('end', fermee)));
    });
    pools.push(pool);
    return pool;
  }

  const administration = ouvrir(conteneur.getConnectionUri());

  return {
    async creerBase() {
      const nom = `base_${pools.length}`;
      await administration.query(`create database ${nom}`);
      const adresse = new URL(conteneur.getConnectionUri());
      adresse.pathname = `/${nom}`;
      return ouvrir(adresse.href);
    },
    async arreter() {
      await Promise.all(pools.map((pool) => pool.end()));
      // `pool.end()` n'attend pas la coupure : l'arrêt du serveur ferait échouer les tests
      await Promise.all(fermetures);
      await conteneur.stop();
    },
  };
}
