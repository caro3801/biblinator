import type { CaseManquante, Dedicace, Id, Role, Tome } from '@bedenator/domain';
import type { Cible } from './commandes.ts';

export interface ExemplaireVue {
  id: Id;
  version: number;
  proprietaires: Id[];
  emplacementId: Id | null;
  dedicace: Dedicace | null;
  remarque: string | null;
}

export interface AlbumVue {
  id: Id;
  version: number;
  serieId: Id | null;
  titre: string | null;
  tome: Tome | null;
  auteurs: string[];
  editeur: string | null;
  isbn: string | null;
  /** Sans les exemplaires retirés. */
  exemplaires: ExemplaireVue[];
}

export type CaseVue = { type: 'album'; album: AlbumVue } | ({ type: 'manquant' } & CaseManquante);

export interface SerieVue {
  id: Id;
  version: number;
  nom: string;
  suivie: boolean;
  cases: CaseVue[];
}

/** `nom` vaut `null` pour un compte supprimé, à afficher « ancien membre ». */
export interface PersonneVue {
  id: Id;
  nom: string | null;
  role: Role | 'ancien';
}

export interface CollectionVue {
  /** Celle de la bibliothèque : membres, invitations et emplacements. */
  version: number;
  series: SerieVue[];
  horsSerie: AlbumVue[];
  emplacements: { id: Id; nom: string }[];
  /** Anciens membres compris. Un invité ne reçoit que les propriétaires des BD. */
  personnes: PersonneVue[];
}

export interface SouhaitVue {
  id: Id;
  version: number;
  album: AlbumVue;
  /** Nom de la série de l'album. */
  serie: string | null;
  statut: 'a_acheter' | 'commande';
  manquantId: Id | null;
}

export interface MembresVue {
  version: number;
  membres: { compteId: Id; nom: string | null; role: Role }[];
  /** Celles qui peuvent encore être acceptées. */
  invitations: { invitationId: Id; role: Role; expireLe: string }[];
}

export type TypeOperation = 'simple' | 'lot' | 'import' | 'restauration';

/** Une opération entière, quel que soit son nombre d'événements. */
export interface LigneHistorique {
  operationId: Id;
  position: number;
  date: string;
  auteurId: Id;
  type: TypeOperation;
  /** À lire après le nom de l'auteur : « a importé 236 BD ». */
  resume: string;
  /** Exemplaires touchés ; 1 si l'opération porte sur autre chose. */
  nombre: number;
  /** Le seul exemplaire que cette opération a retiré, s'il l'est encore. */
  retablissable: Cible | null;
  /** Chaque changement, écrit comme `resume` ; vide si `resume` dit déjà tout. */
  details: string[];
}

export interface PageHistorique {
  /** De la plus récente à la plus ancienne. */
  lignes: LigneHistorique[];
  /** À donner comme `avantPosition` pour la page suivante ; `null` à la fin. */
  suite: number | null;
}
