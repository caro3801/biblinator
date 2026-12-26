import type {
  Avis,
  BibliothequeDuCompte,
  Compte,
  Identifiants,
  Moi,
  SessionOuverte,
} from '@bedenator/contracts';
import { reactive } from 'vue';
import { api } from './client.ts';

/** La personne connectée, telle que le serveur l'a dit en dernier. */
export const session = reactive<{
  compte: Compte | null;
  bibliotheques: BibliothequeDuCompte[];
  /** Reçus à la connexion, montrés jusqu'à ce que la personne les masque. */
  avis: Avis[];
}>({ compte: null, bibliotheques: [], avis: [] });

/** Échoue avec `SESSION_ABSENTE` si personne n'est connecté, sans ouvrir de dialogue. */
export async function chargerMoi(): Promise<void> {
  const { compte, bibliotheques } = await api.lire<Moi>('/api/moi', { reconnecter: false });
  Object.assign(session, { compte, bibliotheques });
}

export async function ouvrirSession(identifiants: Identifiants): Promise<void> {
  const { avis } = await api.envoyer<SessionOuverte>('POST', '/api/session', identifiants);
  session.avis = avis;
  await chargerMoi();
}
