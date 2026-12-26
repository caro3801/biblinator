import {
  ErreurMetier,
  lireTome,
  normaliserIsbn,
  type CleAlbum,
  type FicheAlbum,
  type Id,
} from '@bedenator/domain';
import type { CommandeDe, Execution, Ids } from './execution.ts';
import { serieNommee } from './series.ts';

type ChoixAlbum = CommandeDe<'AjouterExemplaire'>['album'];
type FicheSaisie = CommandeDe<'CorrigerAlbum'>['fiche'];

/** L'album désigné, ou un nouveau. Un album semblable est signalé, jamais choisi d'office. */
export async function choisirAlbum(e: Execution, choix: ChoixAlbum): Promise<Id> {
  if ('albumId' in choix) return (await e.agregats.album.trouver(choix.albumId)).id;

  const { fiche, confirmeNouveau = false } = choix;
  if (!confirmeNouveau) {
    const { serie, titre } = fiche;
    const tome = fiche.tome && lireTome(fiche.tome.libelle);
    const isbn = fiche.isbn && normaliserIsbn(fiche.isbn);
    const semblables = await chercherSemblables(e, { isbn, serie, tome, titre });
    if (semblables.albums.length > 0) throw new ErreurMetier('ALBUM_SEMBLABLE', semblables);
  }
  return creerAlbum(e, await lireFiche(e, fiche));
}

export async function creerAlbum(e: Execution, fiche: FicheAlbum): Promise<Id> {
  const album = e.agregats.album.nouveau();
  await album.executer({ type: 'Ajouter', fiche });
  return album.id;
}

/** `souhaitOuvertId` : le premier souhait ouvert sur l'un de ces albums. */
export async function chercherSemblables(e: Execution, cle: CleAlbum) {
  const albums = await e.vues.albumsSemblables(e.bibliothequeId, cle);
  for (const { id } of albums) {
    const souhait = await e.vues.souhaitOuvert(e.bibliothequeId, id);
    if (souhait) return { albums, souhaitOuvertId: souhait.id };
  }
  return { albums, souhaitOuvertId: null };
}

export async function corrigerAlbum(e: Execution, cmd: CommandeDe<'CorrigerAlbum'>): Promise<Ids> {
  const album = await e.agregats.album.trouverCible(cmd.cible);
  await album.executer({ type: 'Corriger', fiche: await lireFiche(e, cmd.fiche) });
  return {};
}

async function lireFiche(e: Execution, { serie, ...fiche }: FicheSaisie): Promise<FicheAlbum> {
  return { ...fiche, serieId: await serieNommee(e, serie) };
}
