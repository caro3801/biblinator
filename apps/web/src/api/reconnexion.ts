import { shallowRef } from 'vue';

interface Demande {
  /** `true` : la session est rouverte, les requêtes en attente repartent. */
  terminer(reussie: boolean): void;
  issue: Promise<boolean>;
}

/** Tant qu'elle existe, le dialogue de connexion est affiché par-dessus l'écran. */
export const reconnexion = shallowRef<Demande | null>(null);

/** Plusieurs requêtes refusées en même temps partagent le même dialogue. */
export function demanderReconnexion(): Promise<boolean> {
  if (!reconnexion.value) {
    const { promise, resolve } = Promise.withResolvers<boolean>();
    reconnexion.value = {
      issue: promise,
      terminer(reussie) {
        reconnexion.value = null;
        resolve(reussie);
      },
    };
  }
  return reconnexion.value.issue;
}
