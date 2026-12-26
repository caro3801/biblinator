import type { Vues } from '@bedenator/application';

async function absente(): Promise<never> {
  throw new Error('vue pas encore réalisée dans PostgreSQL');
}

/** Les tables de vues n'existent pas encore : chaque recherche échoue clairement. */
export const vuesPostgres: Vues = {
  serieParNom: absente,
  albumsSemblables: absente,
  souhaitOuvert: absente,
  exemplairesActifs: absente,
  bibliothequeVide: absente,
  importParEmpreinte: absente,
};
