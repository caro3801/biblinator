import {
  ErreurMetier,
  estPlage,
  estTomeOuvert,
  lireTome,
  memeTome,
  type Id,
  type Manquant,
  type Tome,
} from '@bedenator/domain';
import { chercherSemblables, choisirAlbum, creerAlbum } from './albums.ts';
import type { CommandeDe, Execution, Ids } from './execution.ts';

type AjouterSouhait = CommandeDe<'AjouterSouhait'>;
type SouhaitDeManquant = Extract<AjouterSouhait, { serieId: Id }>;

export async function ajouterSouhait(e: Execution, cmd: AjouterSouhait): Promise<Ids> {
  const lien =
    'album' in cmd
      ? { albumId: await choisirAlbum(e, cmd.album), manquantId: null }
      : await lierManquant(e, cmd);

  const souhait = e.agregats.souhait.nouveau();
  await souhait.executer({ type: 'Ajouter', ...lien });
  if (cmd.statut === 'commande') await souhait.executer({ type: 'Commander' });

  const { albumId, manquantId } = lien;
  return { souhaitId: souhait.id, albumId, ...(manquantId !== null && { manquantId }) };
}

/** Règle 10 : le manquant à lier, noté au besoin, et l'album qui lui correspond. */
async function lierManquant(
  e: Execution,
  { serieId, manquantId, tome }: SouhaitDeManquant,
): Promise<{ albumId: Id; manquantId: Id }> {
  const serie = await e.agregats.serie.trouver(serieId);
  let manquant: Manquant | undefined;
  if (manquantId !== null) {
    manquant = serie.etat.manquants.get(manquantId);
    if (!manquant) throw new ErreurMetier('INTROUVABLE');
  }

  // un libellé ouvert (« 2 et + ») reste tel quel : le tome choisi est un manquant à part
  if (!manquant || !estPrecis(manquant.tome)) {
    const choisi = lireTomePrecis(tome);
    manquant = [...serie.etat.manquants.values()].find((note) => memeTome(note.tome, choisi));
    if (!manquant) {
      manquant = {
        manquantId: e.nouvelId(),
        tome: choisi,
        titre: null,
        fiabilite: 'probable',
        verifie: false,
        remarque: null,
      };
      await serie.executer({ type: 'NoterManquant', manquant });
    }
  }

  await refuserDejaSouhaite(e, manquant.manquantId);
  const albumId = await albumDuManquant(e, { id: serieId, nom: serie.etat.nom }, manquant);
  return { albumId, manquantId: manquant.manquantId };
}

function lireTomePrecis(saisie = ''): Tome {
  const tome = lireTome(saisie);
  if (!tome.libelle || !estPrecis(tome)) throw new ErreurMetier('TOME_REQUIS');
  return tome;
}

/** Ni libellé ouvert ni plage : désigne un seul tome. */
function estPrecis(tome: Tome): boolean {
  return !estTomeOuvert(tome) && !estPlage(tome.libelle);
}

/** Par le lien du souhait : la fiche de son album a pu être corrigée depuis. */
async function refuserDejaSouhaite(e: Execution, manquantId: Id): Promise<void> {
  const souhait = (await e.vues.souhaits(e.bibliothequeId)).find(
    (lu) => lu.manquantId === manquantId && (lu.statut === 'a_acheter' || lu.statut === 'commande'),
  );
  if (!souhait) return;

  const albums = (await e.vues.albums(e.bibliothequeId))
    .filter(({ id }) => id === souhait.albumId)
    .map(({ id, version, titre }) => ({ id, version, titre }));
  throw new ErreurMetier('ALBUM_SEMBLABLE', { albums, souhaitOuvertId: souhait.id });
}

/**
 * Reprend l'album de même série, tome et titre, laissé par un souhait abandonné ou un exemplaire
 * retiré : personne n'a saisi de fiche à comparer. Refuse s'il est déjà souhaité ou possédé, ou
 * s'il faut choisir entre plusieurs.
 */
async function albumDuManquant(
  e: Execution,
  serie: { id: Id; nom: string },
  { tome, titre }: Manquant,
): Promise<Id> {
  const cle = { isbn: null, serie: serie.nom, tome, titre };
  const semblables = await chercherSemblables(e, cle);
  const [connu, autre] = semblables.albums;
  if (semblables.souhaitOuvertId || autre || (connu && (await estPossede(e, connu.id)))) {
    throw new ErreurMetier('ALBUM_SEMBLABLE', semblables);
  }
  if (connu) return connu.id;
  return creerAlbum(e, {
    serieId: serie.id,
    tome,
    titre,
    auteurs: [],
    editeur: null,
    isbn: null,
  });
}

async function estPossede(e: Execution, albumId: Id): Promise<boolean> {
  const exemplaires = await e.vues.exemplaires(e.bibliothequeId);
  return exemplaires.some((exemplaire) => exemplaire.albumId === albumId && !exemplaire.retire);
}

export async function commanderSouhait(
  e: Execution,
  { cible }: CommandeDe<'CommanderSouhait'>,
): Promise<Ids> {
  const souhait = await e.agregats.souhait.trouverCible(cible);
  await souhait.executer({ type: 'Commander' });
  return {};
}

export async function abandonnerSouhait(
  e: Execution,
  { cible }: CommandeDe<'AbandonnerSouhait'>,
): Promise<Ids> {
  const souhait = await e.agregats.souhait.trouverCible(cible);
  await souhait.executer({ type: 'Abandonner' });
  return {};
}

/** L'album ne figure que dans le premier événement du souhait. */
export async function trouverSouhait(e: Execution, id: Id) {
  const souhait = await e.agregats.souhait.trouver(id);
  const ajout = souhait.passes.find((evt) => evt.type === 'SouhaitAjoute');
  if (!ajout) throw new Error(`souhait sans album : ${id}`);
  return { souhait, albumId: ajout.donnees.albumId };
}
