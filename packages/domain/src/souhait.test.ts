import { describe, it } from 'vitest';
import { souhait, type CommandeSouhait, type EvenementSouhait } from './souhait.ts';
import { scenarios } from './test/scenario.ts';

const etantDonne = scenarios(souhait);

const ajoute: EvenementSouhait = {
  type: 'SouhaitAjoute',
  donnees: { albumId: 'album', manquantId: null },
};
const commande: EvenementSouhait = { type: 'SouhaitCommande', donnees: {} };
const recu: EvenementSouhait = { type: 'SouhaitRecu', donnees: { exemplaireId: 'ex' } };
const abandonne: EvenementSouhait = { type: 'SouhaitAbandonne', donnees: {} };

const ajouter: CommandeSouhait = { type: 'Ajouter', albumId: 'album', manquantId: null };
const commander: CommandeSouhait = { type: 'Commander' };
const recevoir: CommandeSouhait = { type: 'Recevoir', exemplaireId: 'ex' };
const abandonner: CommandeSouhait = { type: 'Abandonner' };

describe('Souhait', () => {
  it('ajoute un souhait, lié ou non à un manquant', () => {
    etantDonne([]).quand(ajouter).alors([ajoute]);
    etantDonne([])
      .quand({ type: 'Ajouter', albumId: 'album', manquantId: 'manquant' })
      .alors([{ type: 'SouhaitAjoute', donnees: { albumId: 'album', manquantId: 'manquant' } }]);
  });

  it('refuse d’ajouter deux fois le même souhait', () => {
    etantDonne([ajoute]).quand(ajouter).alors('INTERDIT');
  });

  it('commande un souhait à acheter', () => {
    etantDonne([ajoute]).quand(commander).alors([commande]);
  });

  it('n’émet rien pour un souhait déjà commandé', () => {
    etantDonne([ajoute, commande]).quand(commander).alors([]);
  });

  it('reçoit un souhait à acheter ou commandé', () => {
    etantDonne([ajoute]).quand(recevoir).alors([recu]);
    etantDonne([ajoute, commande]).quand(recevoir).alors([recu]);
  });

  it('abandonne un souhait à acheter ou commandé', () => {
    etantDonne([ajoute]).quand(abandonner).alors([abandonne]);
    etantDonne([ajoute, commande]).quand(abandonner).alors([abandonne]);
  });

  it.each([ajouter, commander, recevoir, abandonner])(
    'refuse $type après clôture',
    (cmd) => {
      etantDonne([ajoute, recu]).quand(cmd).alors('SOUHAIT_CLOS');
      etantDonne([ajoute, abandonne]).quand(cmd).alors('SOUHAIT_CLOS');
    },
  );

  it.each([commander, recevoir, abandonner])('refuse $type sur un souhait inconnu', (cmd) => {
    etantDonne([]).quand(cmd).alors('INTROUVABLE');
  });
});
