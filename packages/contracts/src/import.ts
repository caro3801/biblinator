import type { Manquant, Tome } from '@bedenator/domain';

/** Un exemplaire lu dans l'onglet Inventaire, montré dans l'aperçu d'import. */
export interface LigneAnalysee {
  /** Unique : `inv:12`, ou `inv:12:3` pour le tome 3 d'une plage. */
  cle: string;
  /** Numéro dans le tableur, pour l'affichage seulement. */
  ligne: number;
  etat: 'ok' | 'doublon' | 'erreur';
  message: string | null;
  album: {
    serie: string | null;
    tome: Tome | null;
    titre: string | null;
    auteurs: string[];
    editeur: string | null;
  };
  emplacement: string | null;
  /** Noms tels qu'écrits dans la feuille. */
  proprietaires: string[];
  dedicace: boolean;
  remarque: string | null;
}

/** Une ligne de l'onglet Tomes manquants. */
export interface ManquantAnalyse {
  cle: string;
  ligne: number;
  etat: 'ok' | 'erreur';
  serie: string;
  manquants: Omit<Manquant, 'manquantId'>[];
  semblecommande: boolean;
  message: string | null;
}
