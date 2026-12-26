import { expect } from 'vitest';
import type { CodeErreur, Decideur } from '../partage.ts';

/**
 * Scénarios « étant donné ces événements, quand cette commande, alors ces événements ou ce refus ».
 * `const etantDonne = scenarios(decideur)`, puis `etantDonne([…]).quand(commande).alors(attendu)`.
 */
export function scenarios<Etat, Commande, Evenement>(
  decideur: Decideur<Etat, Commande, Evenement>,
) {
  return (evenements: Evenement[]) => ({
    quand: (commande: Commande) => ({
      alors(attendu: Evenement[] | CodeErreur): void {
        const etat = evenements.reduce(
          (courant, evt) => decideur.evoluer(courant, evt),
          decideur.initial,
        );
        const decider = () => decideur.decider(etat, commande);
        if (typeof attendu === 'string') {
          expect(decider).toThrow(
            expect.objectContaining({ name: 'ErreurMetier', code: attendu }),
          );
        } else {
          expect(decider()).toEqual(attendu);
        }
      },
    }),
  });
}
