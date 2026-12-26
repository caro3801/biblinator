import { describe, expect, it } from 'vitest';
import {
  calculerManquants,
  type AlbumPourManquants,
  type CaseManquante,
  type SouhaitPourManquants,
} from './manquants.ts';
import type { Manquant } from './serie.ts';
import { lireTome } from './tome.ts';

function album(
  libelle: string,
  { titre = null, possede = true, albumId = `album-${libelle}` }: Partial<AlbumPourManquants> = {},
): AlbumPourManquants {
  return { albumId, tome: lireTome(libelle), titre, possede };
}

const possedes = (...numeros: number[]) => numeros.map((numero) => album(String(numero)));

function note(libelle: string, champs: Partial<Manquant> = {}): Manquant {
  return {
    manquantId: `note-${libelle}`,
    tome: lireTome(libelle),
    titre: null,
    fiabilite: 'sur',
    verifie: false,
    remarque: null,
    ...champs,
  };
}

const souhait = (
  albumId: string,
  statut: SouhaitPourManquants['statut'],
  manquantId: string | null,
): SouhaitPourManquants => ({ albumId, manquantId, statut });

function calculer(entree: Partial<Parameters<typeof calculerManquants>[0]>): CaseManquante[] {
  return calculerManquants({
    suivie: true,
    albums: [],
    notes: [],
    ignores: [],
    souhaits: [],
    ...entree,
  });
}

const trou = (numero: number): CaseManquante => ({
  manquantId: null,
  tome: { libelle: String(numero), numero },
  titre: null,
  statut: 'manquant',
  fiabilite: null,
  verifie: null,
  remarque: null,
});

const caseDe = (n: Manquant, statut: CaseManquante['statut'] = 'manquant'): CaseManquante => ({
  ...n,
  statut,
});

const libelles = (cases: CaseManquante[]) => cases.map((c) => c.tome.libelle);

describe('série non suivie', () => {
  it('n’a aucun manquant, même avec des notes et des trous', () => {
    expect(calculer({ suivie: false, albums: possedes(1, 4), notes: [note('9')] })).toEqual([]);
  });
});

describe('trous détectés', () => {
  const albums = possedes(1, 2, 3, 4, 7, 8, 9, 10);

  it('signale les numéros entre deux tomes possédés', () => {
    expect(calculer({ albums })).toEqual([trou(5), trou(6)]);
  });

  it('tait un trou ignoré, et le signale de nouveau une fois rétabli', () => {
    expect(calculer({ albums, ignores: [5] })).toEqual([trou(6)]);
    expect(calculer({ albums, ignores: [] })).toEqual([trou(5), trou(6)]);
  });

  it('ne signale rien avant le premier tome possédé', () => {
    expect(calculer({ albums: possedes(2, 3, 4, 5, 6, 7) })).toEqual([]);
  });

  it('ne tient pas compte des albums sans exemplaire', () => {
    expect(calculer({ albums: [...possedes(1, 2), album('5', { possede: false })] })).toEqual([]);
  });

  it('n’en signale aucun quand seule une intégrale est possédée', () => {
    expect(calculer({ albums: [album('Intégrale')] })).toEqual([]);
  });

  it('comble un écart de 200 numéros, la plus grande plage admise', () => {
    const cases = calculer({ albums: possedes(1, 202) });

    expect(cases).toHaveLength(200);
    expect([cases[0], cases.at(-1)]).toEqual([trou(2), trou(201)]);
  });

  it('tait un écart plus large, sans perdre les autres trous', () => {
    expect(calculer({ albums: possedes(1, 203) })).toEqual([]);
    expect(calculer({ albums: possedes(1, 3, 2019, 2021) })).toEqual([trou(2), trou(2020)]);
  });

  it('supporte un ISBN saisi à la place du tome', () => {
    expect(calculer({ albums: [album('1'), album('9782803670000')] })).toEqual([]);
  });

  it('cède la place à la note du même tome', () => {
    const cinq = note('5');

    expect(calculer({ albums: possedes(4, 6), notes: [cinq] })).toEqual([caseDe(cinq)]);
  });
});

