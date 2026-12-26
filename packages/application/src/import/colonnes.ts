import { ErreurMetier, normaliser } from '@bedenator/domain';
import type { Csv } from './ports.ts';

interface LigneCsv {
  /** Numéro dans le tableur : l'en-tête est la ligne 1. */
  numero: number;
  /** La cellule telle quelle ; vide si la colonne est absente. */
  cellule(colonne: string): string;
}

/**
 * Les lignes du fichier, colonnes retrouvées sans tenir compte des accents ni des majuscules.
 * Une ligne est vide, donc ignorée, si aucune des colonnes `saisies` n'est remplie.
 */
export function lireLignes(csv: Csv, obligatoires: string[], saisies: string[]): LigneCsv[] {
  const noms = new Map(csv.colonnes.map((nom) => [normaliser(nom), nom]));
  for (const colonne of obligatoires) {
    if (!noms.has(normaliser(colonne))) {
      throw new ErreurMetier('IMPORT_INVALIDE', {
        message: `La colonne « ${colonne} » est introuvable.`,
      });
    }
  }

  return csv.lignes.flatMap((valeurs, rang) => {
    const cellule = (colonne: string) => {
      const nom = noms.get(normaliser(colonne));
      return nom === undefined ? '' : (valeurs[nom] ?? '');
    };
    return saisies.some((colonne) => cellule(colonne).trim()) ? [{ numero: rang + 2, cellule }] : [];
  });
}

/** Case à cocher d'un tableur. Vide vaut non ; `null` si la valeur n'est pas comprise. */
export function lireOuiNon(texte: string): boolean | null {
  const valeur = normaliser(texte);
  if (['vrai', 'true', 'oui', 'x', '1'].includes(valeur)) return true;
  if (['', 'faux', 'false', 'non', '0'].includes(valeur)) return false;
  return null;
}
