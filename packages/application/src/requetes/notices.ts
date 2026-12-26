import type { FicheAlbum } from '@bedenator/domain';

/** Fiche trouvée dans un catalogue : elle préremplit la saisie, rien n'est enregistré sans validation. */
export interface Notice {
  /** La série y est un nom : la fiche du catalogue ne connaît pas celles de la bibliothèque. */
  fiche: Omit<FicheAlbum, 'serieId'> & { serie: string | null };
  /** `exacte` : la fiche porte l'ISBN cherché. */
  correspondance: 'exacte' | 'proche';
  /** La fiche au catalogue, pour la mention de la source. */
  lien: string;
}

export interface RechercheDeNotices {
  chercher(criteres: { isbn: string } | { titre: string; auteur?: string }): Promise<Notice[]>;
}
