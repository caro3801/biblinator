import { describe, expect, it } from 'vitest';
import {
  bibliotheque,
  type EvenementBibliotheque,
  type Role,
} from './bibliotheque.ts';
import { scenarios } from './test/scenario.ts';

// fourni par Node, mais absent des types de `domain`, qui n’en charge aucun
declare function structuredClone<T>(valeur: T): T;

const etantDonne = scenarios(bibliotheque);

const MAINTENANT = '2026-12-26T10:00:00.000Z';
const DANS_7_JOURS = '2027-01-02T10:00:00.000Z';

const creee: EvenementBibliotheque = {
  type: 'BibliothequeCreee',
  donnees: { nom: 'Chez nous' },
};
const arrive = (
  compteId: string,
  role: Role = 'membre',
  invitationId: string | null = null,
): EvenementBibliotheque => ({
  type: 'MembreArrive',
  donnees: { compteId, role, invitationId },
});
const invite = (invitationId: string, role: Role = 'membre'): EvenementBibliotheque => ({
  type: 'MembreInvite',
  donnees: { invitationId, role, expireLe: DANS_7_JOURS },
});
const revoquee = (invitationId: string): EvenementBibliotheque => ({
  type: 'InvitationRevoquee',
  donnees: { invitationId },
});
const roleChange = (compteId: string, role: Role): EvenementBibliotheque => ({
  type: 'RoleChange',
  donnees: { compteId, role },
});
const parti = (compteId: string): EvenementBibliotheque => ({
  type: 'MembreParti',
  donnees: { compteId },
});
const ajoute = (emplacementId: string, nom: string): EvenementBibliotheque => ({
  type: 'EmplacementAjoute',
  donnees: { emplacementId, nom },
});
const renomme = (emplacementId: string, nom: string): EvenementBibliotheque => ({
  type: 'EmplacementRenomme',
  donnees: { emplacementId, nom },
});
const retire = (emplacementId: string): EvenementBibliotheque => ({
  type: 'EmplacementRetire',
  donnees: { emplacementId },
});

/** Une bibliothèque dont `ana` est le seul membre. */
const fondee = [creee, arrive('ana')];

describe('Creer', () => {
  it('crée la bibliothèque et y fait entrer son fondateur comme membre', () => {
    etantDonne([])
      .quand({ type: 'Creer', nom: ' Chez nous ', fondateurId: 'ana' })
      .alors(fondee);
  });

  it('refuse un nom vide', () => {
    etantDonne([]).quand({ type: 'Creer', nom: '  ', fondateurId: 'ana' }).alors('NOM_VIDE');
  });

  it('refuse de recréer une bibliothèque', () => {
    etantDonne(fondee)
      .quand({ type: 'Creer', nom: 'Autre', fondateurId: 'bob' })
      .alors('INTERDIT');
  });
});

describe('bibliothèque inexistante', () => {
  it.each([
    { type: 'Inviter', invitationId: 'i1', role: 'membre', maintenant: MAINTENANT },
    { type: 'RevoquerInvitation', invitationId: 'i1' },
    { type: 'AccepterInvitation', invitationId: 'i1', compteId: 'bob', maintenant: MAINTENANT },
    { type: 'ChangerRole', compteId: 'ana', role: 'invite' },
    { type: 'RetirerMembre', compteId: 'ana' },
    { type: 'AjouterEmplacement', emplacementId: 'e1', nom: 'Salon' },
    { type: 'RenommerEmplacement', emplacementId: 'e1', nom: 'Salon' },
    { type: 'RetirerEmplacement', emplacementId: 'e1', exemplairesActifs: 0 },
  ] as const)('$type est introuvable', (commande) => {
    etantDonne([]).quand(commande).alors('INTROUVABLE');
  });
});

