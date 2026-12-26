import { beforeEach, describe, expect, it } from 'vitest';
import {
  BIBLIOTHEQUE,
  BRUNO,
  creerCollection,
  EXEMPLAIRE,
  GRENIER,
  INVITATION,
  SALON,
  type Collection,
} from '../test/collection.ts';

describe('commandes de la bibliothèque', () => {
  let collection: Collection;
  beforeEach(async () => {
    collection = await creerCollection();
  });
  const etat = () => collection.etat.bibliotheque(BIBLIOTHEQUE);

  it('InviterMembre crée une invitation de 7 jours et rend son identifiant', async () => {
    const { ids } = await collection.envoyer({ type: 'InviterMembre', role: 'membre' });

    expect((await etat()).invitations.get(ids.invitationId!)).toEqual({
      role: 'membre',
      expireLe: '2027-01-02T10:00:00.000Z',
    });
  });

  it('RevoquerInvitation retire l’invitation', async () => {
    await collection.envoyer({ type: 'RevoquerInvitation', invitationId: INVITATION });

    expect((await etat()).invitations).toEqual(new Map());
  });

  it('ChangerRole puis RetirerMembre', async () => {
    await collection.envoyer({ type: 'ChangerRole', version: 7, compteId: BRUNO, role: 'invite' });
    expect((await etat()).roles.get(BRUNO)).toBe('invite');

    await collection.envoyer({ type: 'RetirerMembre', version: 8, compteId: BRUNO });
    expect((await etat()).roles.has(BRUNO)).toBe(false);
  });

  it('AjouterEmplacement puis RenommerEmplacement', async () => {
    const { ids } = await collection.envoyer({ type: 'AjouterEmplacement', nom: 'Bureau' });
    const emplacementId = ids.emplacementId!;
    expect((await etat()).emplacements.get(emplacementId)).toBe('Bureau');

    await collection.envoyer({
      type: 'RenommerEmplacement',
      version: 8,
      emplacementId,
      nom: 'Couloir',
    });
    expect((await etat()).emplacements.get(emplacementId)).toBe('Couloir');
  });

  it('RetirerEmplacement refuse un emplacement occupé', async () => {
    await expect(
      collection.envoyer({ type: 'RetirerEmplacement', version: 7, emplacementId: SALON }),
    ).rejects.toMatchObject({ code: 'EMPLACEMENT_OCCUPE' });
  });

  it('RetirerEmplacement accepte un emplacement occupé par un exemplaire retiré seulement', async () => {
    await collection.envoyer({ type: 'RetirerExemplaire', cible: { id: EXEMPLAIRE, version: 1 } });

    await collection.envoyer({ type: 'RetirerEmplacement', version: 7, emplacementId: SALON });

    expect([...(await etat()).emplacements.keys()]).toEqual([GRENIER]);
  });
});
