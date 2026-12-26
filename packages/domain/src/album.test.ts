import { describe, expect, it } from 'vitest';
import { album, type EvenementAlbum, type FicheAlbum } from './album.ts';
import { scenarios } from './test/scenario.ts';

const etantDonne = scenarios(album);

const fiche = (champs: Partial<FicheAlbum> = {}): FicheAlbum => ({
  serieId: null,
  tome: null,
  titre: 'La Fille sous la dunette',
  auteurs: ['Bourgeon'],
  editeur: 'Glénat',
  isbn: null,
  ...champs,
});
const ajoute = (champs: Partial<FicheAlbum> = {}): EvenementAlbum => ({
  type: 'AlbumAjoute',
  donnees: fiche(champs),
});
const corrige = (champs: Partial<FicheAlbum> = {}): EvenementAlbum => ({
  type: 'AlbumCorrige',
  donnees: fiche(champs),
});
const associe = (isbn: string): EvenementAlbum => ({ type: 'IsbnAssocie', donnees: { isbn } });

const ISBN_10 = '2-7234-0352-1';
const ISBN_13 = '9782723403528';
const AUTRE_ISBN = '9782205049695';

describe('Ajouter', () => {
  const ajouter = (champs: Partial<FicheAlbum> = {}) => ({
    type: 'Ajouter' as const,
    fiche: fiche(champs),
  });

  it('ajoute un album', () => {
    etantDonne([]).quand(ajouter()).alors([ajoute()]);
  });

  it('refuse un album sans titre ni série', () => {
    etantDonne([]).quand(ajouter({ titre: null })).alors('ALBUM_SANS_TITRE');
    etantDonne([]).quand(ajouter({ titre: '  ' })).alors('ALBUM_SANS_TITRE');
  });

  it('accepte une série et un tome sans titre', () => {
    const champs = { titre: null, serieId: 'passagers', tome: { libelle: '6', numero: 6 } };
    etantDonne([]).quand(ajouter(champs)).alors([ajoute(champs)]);
  });

  it('nettoie les textes et laisse vides les champs blancs', () => {
    etantDonne([])
      .quand(
        ajouter({
          titre: ' Titre ',
          auteurs: [' Bourgeon ', ' '],
          editeur: ' ',
          isbn: ' ',
          tome: { libelle: ' ', numero: null },
        }),
      )
      .alors([ajoute({ titre: 'Titre', editeur: null })]);
  });

  it.each([
    ['7', 2, { libelle: '7', numero: 7 }],
    ['3.0', null, { libelle: '3', numero: 3 }],
    ['Intégrale', 4, { libelle: 'Intégrale', numero: null }],
  ])('tire le numéro du libellé « %s », pas du numéro reçu (%s)', (libelle, numero, tome) => {
    etantDonne([]).quand(ajouter({ tome: { libelle, numero } })).alors([ajoute({ tome })]);
  });

  it('refuse un ISBN faux', () => {
    etantDonne([]).quand(ajouter({ isbn: '9782723403520' })).alors('ISBN_INVALIDE');
  });

  it('enregistre un ISBN-10 en ISBN-13', () => {
    etantDonne([]).quand(ajouter({ isbn: ISBN_10 })).alors([ajoute({ isbn: ISBN_13 })]);
  });

  it('refuse d’ajouter deux fois le même album', () => {
    etantDonne([ajoute()]).quand(ajouter()).alors('INTERDIT');
  });
});

describe('Corriger', () => {
  const corriger = (champs: Partial<FicheAlbum> = {}) => ({
    type: 'Corriger' as const,
    fiche: fiche(champs),
  });

  it('enregistre la fiche corrigée', () => {
    etantDonne([ajoute()]).quand(corriger({ titre: 'Autre' })).alors([corrige({ titre: 'Autre' })]);
  });

  it.each<Partial<FicheAlbum>>([
    { serieId: 'passagers' },
    { tome: { libelle: '1', numero: 1 } },
    { auteurs: ['Bourgeon', 'Lacroix'] },
    { auteurs: ['Lacroix'] },
    { editeur: null },
    { isbn: ISBN_13 },
  ])('voit le changement %o', (champs) => {
    etantDonne([ajoute()]).quand(corriger(champs)).alors([corrige(champs)]);
  });

  it('n’émet rien si la fiche ne change pas', () => {
    const champs = { tome: { libelle: '1', numero: 1 }, isbn: ISBN_13 };
    etantDonne([ajoute(champs)])
      .quand(corriger({ ...champs, isbn: ISBN_10 }))
      .alors([]);
  });

  it('compare à la dernière correction', () => {
    etantDonne([ajoute(), corrige({ titre: 'Autre' })])
      .quand(corriger())
      .alors([corrige()]);
  });

  it('applique les mêmes règles qu’à l’ajout', () => {
    etantDonne([ajoute()]).quand(corriger({ titre: null })).alors('ALBUM_SANS_TITRE');
    etantDonne([ajoute()]).quand(corriger({ isbn: '123' })).alors('ISBN_INVALIDE');
  });

  it('refuse de corriger un album inconnu', () => {
    etantDonne([]).quand(corriger()).alors('INTROUVABLE');
  });
});

describe('AssocierIsbn', () => {
  const associer = (isbn: string) => ({ type: 'AssocierIsbn' as const, isbn });

  it('associe l’ISBN converti en ISBN-13', () => {
    etantDonne([ajoute()]).quand(associer(ISBN_10)).alors([associe(ISBN_13)]);
  });

  it('remplace un ISBN déjà connu', () => {
    etantDonne([ajoute({ isbn: ISBN_13 })])
      .quand(associer(AUTRE_ISBN))
      .alors([associe(AUTRE_ISBN)]);
  });

  it('n’émet rien si l’album porte déjà cet ISBN', () => {
    etantDonne([ajoute(), associe(ISBN_13)])
      .quand(associer(ISBN_10))
      .alors([]);
  });

  it('refuse un ISBN faux ou vide', () => {
    etantDonne([ajoute()]).quand(associer('123')).alors('ISBN_INVALIDE');
    etantDonne([ajoute()]).quand(associer('')).alors('ISBN_INVALIDE');
  });

  it('refuse un album inconnu', () => {
    etantDonne([]).quand(associer(ISBN_13)).alors('INTROUVABLE');
  });
});

it('ne garde que les champs de la fiche', () => {
  const saisie = { ...fiche(), intrus: 'x' };
  expect(album.decider(album.initial, { type: 'Ajouter', fiche: saisie })).toStrictEqual([ajoute()]);
});