describe('Inviter', () => {
  it.each([
    ['en attente', [invite('i1')]],
    ['révoquée', [invite('i1'), revoquee('i1')]],
    ['acceptée', [invite('i1'), arrive('bob', 'membre', 'i1')]],
  ])('refuse l’identifiant d’une invitation %s', (_, passe) => {
    etantDonne([...fondee, ...passe])
      .quand({ type: 'Inviter', invitationId: 'i1', role: 'membre', maintenant: MAINTENANT })
      .alors('INTERDIT');
  });

  it('fixe l’expiration à 7 jours', () => {
    etantDonne(fondee)
      .quand({ type: 'Inviter', invitationId: 'i1', role: 'invite', maintenant: MAINTENANT })
      .alors([invite('i1', 'invite')]);
  });
});

describe('RevoquerInvitation', () => {
  it('révoque une invitation en attente', () => {
    etantDonne([...fondee, invite('i1')])
      .quand({ type: 'RevoquerInvitation', invitationId: 'i1' })
      .alors([revoquee('i1')]);
  });

  it.each([
    ['inconnue', []],
    ['déjà révoquée', [invite('i1'), revoquee('i1')]],
    ['déjà acceptée', [invite('i1'), arrive('bob', 'membre', 'i1')]],
  ])('ne trouve pas une invitation %s', (_, passe) => {
    etantDonne([...fondee, ...passe])
      .quand({ type: 'RevoquerInvitation', invitationId: 'i1' })
      .alors('INTROUVABLE');
  });
});

describe('AccepterInvitation', () => {
  const accepter = (compteId: string, maintenant = MAINTENANT) =>
    ({ type: 'AccepterInvitation', invitationId: 'i1', compteId, maintenant }) as const;

  it.each(['membre', 'invite'] as const)('fait arriver au rôle de l’invitation : %s', (role) => {
    etantDonne([...fondee, invite('i1', role)])
      .quand(accepter('bob'))
      .alors([arrive('bob', role, 'i1')]);
  });

  it.each([
    ['à 7 jours exactement', DANS_7_JOURS],
    ['à la même échéance écrite avec un autre fuseau', '2027-01-02T11:00:00+01:00'],
  ])('est encore valable %s', (_, maintenant) => {
    etantDonne([...fondee, invite('i1')])
      .quand(accepter('bob', maintenant))
      .alors([arrive('bob', 'membre', 'i1')]);
  });

  it('expire à 7 jours et 1 seconde', () => {
    etantDonne([...fondee, invite('i1')])
      .quand(accepter('bob', '2027-01-02T10:00:01.000Z'))
      .alors('INVITATION_INVALIDE');
  });

  it.each(['', 'demain', '2027-13-01T10:00:00.000Z'])(
    'refuse une acceptation à la date illisible « %s »',
    (maintenant) => {
      etantDonne([...fondee, invite('i1')])
        .quand(accepter('bob', maintenant))
        .alors('INVITATION_INVALIDE');
    },
  );

  it('refuse une invitation à l’échéance illisible', () => {
    const illisible: EvenementBibliotheque = {
      type: 'MembreInvite',
      donnees: { invitationId: 'i1', role: 'membre', expireLe: 'bientôt' },
    };

    etantDonne([...fondee, illisible]).quand(accepter('bob')).alors('INVITATION_INVALIDE');
  });

  it.each([
    ['inconnue', []],
    ['révoquée', [invite('i1'), revoquee('i1')]],
    ['déjà acceptée par un autre', [invite('i1'), arrive('cleo', 'membre', 'i1')]],
    ['déjà acceptée par soi', [invite('i1'), arrive('bob', 'membre', 'i1')]],
  ])('refuse une invitation %s', (_, passe) => {
    etantDonne([...fondee, ...passe]).quand(accepter('bob')).alors('INVITATION_INVALIDE');
  });

  it.each(['membre', 'invite'] as const)('refuse un compte déjà présent : %s', (role) => {
    etantDonne([...fondee, arrive('bob', role), invite('i1')])
      .quand(accepter('bob'))
      .alors('DEJA_MEMBRE');
  });

  it('fait redevenir membre un ancien membre réinvité', () => {
    etantDonne([...fondee, arrive('bob'), parti('bob'), invite('i1')])
      .quand(accepter('bob'))
      .alors([arrive('bob', 'membre', 'i1')]);
  });
});

