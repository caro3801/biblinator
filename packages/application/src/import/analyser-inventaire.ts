import type { LigneAnalysee } from '@bedenator/contracts';
import { developperPlage, ErreurMetier, lireTome, normaliser } from '@bedenator/domain';
import { separerAuteurs } from './auteurs.ts';
import { lireLignes, lireOuiNon } from './colonnes.ts';
import type { Csv } from './ports.ts';

const SERIE = 'Série / Titre';
const SAISIES = [
  SERIE,
  'Tome',
  'Titre du tome',
  'Auteurs',
  'Éditeur',
  'Emplacement',
  'Remarque',
  'Propriétaire',
  'Propriétaires',
];

/** Une ligne analysée par exemplaire : une plage « 1-10 » en donne dix. */
export function analyserInventaire(csv: Csv): LigneAnalysee[] {
  // « Dédicace » ne compte pas : une case décochée ne fait pas une ligne
  const lignes = lireLignes(csv, [SERIE], SAISIES).flatMap(({ numero, cellule }) => {
    const texte = (colonne: string) => cellule(colonne).trim() || null;
    const nom = texte(SERIE);
    const titreDuTome = texte('Titre du tome');
    const saisie = texte('Tome');
    const tome = saisie === null ? null : lireTome(saisie);
    const dedicace = lireOuiNon(cellule('Dédicace'));
    const remarque = cellule('Remarque');

    const commune: LigneAnalysee = {
      cle: `inv:${numero}`,
      ligne: numero,
      etat: 'ok',
      message: null,
      album: {
        // sans tome, c'est un album hors série : le nom devient son titre
        serie: tome ? nom : null,
        tome,
        titre: tome ? titreDuTome : [nom, titreDuTome].filter(Boolean).join(' : ') || null,
        auteurs: separerAuteurs(cellule('Auteurs')),
        editeur: texte('Éditeur'),
      },
      emplacement: texte('Emplacement'),
      proprietaires: `${cellule('Propriétaire')};${cellule('Propriétaires')}`
        .split(/[,;]/)
        .map((proprietaire) => proprietaire.trim())
        .filter(Boolean),
      dedicace: dedicace === true,
      remarque: remarque.trim() ? remarque : null,
    };
    const erreur = (message: string): LigneAnalysee => ({ ...commune, etat: 'erreur', message });

    if (nom === null) return [erreur('La série ou le titre manque.')];
    if (dedicace === null) {
      const valeur = cellule('Dédicace').trim();
      return [erreur(`Dédicace « ${valeur} » non comprise : écrire oui ou non.`)];
    }

    let plage: number[] | null;
    try {
      plage = saisie === null ? null : developperPlage(saisie);
    } catch (cause) {
      if (!(cause instanceof ErreurMetier)) throw cause;
      return [erreur(`La plage de tomes « ${saisie} » n’est pas valide.`)];
    }
    if (!plage) return [commune];

    return plage.map((rang) => ({
      ...commune,
      cle: `${commune.cle}:${rang}`,
      album: { ...commune.album, tome: lireTome(String(rang)) },
    }));
  });

  return signalerDoublons(lignes);
}

/** Le deuxième exemplaire d'un même album (série, tome et titre) est signalé, pas écarté. */
function signalerDoublons(lignes: LigneAnalysee[]): LigneAnalysee[] {
  const premieres = new Map<string, number>();

  return lignes.map((ligne) => {
    if (ligne.etat === 'erreur') return ligne;

    const { serie, tome, titre } = ligne.album;
    const cle = JSON.stringify(
      [serie, tome?.libelle, titre].map((partie) => normaliser(partie ?? '')),
    );
    const premiere = premieres.get(cle);
    if (premiere === undefined) {
      premieres.set(cle, ligne.ligne);
      return ligne;
    }
    const message = `Même album qu’à la ligne ${premiere} : un exemplaire de plus.`;
    return { ...ligne, etat: 'doublon', message };
  });
}
