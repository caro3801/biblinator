import type { ManquantAnalyse } from '@bedenator/contracts';
import {
  developperPlage,
  ErreurMetier,
  lireTome,
  normaliser,
  type Fiabilite,
} from '@bedenator/domain';
import { lireLignes, lireOuiNon } from './colonnes.ts';
import type { Csv } from './ports.ts';

const SERIE = 'Série';
const TOMES = 'Tome(s) manquant(s)';

const FIABILITES = new Map<string, Fiabilite>([
  ['sur', 'sur'],
  ['probable', 'probable'],
  ['a verifier', 'a_verifier'],
  ['', 'a_verifier'],
]);

/** Une ligne analysée par ligne du fichier, avec un manquant par tome d'une plage fermée. */
export function analyserManquants(csv: Csv): ManquantAnalyse[] {
  // « Vérifié » ne compte pas : une case décochée ne fait pas une ligne
  const saisies = [SERIE, TOMES, 'Titre', 'Fiabilité', 'Remarque'];

  return lireLignes(csv, [SERIE, TOMES], saisies).map(({ numero, cellule }) => {
    const serie = cellule(SERIE).trim();
    const commune = {
      cle: `manq:${numero}`,
      ligne: numero,
      serie,
      semblecommande: sembleCommande(cellule('Remarque')),
    };
    const erreur = (message: string): ManquantAnalyse => ({
      ...commune,
      etat: 'erreur',
      manquants: [],
      message,
    });

    const libelle = cellule(TOMES).trim();
    if (!serie) return erreur('La série manque.');
    if (!libelle) return erreur('Le tome manquant n’est pas indiqué.');
    const verifie = lireOuiNon(cellule('Vérifié'));
    if (verifie === null) {
      const valeur = cellule('Vérifié').trim();
      return erreur(`Vérifié « ${valeur} » non compris : écrire oui ou non.`);
    }

    let plage: number[] | null;
    try {
      plage = developperPlage(libelle);
    } catch (cause) {
      if (!(cause instanceof ErreurMetier)) throw cause;
      return erreur(`La plage de tomes « ${libelle} » n’est pas valide.`);
    }

    const saisie = cellule('Fiabilité').trim();
    const fiabilite = FIABILITES.get(normaliser(saisie));
    const titre = cellule('Titre').trim();
    // le titre commun d'une plage n'est celui d'aucun tome
    const titreCommun = plage && plage.length > 1 ? titre : '';
    const notes = [titreCommun, cellule('Remarque'), fiabilite ? '' : `Fiabilité : ${saisie}`];
    const remarque = notes.filter((note) => note.trim()).join('\n') || null;

    return {
      ...commune,
      etat: 'ok',
      manquants: (plage?.map(String) ?? [libelle]).map((tome) => ({
        tome: lireTome(tome),
        titre: titreCommun ? null : titre || null,
        fiabilite: fiabilite ?? 'a_verifier',
        verifie,
        remarque,
      })),
      message: fiabilite
        ? null
        : `Fiabilité « ${saisie} » non reconnue : notée « à vérifier » et gardée en remarque.`,
    };
  });
}

/** « Commandé, pas encore reçu », mais ni « à commander » ni « pas commandé ». */
function sembleCommande(remarque: string): boolean {
  const texte = normaliser(remarque);
  return /\bcommandee?s?\b/.test(texte) && !/\b(pas|non|jamais) (encore )?commandee?s?\b/.test(texte);
}