describe('ChangerRole', () => {
  it('change le rôle', () => {
    etantDonne([...fondee, arrive('bob', 'invite')])
      .quand({ type: 'ChangerRole', compteId: 'bob', role: 'membre' })
      .alors([roleChange('bob', 'membre')]);
  });

  it('n’émet rien si le rôle ne change pas', () => {
    etantDonne(fondee).quand({ type: 'ChangerRole', compteId: 'ana', role: 'membre' }).alors([]);
  });

  it('garde au moins un membre, même s’il reste des invités', () => {
    etantDonne([...fondee, arrive('bob', 'invite')])
      .quand({ type: 'ChangerRole', compteId: 'ana', role: 'invite' })
      .alors('DERNIER_MEMBRE');
  });

  it('tient compte des changements de rôle précédents', () => {
    etantDonne([...fondee, arrive('bob'), roleChange('bob', 'invite')])
      .quand({ type: 'ChangerRole', compteId: 'ana', role: 'invite' })
      .alors('DERNIER_MEMBRE');
  });

  it('ne trouve pas un compte absent', () => {
    etantDonne(fondee)
      .quand({ type: 'ChangerRole', compteId: 'bob', role: 'membre' })
      .alors('INTROUVABLE');
  });
});

describe('RetirerMembre', () => {
  it.each(['membre', 'invite'] as const)('fait partir un compte au rôle %s', (role) => {
    etantDonne([...fondee, arrive('bob', role)])
      .quand({ type: 'RetirerMembre', compteId: 'bob' })
      .alors([parti('bob')]);
  });

  it('garde au moins un membre, même s’il reste des invités', () => {
    etantDonne([...fondee, arrive('bob', 'invite')])
      .quand({ type: 'RetirerMembre', compteId: 'ana' })
      .alors('DERNIER_MEMBRE');
  });

  it('ne trouve pas un ancien membre', () => {
    etantDonne([...fondee, arrive('bob'), parti('bob')])
      .quand({ type: 'RetirerMembre', compteId: 'bob' })
      .alors('INTROUVABLE');
  });
});

describe('AjouterEmplacement', () => {
  it('ajoute un emplacement, sans les espaces autour du nom', () => {
    etantDonne(fondee)
      .quand({ type: 'AjouterEmplacement', emplacementId: 'e1', nom: ' Salon ' })
      .alors([ajoute('e1', 'Salon')]);
  });

  it('refuse un nom déjà pris, à la casse, aux accents et aux espaces près', () => {
    etantDonne([...fondee, ajoute('e1', 'Étagère du salon')])
      .quand({ type: 'AjouterEmplacement', emplacementId: 'e2', nom: ' etagere  du SALON' })
      .alors('EMPLACEMENT_EXISTE');
  });

  it.each([
    ['présent', [ajoute('e1', 'Salon')]],
    ['retiré', [ajoute('e1', 'Salon'), retire('e1')]],
  ])('refuse l’identifiant d’un emplacement %s', (_, passe) => {
    etantDonne([...fondee, ...passe])
      .quand({ type: 'AjouterEmplacement', emplacementId: 'e1', nom: 'Grenier' })
      .alors('INTERDIT');
  });

  it('refuse un nom vide', () => {
    etantDonne(fondee)
      .quand({ type: 'AjouterEmplacement', emplacementId: 'e1', nom: '   ' })
      .alors('NOM_VIDE');
  });

  it('reprend le nom d’un emplacement retiré', () => {
    etantDonne([...fondee, ajoute('e1', 'Salon'), retire('e1')])
      .quand({ type: 'AjouterEmplacement', emplacementId: 'e2', nom: 'Salon' })
      .alors([ajoute('e2', 'Salon')]);
  });
});

