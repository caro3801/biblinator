import type { EvenementAlbum } from './album.ts';
import type { EvenementBibliotheque } from './bibliotheque.ts';
import type { EvenementExemplaire } from './exemplaire.ts';
import type { EvenementSerie } from './serie.ts';
import type { EvenementSouhait } from './souhait.ts';

/** Tout ce que le journal peut contenir. */
export type EvenementMetier =
  | EvenementAlbum
  | EvenementBibliotheque
  | EvenementExemplaire
  | EvenementSerie
  | EvenementSouhait;
