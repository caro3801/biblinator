import {
  album,
  exemplaire,
  normaliser,
  serie,
  sontSemblables,
  souhait,
  type Decideur,
  type Id,
} from '@bedenator/domain';
import type { EvenementEnregistre, Vues } from '../ports.ts';
import type { Journal } from './journal.ts';

const AGREGATS_DE_COLLECTION = ['serie', 'album', 'exemplaire', 'souhait'];

/** Recalcule chaque réponse depuis le journal : assez rapide pour des tests, et jamais périmé. */
export function creerVuesMemoire({ evenements, operations }: Journal): Vues {
  /** Les agrégats d'une bibliothèque, du plus ancien au plus récent. */
  function agregats<Etat, Evenement>(
    bibliothequeId: Id,
    nom: string,
    { initial, evoluer }: Pick<Decideur<Etat, never, Evenement>, 'initial' | 'evoluer'>,
  ): { id: Id; version: number; etat: Etat }[] {
    const parFlux = new Map<string, { id: Id; version: number; etat: Etat }>();
    for (const evt of evenements) {
      if (evt.bibliothequeId !== bibliothequeId || agregat(evt) !== nom) continue;
      const etat = parFlux.get(evt.flux)?.etat ?? initial;
      parFlux.set(evt.flux, {
        id: evt.flux.slice(nom.length + 1),
        version: evt.version,
        etat: evoluer(etat, evt as unknown as Evenement),
      });
    }
    return [...parFlux.values()];
  }

  const series = (b: Id) => agregats(b, 'serie', serie);

  return {
    async serieParNom(b, nom) {
      const cherche = normaliser(nom);
      const trouvee = series(b).find(({ etat }) => normaliser(etat.nom) === cherche);
      return trouvee ? { id: trouvee.id, version: trouvee.version } : null;
    },

    async albumsSemblables(b, cle) {
      const nomsDesSeries = new Map(series(b).map(({ id, etat }) => [id, etat.nom]));
      return agregats(b, 'album', album).flatMap(
        ({ id, version, etat: { fiche } }) => {
          if (!fiche) return [];
          const { isbn, serieId, tome, titre } = fiche;
          const nomDeSerie = serieId === null ? null : (nomsDesSeries.get(serieId) ?? null);
          return sontSemblables({ isbn, serie: nomDeSerie, tome, titre }, cle)
            ? [{ id, version, titre }]
            : [];
        },
      );
    },

    async souhaitOuvert(b, albumId) {
      const souhaites = new Set(
        evenements
          .filter((evt) => evt.type === 'SouhaitAjoute')
          .filter((evt) => (evt.donnees as { albumId: Id }).albumId === albumId)
          .map((evt) => evt.flux),
      );
      const ouvert = agregats(b, 'souhait', souhait).find(
        ({ id, etat }) => etat.statut !== 'clos' && souhaites.has(`souhait-${id}`),
      );
      return ouvert ? { id: ouvert.id, version: ouvert.version } : null;
    },

    async exemplairesActifs(b, emplacementId) {
      return agregats(b, 'exemplaire', exemplaire).filter(
        ({ etat }) => !etat.retire && etat.emplacementId === emplacementId,
      ).length;
    },

    async bibliothequeVide(b) {
      return !evenements.some(
        (evt) => evt.bibliothequeId === b && AGREGATS_DE_COLLECTION.includes(agregat(evt)),
      );
    },

    async importParEmpreinte(b, empreinte) {
      const dernier = [...operations.values()].findLast(
        ({ bibliothequeId, type, resume }) =>
          bibliothequeId === b && type === 'import' && resume?.empreinte === empreinte,
      );
      return dernier?.date ?? null;
    },
  };
}

function agregat({ flux }: EvenementEnregistre): string {
  return flux.slice(0, flux.indexOf('-'));
}
