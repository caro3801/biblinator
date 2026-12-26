import { ErreurMetier, type Id } from '@bedenator/domain';
import { choisirAlbum } from './albums.ts';
import type { CommandeDe, Execution, Ids } from './execution.ts';
import { trouverSouhait } from './souhaits.ts';

type DetailsExemplaire = Pick<
  CommandeDe<'AjouterExemplaire'>,
  'proprietaires' | 'emplacementId' | 'dedicace' | 'remarque'
>;

export async function ajouterExemplaire(
  e: Execution,
  cmd: CommandeDe<'AjouterExemplaire'>,
): Promise<Ids> {
  const albumId = await choisirAlbum(e, cmd.album);
  const exemplaireId = await creerExemplaire(e, albumId, cmd);

  if (cmd.souhaitRecuId !== undefined) {
    const { souhait, albumId: souhaite } = await trouverSouhait(e, cmd.souhaitRecuId);
    // recevoir une autre BD ferait disparaître un souhait encore attendu
    if (souhaite !== albumId) throw new ErreurMetier('INTROUVABLE');
    await souhait.executer({ type: 'Recevoir', exemplaireId });
  }
  return { exemplaireId, albumId };
}

export async function recevoirSouhait(
  e: Execution,
  cmd: CommandeDe<'RecevoirSouhait'>,
): Promise<Ids> {
  const { souhait, albumId } = await trouverSouhait(e, cmd.cible.id);
  souhait.verifierVersion(cmd.cible.version);
  const exemplaireId = await creerExemplaire(e, albumId, cmd);
  await souhait.executer({ type: 'Recevoir', exemplaireId });
  return { exemplaireId, albumId };
}

async function creerExemplaire(
  e: Execution,
  albumId: Id,
  { proprietaires, emplacementId, dedicace, remarque }: DetailsExemplaire,
): Promise<Id> {
  exigerEmplacement(e, emplacementId);
  const exemplaire = e.agregats.exemplaire.nouveau();
  await exemplaire.executer({
    type: 'Ajouter',
    albumId,
    proprietaires,
    emplacementId,
    dedicace,
    remarque,
    membresActuels: membresActuels(e),
  });
  return exemplaire.id;
}

export async function modifierExemplaires(
  e: Execution,
  { changements }: CommandeDe<'ModifierExemplaires'>,
): Promise<Ids> {
  for (const { cible, modification } of changements) {
    const exemplaire = await e.agregats.exemplaire.trouverCible(cible);
    exigerEmplacement(e, modification.emplacementId ?? null);
    await exemplaire.executer({
      type: 'Modifier',
      modification,
      membresActuels: membresActuels(e),
    });
  }
  return {};
}

export async function retirerExemplaire(
  e: Execution,
  { cible }: CommandeDe<'RetirerExemplaire'>,
): Promise<Ids> {
  const exemplaire = await e.agregats.exemplaire.trouverCible(cible);
  await exemplaire.executer({ type: 'Retirer' });
  return {};
}

/** Règle 6 : « à ranger » si son emplacement a disparu entre-temps. */
export async function retablirExemplaire(
  e: Execution,
  { cible }: CommandeDe<'RetablirExemplaire'>,
): Promise<Ids> {
  const exemplaire = await e.agregats.exemplaire.trouverCible(cible);
  const { emplacementId } = exemplaire.etat;
  await exemplaire.executer({
    type: 'Retablir',
    emplacementId: emplacementExiste(e, emplacementId) ? emplacementId : null,
  });
  return {};
}

function membresActuels({ bibliotheque }: Execution): Id[] {
  return [...bibliotheque.etat.roles].flatMap(([id, role]) => (role === 'membre' ? id : []));
}

function exigerEmplacement(e: Execution, id: Id | null): void {
  if (id !== null && !emplacementExiste(e, id)) throw new ErreurMetier('INTROUVABLE');
}

function emplacementExiste({ bibliotheque }: Execution, id: Id | null): boolean {
  return id !== null && bibliotheque.etat.emplacements.has(id);
}
