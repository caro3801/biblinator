import { ErreurMetier } from './partage.ts';
import { normaliser } from './texte.ts';

export interface Tome {
  libelle: string;
  numero: number | null;
}

export const TOMES_PAR_PLAGE_MAX = 200;

export function lireTome(libelle: string): Tome {
  const texte = libelle.trim();
  // « 3.0 » : un tableur ajoute parfois une décimale nulle
  const entier = /^(\d+)(?:[.,]0+)?$/.exec(texte);
  if (!entier) return { libelle: texte, numero: null };

  const numero = Number(entier[1]);
  // au-delà, le nombre serait arrondi
  if (numero > Number.MAX_SAFE_INTEGER) return { libelle: texte, numero: null };
  return { libelle: String(numero), numero };
}

// normaliser() transforme « à » en « a »
const lireBornes = (libelle: string) => /^(\d+) ?[a–-] ?(\d+)$/.exec(normaliser(libelle));

/** Vrai aussi pour une plage que `developperPlage` refuse. */
export const estPlage = (libelle: string): boolean => lireBornes(libelle) !== null;

/** Les numéros d'une plage fermée (« 5 à 8 », « 5-6 »), ou `null` si ce n'en est pas une. */
export function developperPlage(libelle: string): number[] | null {
  const bornes = lireBornes(libelle);
  if (!bornes) return null;

  const debut = Number(bornes[1]);
  const fin = Number(bornes[2]);
  const nombre = fin - debut + 1;
  if (nombre < 1 || nombre > TOMES_PAR_PLAGE_MAX) {
    throw new ErreurMetier('IMPORT_INVALIDE', { libelle });
  }
  return Array.from({ length: nombre }, (_, rang) => debut + rang);
}
