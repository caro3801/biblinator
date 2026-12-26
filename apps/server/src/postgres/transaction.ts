import type { Pool, PoolClient } from 'pg';

/** Joue `action` entre `debut` (un `begin`) et `commit` ; toute erreur annule l'ensemble. */
export async function enTransaction<R>(
  pool: Pool,
  debut: string,
  action: (client: PoolClient) => Promise<R>,
): Promise<R> {
  const client = await pool.connect();
  let connexionPerdue = false;
  // le pool n'écoute plus une connexion prêtée : sans écouteur, sa coupure arrêterait le serveur
  const noterPerte = () => {
    connexionPerdue = true;
  };
  client.on('error', noterPerte);
  try {
    await client.query(debut);
    const resultat = await action(client);
    // après une erreur SQL, même rattrapée par l'action, `commit` annule sans lever d'erreur
    const { command } = await client.query('commit');
    if (command !== 'COMMIT') throw new Error('transaction annulée après une erreur SQL');
    return resultat;
  } catch (erreur) {
    await client.query('rollback').catch(noterPerte);
    throw erreur;
  } finally {
    client.off('error', noterPerte);
    client.release(connexionPerdue);
  }
}