describe('note satisfaite par le tome', () => {
  const cinq = note('5');

  it('disparaît quand le tome est possédé, et réapparaît sans exemplaire', () => {
    expect(calculer({ albums: [album('5')], notes: [cinq] })).toEqual([]);
    expect(calculer({ albums: [album('5', { possede: false })], notes: [cinq] })).toEqual([
      caseDe(cinq),
    ]);
  });

  it('reste quand les deux titres diffèrent', () => {
    const six = note('6', { titre: 'Livre 2' });

    expect(calculer({ albums: [album('6', { titre: 'Livre 1' })], notes: [six] })).toEqual([
      caseDe(six),
    ]);
  });

  it.each([
    ['la note n’a pas de titre', null, 'Livre 1'],
    ['l’album n’a pas de titre', 'Livre 1', null],
    ['les titres ne diffèrent que par la casse et les accents', 'L’Été  indien', "l'ete indien"],
  ])('disparaît quand %s', (_, titreNote, titreAlbum) => {
    const albums = [album('6', { titre: titreAlbum })];

    expect(calculer({ albums, notes: [note('6', { titre: titreNote })] })).toEqual([]);
  });

  it('disparaît dès qu’un des albums de ce tome correspond', () => {
    const albums = [
      album('6', { albumId: 'a', titre: 'Livre 1' }),
      album('6', { albumId: 'b', titre: 'Livre 2' }),
    ];

    expect(calculer({ albums, notes: [note('6', { titre: 'Livre 2' })] })).toEqual([]);
  });
});

describe('note sans numéro', () => {
  it('disparaît quand le même libellé est possédé, à la casse et aux accents près', () => {
    expect(calculer({ albums: [album('INTEGRALE')], notes: [note('Intégrale')] })).toEqual([]);
  });

  it('reste quand le libellé possédé est un autre', () => {
    const horsSerie = note('HS 2');

    expect(calculer({ albums: [album('HS 1')], notes: [horsSerie] })).toEqual([caseDe(horsSerie)]);
  });

  it.each([
    ['3+', '3+'],
    ['2 et +', '2 et +'],
    ['Suite', 'Suite'],
  ])('garde le libellé ouvert « %s » même avec « %s » possédé', (ouvert, possede) => {
    const attendue = note(ouvert);

    expect(calculer({ albums: [album(possede)], notes: [attendue] })).toEqual([caseDe(attendue)]);
  });
});

describe('note liée à un souhait', () => {
  const cinq = note('5', { titre: 'Titre noté' });

  it.each([
    ['a_acheter', 'souhaite'],
    ['commande', 'commande'],
  ] as const)('porte le statut du souhait %s', (statut, affiche) => {
    const souhaits = [souhait('voulu', statut, cinq.manquantId)];

    expect(calculer({ notes: [cinq], souhaits })).toEqual([caseDe(cinq, affiche)]);
  });

  it('ignore les souhaits liés à une autre note ou à aucune', () => {
    const souhaits = [souhait('x', 'commande', 'autre'), souhait('y', 'commande', null)];

    expect(calculer({ notes: [cinq], souhaits })).toEqual([caseDe(cinq)]);
  });

  it('disparaît avec l’album souhaité, malgré un autre titre, et revient sans exemplaire', () => {
    const souhaits = [souhait('voulu', 'recu', cinq.manquantId)];
    const voulu = (possede: boolean) =>
      album('5', { albumId: 'voulu', titre: 'Titre imprimé', possede });

    expect(calculer({ albums: [voulu(true)], notes: [cinq], souhaits })).toEqual([]);
    expect(calculer({ albums: [voulu(false)], notes: [cinq], souhaits })).toEqual([caseDe(cinq)]);
  });

  it('n’est pas satisfaite par un autre album du même tome', () => {
    const souhaits = [souhait('voulu', 'commande', cinq.manquantId)];

    expect(calculer({ albums: [album('5')], notes: [cinq], souhaits })).toEqual([
      caseDe(cinq, 'commande'),
    ]);
  });

  it('n’est pas un trou quand l’album souhaité d’un autre tome la satisfait', () => {
    const souhaits = [souhait('voulu', 'recu', cinq.manquantId)];
    const albums = [album('4'), album('6', { albumId: 'voulu' })];

    expect(calculer({ albums, notes: [cinq], souhaits })).toEqual([]);
  });

  it('prend le statut du souhait en cours à côté d’un souhait reçu', () => {
    const souhaits = [
      souhait('ancien', 'recu', cinq.manquantId),
      souhait('nouveau', 'a_acheter', cinq.manquantId),
    ];

    expect(calculer({ notes: [cinq], souhaits })).toEqual([caseDe(cinq, 'souhaite')]);
  });
});

describe('cases', () => {
  it('reprennent la fiabilité, la vérification et la remarque de la note', () => {
    const cinq = note('5', { fiabilite: 'a_verifier', verifie: true, remarque: 'vu en librairie' });

    expect(calculer({ notes: [cinq] })).toEqual([caseDe(cinq)]);
  });

  it('sont triées par numéro, les libellés sans numéro à la fin', () => {
    const notes = [note('Suite'), note('12'), note('2')];

    expect(libelles(calculer({ albums: possedes(8, 10), notes }))).toEqual([
      '2',
      '9',
      '12',
      'Suite',
    ]);
  });
});
