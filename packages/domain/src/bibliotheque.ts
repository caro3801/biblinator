import { ErreurMetier, type Decideur, type Id } from './partage.ts';
import { normaliser } from './texte.ts';

export type Role = 'membre' | 'invite';

export type EvenementBibliotheque =
  | { type: 'BibliothequeCreee'; donnees: { nom: string } }
  | { type: 'MembreInvite'; donnees: { invitationId: Id; role: Role; expireLe: string } }
  | { type: 'InvitationRevoquee'; donnees: { invitationId: Id } }
  | { type: 'MembreArrive'; donnees: { compteId: Id; role: Role; invitationId: Id | null } }
  | { type: 'RoleChange'; donnees: { compteId: Id; role: Role } }
  | { type: 'MembreParti'; donnees: { compteId: Id } }
  | { type: 'EmplacementAjoute' | 'EmplacementRenomme'; donnees: { emplacementId: Id; nom: string } }
  | { type: 'EmplacementRetire'; donnees: { emplacementId: Id } };

export type CommandeBibliotheque =
  | { type: 'Creer'; nom: string; fondateurId: Id }
  | { type: 'Inviter'; invitationId: Id; role: Role; maintenant: string }
  | { type: 'RevoquerInvitation'; invitationId: Id }
  | { type: 'AccepterInvitation'; invitationId: Id; compteId: Id; maintenant: string }
  | { type: 'ChangerRole'; compteId: Id; role: Role }
  | { type: 'RetirerMembre'; compteId: Id }
  | { type: 'AjouterEmplacement' | 'RenommerEmplacement'; emplacementId: Id; nom: string }
  | { type: 'RetirerEmplacement'; emplacementId: Id; exemplairesActifs: number };

export interface EtatBibliotheque {
  existe: boolean;
  roles: Map<Id, Role>;
  invitations: Map<Id, { role: Role; expireLe: string }>;
  emplacements: Map<Id, string>;
  /** Invitations et emplacements, même disparus : un ancien lien ne doit pas redevenir valable. */
  identifiants: Set<Id>;
}

const DUREE_INVITATION_MS = 7 * 24 * 60 * 60 * 1000;

function evoluer(etat: EtatBibliotheque, evt: EvenementBibliotheque): EtatBibliotheque {
  switch (evt.type) {
    case 'BibliothequeCreee':
      return { ...etat, existe: true };
    case 'MembreInvite': {
      const { invitationId, role, expireLe } = evt.donnees;
      const invitations = new Map(etat.invitations).set(invitationId, { role, expireLe });
      return { ...etat, invitations, identifiants: avec(etat.identifiants, invitationId) };
    }
    case 'InvitationRevoquee':
      return { ...etat, invitations: sans(etat.invitations, evt.donnees.invitationId) };
    case 'MembreArrive': {
      const { compteId, role, invitationId } = evt.donnees;
      return {
        ...etat,
        roles: new Map(etat.roles).set(compteId, role),
        // une invitation ne sert qu'une fois
        invitations:
          invitationId === null ? etat.invitations : sans(etat.invitations, invitationId),
      };
    }
    case 'RoleChange':
      return { ...etat, roles: new Map(etat.roles).set(evt.donnees.compteId, evt.donnees.role) };
    case 'MembreParti':
      return { ...etat, roles: sans(etat.roles, evt.donnees.compteId) };
    case 'EmplacementAjoute':
    case 'EmplacementRenomme': {
      const { emplacementId, nom } = evt.donnees;
      const emplacements = new Map(etat.emplacements).set(emplacementId, nom);
      return { ...etat, emplacements, identifiants: avec(etat.identifiants, emplacementId) };
    }
    case 'EmplacementRetire':
      return { ...etat, emplacements: sans(etat.emplacements, evt.donnees.emplacementId) };
  }
}

