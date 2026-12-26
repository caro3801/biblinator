import type { Id } from './partage.ts';
import type { Fiabilite, Manquant } from './serie.ts';
import { normaliser } from './texte.ts';
import { lireTome, TOMES_PAR_PLAGE_MAX, type Tome } from './tome.ts';

export interface AlbumPourManquants {
  albumId: Id;
  tome: Tome | null;
  titre: string | null;
  possede: boolean;
}

export interface SouhaitPourManquants {
  albumId: Id;
  manquantId: Id | null;
  statut: 'a_acheter' | 'commande' | 'recu';
}

export interface CaseManquante {
  /** `null` pour un trou détecté, que personne n'a noté. */
  manquantId: Id | null;
  tome: Tome;
  titre: string | null;
  statut: 'manquant' | 'souhaite' | 'commande';
  fiabilite: Fiabilite | null;
  verifie: boolean | null;
  remarque: string | null;
}

/** Règles 9 à 11 : les notes non satisfaites et les trous, triés par numéro. */
export function calculerManquants(e: {
  suivie: boolean;
  albums: AlbumPourManquants[];
  notes: Manquant[];
  ignores: number[];
  souhaits: SouhaitPourManquants[];
}): CaseManquante[] {
  if (!e.suivie) return [];

  const possedes = e.albums.filter((album) => album.possede);
  const notees = e.notes.flatMap((note) => {
    const lies = e.souhaits.filter((souhait) => souhait.manquantId === note.manquantId);
    return estSatisfaite(note, possedes, lies) ? [] : [{ ...note, statut: statutDe(lies) }];
  });

  return [...notees, ...detecterTrous(possedes, e.notes, e.ignores)].sort(parNumero);
}

/**
 * Une note liée à un souhait attend un exemplaire de l'album souhaité, quel que soit son titre.
 * Sinon, elle attend son tome : même numéro, ou même libellé s'il n'a pas de numéro.
 */
function estSatisfaite(
  note: Manquant,
  possedes: AlbumPourManquants[],
  lies: SouhaitPourManquants[],
): boolean {
  if (lies.length > 0) {
    return possedes.some((album) => lies.some((souhait) => souhait.albumId === album.albumId));
  }
  if (estTomeOuvert(note.tome)) return false;

  return possedes.some(
    (album) =>
      album.tome !== null &&
      memeTome(note.tome, album.tome) &&
      !titresDifferents(note.titre, album.titre),
  );
}

/** « 2 et + », « Suite » : on ne sait pas quels tomes sont attendus. */
export function estTomeOuvert(tome: Tome): boolean {
  return tome.numero === null && /(\+|\bsuite)$/.test(normaliser(tome.libelle));
}

/** Même numéro, ou même libellé si `a` n'a pas de numéro. */
export function memeTome(a: Tome, b: Tome): boolean {
  if (a.numero !== null) return a.numero === b.numero;
  return normaliser(a.libelle) === normaliser(b.libelle);
}

/** Un titre absent ne contredit rien. */
function titresDifferents(a: string | null, b: string | null): boolean {
  const gauche = normaliser(a ?? '');
  const droite = normaliser(b ?? '');
  return gauche !== '' && droite !== '' && gauche !== droite;
}

function statutDe(lies: SouhaitPourManquants[]): CaseManquante['statut'] {
  if (lies.some((souhait) => souhait.statut === 'commande')) return 'commande';
  if (lies.some((souhait) => souhait.statut === 'a_acheter')) return 'souhaite';
  return 'manquant';
}

/**
 * Les numéros entre deux tomes possédés, ni notés ni ignorés. Un écart plus large qu'une plage
 * admise n'est pas un trou évident : c'est une année ou un ISBN saisi à la place du tome.
 */
function detecterTrous(
  possedes: AlbumPourManquants[],
  notes: Manquant[],
  ignores: number[],
): CaseManquante[] {
  const numeros = possedes.flatMap((album) => album.tome?.numero ?? []).sort((a, b) => a - b);
  const connus = new Set([...numeros, ...notes.map((note) => note.tome.numero), ...ignores]);

  const trous: CaseManquante[] = [];
  for (const [rang, fin] of numeros.entries()) {
    const debut = numeros[rang - 1] ?? fin;
    if (fin - debut - 1 > TOMES_PAR_PLAGE_MAX) continue;

    for (let numero = debut + 1; numero < fin; numero++) {
      if (connus.has(numero)) continue;
      trous.push({
        manquantId: null,
        tome: lireTome(String(numero)),
        titre: null,
        statut: 'manquant',
        fiabilite: null,
        verifie: null,
        remarque: null,
      });
    }
  }
  return trous;
}

/** Les libellés sans numéro vont à la fin, dans leur ordre de saisie. */
function parNumero(a: CaseManquante, b: CaseManquante): number {
  const rang = (c: CaseManquante) => c.tome.numero ?? Number.MAX_SAFE_INTEGER;
  return rang(a) - rang(b);
}
