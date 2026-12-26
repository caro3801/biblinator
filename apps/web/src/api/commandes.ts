import type { Commande, ResultatCommande } from '@bedenator/contracts';
import { computed, ref, shallowRef } from 'vue';
import { useRoute } from 'vue-router';
import { api, ErreurApi } from './client.ts';
import { uuidV7 } from './uuid.ts';

export type SansOperationId<C> = C extends unknown ? Omit<C, 'operationId'> : never;

/**
 * Envoie des commandes à la bibliothèque affichée. `envoyer` échoue avec l'`ErreurApi` aussi rendue
 * par `erreur`. `recharger` relit l'écran quand la fiche a changé entre-temps ; il gère ses propres
 * erreurs.
 */
export function useCommande({ recharger }: { recharger?: () => Promise<void> } = {}) {
  const route = useRoute();
  const envois = ref(0);
  const erreur = shallowRef<ErreurApi | null>(null);
  /**
   * Dernière commande sans réponse favorable. Après une coupure, le serveur l'a peut-être exécutée :
   * la renvoyer avec le même `operationId` rend le premier résultat au lieu de la refaire.
   */
  let derniere: { contenu: string; operationId: string; envoi?: Promise<ResultatCommande> } | null =
    null;

  async function executer(cmd: SansOperationId<Commande>, operationId: string) {
    envois.value++;
    erreur.value = null;
    try {
      const resultat = await api.envoyer<ResultatCommande>(
        'POST',
        `/api/bibliotheques/${String(route.params.bibliothequeId)}/commandes`,
        { ...cmd, operationId },
      );
      if (derniere?.operationId === operationId) derniere = null;
      return resultat;
    } catch (cause) {
      let echec = cause as ErreurApi;
      if (echec.code === 'CONFLIT_VERSION') {
        echec = new ErreurApi({
          code: 'CONFLIT_VERSION',
          message: 'Cette fiche a changé entre-temps.',
        });
        void recharger?.();
      }
      erreur.value = echec;
      throw echec;
    } finally {
      envois.value--;
      if (derniere?.operationId === operationId) delete derniere.envoi;
    }
  }

  function envoyer(cmd: SansOperationId<Commande>): Promise<ResultatCommande> {
    const contenu = JSON.stringify(cmd);
    if (derniere?.contenu !== contenu) derniere = { contenu, operationId: uuidV7() };
    return (derniere.envoi ??= executer(cmd, derniere.operationId));
  }

  return { envoyer, enCours: computed(() => envois.value > 0), erreur };
}
