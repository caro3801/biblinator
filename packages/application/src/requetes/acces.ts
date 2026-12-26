import { ErreurMetier, type Id, type Role } from '@bedenator/domain';
import type { BibliothequeLue, UniteDeTravail, Vues } from '../ports.ts';

export interface Lecteur {
  auteurId: Id;
  bibliothequeId: Id;
}

export type DependancesDeLecture = { uow: UniteDeTravail };

/** La bibliothèque et le rôle de la personne ; refuse qui n'en a pas, ou n'en a plus. */
export async function ouvrirBibliotheque(
  vues: Vues,
  { auteurId, bibliothequeId }: Lecteur,
): Promise<{ bibliotheque: BibliothequeLue; role: Role }> {
  const bibliotheque = await vues.bibliotheque(bibliothequeId);
  const role = bibliotheque.membres.find(({ compteId }) => compteId === auteurId)?.role;
  if (!role || role === 'ancien') throw new ErreurMetier('INTERDIT');
  return { bibliotheque, role };
}

/** Comme `ouvrirBibliotheque`, mais refuse aussi un invité. */
export async function ouvrirEnMembre(vues: Vues, lecteur: Lecteur): Promise<BibliothequeLue> {
  const { bibliotheque, role } = await ouvrirBibliotheque(vues, lecteur);
  if (role !== 'membre') throw new ErreurMetier('INTERDIT');
  return bibliotheque;
}
