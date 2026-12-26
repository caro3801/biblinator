import { normaliser } from './texte.ts';
import type { Tome } from './tome.ts';

export interface CleAlbum {
  isbn: string | null;
  serie: string | null;
  tome: Tome | null;
  titre: string | null;
}

const comparable = (texte: string | null | undefined): string => normaliser(texte ?? '');

/** Règle 4 : même ISBN, ou même série, tome et titre. Les ISBN sont attendus déjà normalisés. */
export function sontSemblables(a: CleAlbum, b: CleAlbum): boolean {
  if (a.isbn && a.isbn === b.isbn) return true;

  // le tome seul ne désigne aucun album
  if (!comparable(a.serie) && !comparable(a.titre)) return false;

  return (
    comparable(a.serie) === comparable(b.serie) &&
    comparable(a.tome?.libelle) === comparable(b.tome?.libelle) &&
    comparable(a.titre) === comparable(b.titre)
  );
}