describe('RenommerEmplacement', () => {
  const deux = [...fondee, ajoute('e1', 'Salon'), ajoute('e2', 'Grenier')];
  const renommer = (nom: string, emplacementId = 'e1') =>
    ({ type: 'RenommerEmplacement', emplacementId, nom }) as const;

  it('renomme', () => {
    etantDonne(deux).quand(renommer('Bureau')).alors([renomme('e1', 'Bureau')]);
  });

  it('corrige la casse de son propre nom', () => {
    etantDonne(deux).quand(renommer('SALON')).alors([renomme('e1', 'SALON')]);
  });

  it('n’émet rien si le nom ne change pas', () => {
    etantDonne(deux).quand(renommer(' Salon ')).alors([]);
  });

  it('refuse le nom d’un autre emplacement', () => {
    etantDonne(deux).quand(renommer('grenier')).alors('EMPLACEMENT_EXISTE');
  });

  it('compare au nom actuel des autres emplacements', () => {
    etantDonne([...deux, renomme('e2', 'Cave')])
      .quand(renommer('cave'))
      .alors('EMPLACEMENT_EXISTE');
  });

  it('refuse un nom vide', () => {
    etantDonne(deux).quand(renommer('')).alors('NOM_VIDE');
  });

  it('ne trouve pas un emplacement inconnu', () => {
    etantDonne(deux).quand(renommer('Cave', 'e9')).alors('INTROUVABLE');
  });
});

describe('RetirerEmplacement', () => {
  const retirer = (exemplairesActifs: number) =>
    ({ type: 'RetirerEmplacement', emplacementId: 'e1', exemplairesActifs }) as const;

  it('retire un emplacement vide', () => {
    etantDonne([...fondee, ajoute('e1', 'Salon')])
      .quand(retirer(0))
      .alors([retire('e1')]);
  });

  it('refuse de retirer un emplacement occupé', () => {
    etantDonne([...fondee, ajoute('e1', 'Salon')])
      .quand(retirer(1))
      .alors('EMPLACEMENT_OCCUPE');
  });

  it('ne trouve pas un emplacement déjà retiré', () => {
    etantDonne([...fondee, ajoute('e1', 'Salon'), retire('e1')])
      .quand(retirer(0))
      .alors('INTROUVABLE');
  });
});

describe('evoluer', () => {
  const appliquer = (evenements: EvenementBibliotheque[]) =>
    evenements.reduce((etat, evt) => bibliotheque.evoluer(etat, evt), bibliotheque.initial);
  const garni = [...fondee, arrive('bob'), invite('i1'), ajoute('e1', 'Salon')];

  it.each([
    ['BibliothequeCreee', creee],
    ['MembreInvite', invite('i2')],
    ['InvitationRevoquee', revoquee('i1')],
    ['MembreArrive', arrive('cleo')],
    ['MembreArrive qui consomme une invitation', arrive('cleo', 'membre', 'i1')],
    ['RoleChange', roleChange('bob', 'invite')],
    ['MembreParti', parti('bob')],
    ['EmplacementAjoute', ajoute('e2', 'Grenier')],
    ['EmplacementRenomme', renomme('e1', 'Bureau')],
    ['EmplacementRetire', retire('e1')],
  ])('ne modifie pas l’état reçu : %s', (_, evt) => {
    const recu = appliquer(garni);

    // instantané indépendant : rejouer les événements partagerait les Map et Set de `initial`
    const avant = structuredClone(recu);

    bibliotheque.evoluer(recu, evt);

    expect(recu).toEqual(avant);
    expect(bibliotheque.initial).toEqual({
      existe: false,
      roles: new Map(),
      invitations: new Map(),
      emplacements: new Map(),
      identifiants: new Set(),
    });
  });
});
