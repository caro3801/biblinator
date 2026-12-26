import type { Csv, FormatCsv } from '@bedenator/application';
import { ErreurMetier } from '@bedenator/domain';

const OCTETS_MAX = 5 * 1024 * 1024;

/** CSV d'un tableur : UTF-8 avec ou sans BOM, virgule ou point-virgule. */
export const lireCsv: FormatCsv['lire'] = (contenu): Csv => {
  if (contenu.byteLength > OCTETS_MAX) throw refus('Le fichier dépasse 5 Mo.');

  const texte = decoder(contenu);
  const [colonnes = [], ...reste] = decouper(texte, separateurDe(texte));
  const noms = colonnes.map((colonne) => colonne.trim());

  return {
    colonnes: noms,
    lignes: reste.map((cellules) =>
      Object.fromEntries(noms.map((nom, rang) => [nom, cellules[rang] ?? ''])),
    ),
  };
};

function refus(message: string): ErreurMetier {
  return new ErreurMetier('IMPORT_INVALIDE', { message });
}

/** Refuse un autre encodage plutôt que d'abîmer les accents. Le BOM est retiré. */
function decoder(contenu: Uint8Array): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(contenu);
  } catch {
    throw refus('Le fichier n’est pas en UTF-8.');
  }
}

/** Celui qui revient le plus dans l'en-tête, hors guillemets. */
function separateurDe(texte: string): string {
  const entete = texte.replace(/"[^"]*"/g, '').split(/[\r\n]/, 1)[0] ?? '';
  return entete.split(';').length > entete.split(',').length ? ';' : ',';
}

/** Les cellules de chaque ligne, selon la RFC 4180. */
function decouper(texte: string, separateur: string): string[][] {
  const lignes: string[][] = [];
  let ligne: string[] = [];
  let cellule = '';
  let entreGuillemets = false;

  const finirCellule = () => {
    ligne.push(cellule);
    cellule = '';
  };
  const finirLigne = () => {
    finirCellule();
    lignes.push(ligne);
    ligne = [];
  };

  for (let i = 0; i < texte.length; i++) {
    const caractere = texte[i];
    if (entreGuillemets) {
      if (caractere !== '"') cellule += caractere;
      else if (texte[i + 1] === '"') cellule += texte[++i];
      else entreGuillemets = false;
    } else if (caractere === '"' && cellule === '') {
      entreGuillemets = true;
    } else if (caractere === separateur) {
      finirCellule();
    } else if (caractere === '\n' || caractere === '\r') {
      if (caractere === '\r' && texte[i + 1] === '\n') i++;
      finirLigne();
    } else {
      cellule += caractere;
    }
  }
  if (entreGuillemets) throw refus('Un guillemet n’est pas refermé.');
  // la dernière ligne n'a pas toujours de fin de ligne
  if (cellule !== '' || ligne.length > 0) finirLigne();

  return lignes;
}
