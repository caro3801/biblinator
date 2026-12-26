import {
  ErreurMetier,
  estTomeOuvert,
  lireTome,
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

  // un libellé ouvert (« 2 et + ») reste tel quel : le tome choisi devient un manquant à part
  if (!manquant || estTomeOuvert(manquant.tome)) {
    manquant = {
      manquantId: e.nouvelId(),
      tome: lireTomePrecis(tome),
      titre: null,
      fiabilite: 'probable',
      verifie: false,
      remarque: null,
    };
    await serie.executer({ type: 'NoterManquant', manquant });
  }

  const albumId = await albumDuManquant(e, { id: serieId, nom: serie.etat.nom }, manquant);
  return { albumId, manquantId: manquant.manquantId };
}

function lireTomePrecis(saisie = ''): Tome {
  const tome = lireTome(saisie);
  if (!tome.libelle || estTomeOuvert(tome)) throw new ErreurMetier('TOME_REQUIS');
  return tome;
}

/**
 * Reprend l'album de même série, tome et titre, laissé par un souhait abandonné ou un exemplaire
 * retiré : personne n'a saisi de fiche à comparer. Refuse s'il est déjà souhaité.
 */
async function albumDuManquant(
  e: Execution,
  serie: { id: Id; nom: string },
  { tome, titre }: Manquant,
): Promise<Id> {
  const cle = { isbn: null, serie: serie.nom, tome, titre };
  const semblables = await chercherSemblables(e, cle);
  if (semblables.souhaitOuvertId) throw new ErreurMetier('ALBUM_SEMBLABLE', semblables);

  const [connu] = semblables.albums;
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
