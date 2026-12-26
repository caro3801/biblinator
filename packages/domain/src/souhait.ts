import { ErreurMetier, type Decideur, type Id } from './partage.ts';

export type EvenementSouhait =
  | { type: 'SouhaitAjoute'; donnees: { albumId: Id; manquantId: Id | null } }
  | { type: 'SouhaitCommande'; donnees: Record<string, never> }
  | { type: 'SouhaitRecu'; donnees: { exemplaireId: Id } }
  | { type: 'SouhaitAbandonne'; donnees: Record<string, never> };

export type CommandeSouhait =
  | { type: 'Ajouter'; albumId: Id; manquantId: Id | null }
  | { type: 'Commander' }
  | { type: 'Recevoir'; exemplaireId: Id }
  | { type: 'Abandonner' };

export interface EtatSouhait {
  statut: 'inexistant' | 'a_acheter' | 'commande' | 'clos';
}

function evoluer(_etat: EtatSouhait, evt: EvenementSouhait): EtatSouhait {
  switch (evt.type) {
    case 'SouhaitAjoute':
      return { statut: 'a_acheter' };
    case 'SouhaitCommande':
      return { statut: 'commande' };
    case 'SouhaitRecu':
    case 'SouhaitAbandonne':
      return { statut: 'clos' };
  }
}

function decider(etat: EtatSouhait, cmd: CommandeSouhait): EvenementSouhait[] {
  if (etat.statut === 'clos') throw new ErreurMetier('SOUHAIT_CLOS');
  if (cmd.type === 'Ajouter') {
    if (etat.statut !== 'inexistant') throw new ErreurMetier('INTERDIT');
    const { albumId, manquantId } = cmd;
    return [{ type: 'SouhaitAjoute', donnees: { albumId, manquantId } }];
  }
  if (etat.statut === 'inexistant') throw new ErreurMetier('INTROUVABLE');

  switch (cmd.type) {
    case 'Commander':
      return etat.statut === 'commande' ? [] : [{ type: 'SouhaitCommande', donnees: {} }];
    case 'Recevoir':
      return [{ type: 'SouhaitRecu', donnees: { exemplaireId: cmd.exemplaireId } }];
    case 'Abandonner':
      return [{ type: 'SouhaitAbandonne', donnees: {} }];
  }
}

export const souhait: Decideur<EtatSouhait, CommandeSouhait, EvenementSouhait> = {
  initial: { statut: 'inexistant' },
  evoluer,
  decider,
};
