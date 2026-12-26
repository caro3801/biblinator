import type { CommandeDe, Execution, Ids } from './execution.ts';

type CommandeDeBibliotheque = CommandeDe<
  | 'InviterMembre'
  | 'RevoquerInvitation'
  | 'ChangerRole'
  | 'RetirerMembre'
  | 'AjouterEmplacement'
  | 'RenommerEmplacement'
  | 'RetirerEmplacement'
>;

/** Membres, invitations et emplacements. */
export async function gererBibliotheque(e: Execution, cmd: CommandeDeBibliotheque): Promise<Ids> {
  const { bibliotheque, bibliothequeId, maintenant } = e;
  if ('version' in cmd) bibliotheque.verifierVersion(cmd.version);

  switch (cmd.type) {
    case 'InviterMembre': {
      const invitationId = e.nouvelId();
      await bibliotheque.executer({ type: 'Inviter', invitationId, role: cmd.role, maintenant });
      return { invitationId };
    }
    case 'AjouterEmplacement': {
      const emplacementId = e.nouvelId();
      await bibliotheque.executer({ type: 'AjouterEmplacement', emplacementId, nom: cmd.nom });
      return { emplacementId };
    }
    case 'RetirerEmplacement': {
      const { type, emplacementId } = cmd;
      const exemplairesActifs = await e.vues.exemplairesActifs(bibliothequeId, emplacementId);
      await bibliotheque.executer({ type, emplacementId, exemplairesActifs });
      return {};
    }
    case 'RevoquerInvitation':
    case 'ChangerRole':
    case 'RetirerMembre':
    case 'RenommerEmplacement':
      await bibliotheque.executer(cmd);
      return {};
  }
}