function decider(etat: EtatBibliotheque, cmd: CommandeBibliotheque): EvenementBibliotheque[] {
  if (cmd.type === 'Creer') {
    if (etat.existe) throw new ErreurMetier('INTERDIT');
    return [
      { type: 'BibliothequeCreee', donnees: { nom: lireNom(cmd.nom) } },
      {
        type: 'MembreArrive',
        donnees: { compteId: cmd.fondateurId, role: 'membre', invitationId: null },
      },
    ];
  }
  if (!etat.existe) throw new ErreurMetier('INTROUVABLE');

  switch (cmd.type) {
    case 'Inviter': {
      const { invitationId, role, maintenant } = cmd;
      refuserIdentifiantUtilise(etat, invitationId);
      const expireLe = new Date(Date.parse(maintenant) + DUREE_INVITATION_MS).toISOString();
      return [{ type: 'MembreInvite', donnees: { invitationId, role, expireLe } }];
    }
    case 'RevoquerInvitation': {
      const { invitationId } = cmd;
      trouver(etat.invitations, invitationId);
      return [{ type: 'InvitationRevoquee', donnees: { invitationId } }];
    }
    case 'AccepterInvitation': {
      const { invitationId, compteId, maintenant } = cmd;
      const invitation = etat.invitations.get(invitationId);
      // comparaison niée : une date illisible donne NaN, qui n'est avant aucune échéance
      if (!invitation || !(Date.parse(maintenant) <= Date.parse(invitation.expireLe))) {
        throw new ErreurMetier('INVITATION_INVALIDE');
      }
      if (etat.roles.has(compteId)) throw new ErreurMetier('DEJA_MEMBRE');
      return [{ type: 'MembreArrive', donnees: { compteId, role: invitation.role, invitationId } }];
    }
    case 'ChangerRole': {
      const { compteId, role } = cmd;
      if (trouver(etat.roles, compteId) === role) return [];
      if (role === 'invite') garderUnMembre(etat, compteId);
      return [{ type: 'RoleChange', donnees: { compteId, role } }];
    }
    case 'RetirerMembre': {
      const { compteId } = cmd;
      trouver(etat.roles, compteId);
      garderUnMembre(etat, compteId);
      return [{ type: 'MembreParti', donnees: { compteId } }];
    }
    case 'AjouterEmplacement': {
      const { emplacementId } = cmd;
      refuserIdentifiantUtilise(etat, emplacementId);
      const nom = lireNom(cmd.nom);
      refuserDoublon(etat, emplacementId, nom);
      return [{ type: 'EmplacementAjoute', donnees: { emplacementId, nom } }];
    }
    case 'RenommerEmplacement': {
      const { emplacementId } = cmd;
      const ancien = trouver(etat.emplacements, emplacementId);
      const nom = lireNom(cmd.nom);
      if (nom === ancien) return [];
      refuserDoublon(etat, emplacementId, nom);
      return [{ type: 'EmplacementRenomme', donnees: { emplacementId, nom } }];
    }
    case 'RetirerEmplacement': {
      const { emplacementId, exemplairesActifs } = cmd;
      trouver(etat.emplacements, emplacementId);
      if (exemplairesActifs > 0) throw new ErreurMetier('EMPLACEMENT_OCCUPE');
      return [{ type: 'EmplacementRetire', donnees: { emplacementId } }];
    }
  }
}

function sans<V>(table: Map<Id, V>, cle: Id): Map<Id, V> {
  const copie = new Map(table);
  copie.delete(cle);
  return copie;
}

function avec(ensemble: Set<Id>, id: Id): Set<Id> {
  return new Set(ensemble).add(id);
}

function refuserIdentifiantUtilise(etat: EtatBibliotheque, id: Id): void {
  if (etat.identifiants.has(id)) throw new ErreurMetier('INTERDIT');
}

function trouver<V>(table: Map<Id, V>, cle: Id): V {
  const valeur = table.get(cle);
  if (valeur === undefined) throw new ErreurMetier('INTROUVABLE');
  return valeur;
}

function lireNom(saisie: string): string {
  const nom = saisie.trim();
  if (!nom) throw new ErreurMetier('NOM_VIDE');
  return nom;
}

/** Refuse le nom que porte déjà un autre emplacement. */
function refuserDoublon(etat: EtatBibliotheque, emplacementId: Id, nom: string): void {
  const cherche = normaliser(nom);
  for (const [autreId, autreNom] of etat.emplacements) {
    if (autreId !== emplacementId && normaliser(autreNom) === cherche) {
      throw new ErreurMetier('EMPLACEMENT_EXISTE');
    }
  }
}

/** Refuse que `compteId` cesse d'être membre s'il est le dernier. Les invités ne comptent pas. */
function garderUnMembre(etat: EtatBibliotheque, compteId: Id): void {
  const membres = [...etat.roles].filter(([, role]) => role === 'membre');
  if (membres.length === 1 && membres[0]?.[0] === compteId) {
    throw new ErreurMetier('DERNIER_MEMBRE');
  }
}

export const bibliotheque: Decideur<EtatBibliotheque, CommandeBibliotheque, EvenementBibliotheque> =
  {
    initial: {
      existe: false,
      roles: new Map(),
      invitations: new Map(),
      emplacements: new Map(),
      identifiants: new Set(),
    },
    evoluer,
    decider,
  };
