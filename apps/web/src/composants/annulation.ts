import { shallowRef } from 'vue';

export interface Proposition {
  texte: string;
  annuler: () => Promise<void>;
}

/** Une seule à la fois : la plus récente. `Annulation.vue`, monté une fois par `App.vue`, la montre. */
export const proposition = shallowRef<Proposition | null>(null);

/** Après une action réversible : dit ce qui a été fait et propose de revenir en arrière. */
export function useAnnulation() {
  return {
    proposer(texte: string, annuler: () => Promise<void>): void {
      proposition.value = { texte, annuler };
    },
  };
}
