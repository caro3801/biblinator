import { normaliserIsbn } from './isbn.ts';
import { ErreurMetier, type Decideur, type Id } from './partage.ts';
import type { Tome } from './tome.ts';

export interface FicheAlbum {
  serieId: Id | null;
  tome: Tome | null;
  titre: string | null;
  auteurs: string[];
  editeur: string | null;
  isbn: string | null;
}

export type EvenementAlbum =
  | { type: 'AlbumAjoute' | 'AlbumCorrige'; donnees: FicheAlbum }
  | { type: 'IsbnAssocie'; donnees: { isbn: string } };

export type CommandeAlbum =
  | { type: 'Ajouter' | 'Corriger'; fiche: FicheAlbum }
  | { type: 'AssocierIsbn'; isbn: string };

export interface EtatAlbum {
  /** `null` tant que l'album n'existe pas. */
  fiche: FicheAlbum | null;
}

function evoluer(etat: EtatAlbum, evt: EvenementAlbum): EtatAlbum {
  switch (evt.type) {
    case 'AlbumAjoute':
    case 'AlbumCorrige':
      return { fiche: evt.donnees };
    case 'IsbnAssocie':
      return { fiche: etat.fiche && { ...etat.fiche, isbn: evt.donnees.isbn } };
  }
}

function decider(etat: EtatAlbum, cmd: CommandeAlbum): EvenementAlbum[] {
  if (cmd.type === 'Ajouter') {
    if (etat.fiche) throw new ErreurMetier('INTERDIT');
    return [{ type: 'AlbumAjoute', donnees: lireFiche(cmd.fiche) }];
  }
  if (!etat.fiche) throw new ErreurMetier('INTROUVABLE');

  switch (cmd.type) {
    case 'Corriger': {
      const fiche = lireFiche(cmd.fiche);
      return identiques(etat.fiche, fiche) ? [] : [{ type: 'AlbumCorrige', donnees: fiche }];
    }
    case 'AssocierIsbn': {
      const isbn = lireIsbn(cmd.isbn);
      return isbn === etat.fiche.isbn ? [] : [{ type: 'IsbnAssocie', donnees: { isbn } }];
    }
  }
}

function lireFiche(saisie: FicheAlbum): FicheAlbum {
  const { serieId, tome } = saisie;
  const titre = saisie.titre?.trim() || null;
  if (!titre && serieId === null) throw new ErreurMetier('ALBUM_SANS_TITRE');

  return {
    serieId,
    tome: tome?.libelle.trim() ? { libelle: tome.libelle.trim(), numero: tome.numero } : null,
    titre,
    auteurs: saisie.auteurs.map((auteur) => auteur.trim()).filter(Boolean),
    editeur: saisie.editeur?.trim() || null,
    isbn: saisie.isbn?.trim() ? lireIsbn(saisie.isbn) : null,
  };
}

function lireIsbn(saisie: string): string {
  const isbn = normaliserIsbn(saisie);
  if (!isbn) throw new ErreurMetier('ISBN_INVALIDE');
  return isbn;
}

function identiques(a: FicheAlbum, b: FicheAlbum): boolean {
  return (
    a.serieId === b.serieId &&
    a.tome?.libelle === b.tome?.libelle &&
    a.tome?.numero === b.tome?.numero &&
    a.titre === b.titre &&
    a.auteurs.length === b.auteurs.length &&
    a.auteurs.every((auteur, rang) => auteur === b.auteurs[rang]) &&
    a.editeur === b.editeur &&
    a.isbn === b.isbn
  );
}

export const album: Decideur<EtatAlbum, CommandeAlbum, EvenementAlbum> = {
  initial: { fiche: null },
  evoluer,
  decider,
};
