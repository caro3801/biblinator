import {
  album,
  bibliotheque,
  exemplaire,
  normaliser,
  serie,
  sontSemblables,
  souhait,
  type Decideur,
  type EvenementBibliotheque,
  type EvenementExemplaire,
  type EvenementSerie,
  type EvenementSouhait,
  type Id,
  type Role,
} from '@bedenator/domain';
import type {
  EvenementEnregistre,
  OperationLue,
  SerieLue,
  SouhaitLu,
  Vues,
} from '../ports.ts';
import type { Journal } from './journal.ts';

const AGREGATS_DE_COLLECTION = ['serie', 'album', 'exemplaire', 'souhait'];

/** Recalcule chaque réponse depuis le journal : assez rapide pour des tests, et jamais périmé. */
export function creerVuesMemoire({ evenements, operations }: Journal): Vues {
  /** Les agrégats d'une bibliothèque, triés par identifiant. */
  function agregats<Etat, Evenement>(
    bibliothequeId: Id,
    nom: string,
    { initial, evoluer }: Pick<Decideur<Etat, never, Evenement>, 'initial' | 'evoluer'>,
  ): { id: Id; version: number; etat: Etat; evenements: Evenement[] }[] {
    const siens = evenements.filter(
      (evt) => evt.bibliothequeId === bibliothequeId && agregat(evt) === nom,
    );
    return [...Map.groupBy(siens, ({ flux }) => flux)]
      .map(([flux, passes]) => {
        const metier = passes as unknown as Evenement[];
        return {
          id: flux.slice(nom.length + 1),
          version: passes.length,
          etat: metier.reduce(evoluer, initial),
          evenements: metier,
        };
      })
      .sort(parId);
  }

  const series = (b: Id) => agregats<typeof serie.initial, EvenementSerie>(b, 'serie', serie);

  function souhaits(b: Id): SouhaitLu[] {
    return agregats<typeof souhait.initial, EvenementSouhait>(b, 'souhait', souhait).flatMap(
      ({ id, version, etat, evenements: [ajout, ...suite] }) => {
        if (ajout?.type !== 'SouhaitAjoute' || etat.statut === 'inexistant') return [];
        const recu = suite.some(({ type }) => type === 'SouhaitRecu');
        const statut = etat.statut === 'clos' ? (recu ? 'recu' : 'abandonne') : etat.statut;
        return [{ id, version, ...ajout.donnees, statut }];
      },
    );
  }

  return {
    async bibliotheque(b) {
      const [lue] = agregats<typeof bibliotheque.initial, EvenementBibliotheque>(
        b,
        'bibliotheque',
        bibliotheque,
      );
      const membres = new Map<Id, Role | 'ancien'>();
      const emplacements = new Map<Id, { id: Id; nom: string; retire: boolean }>();
      for (const { type, donnees } of lue?.evenements ?? []) {
        if (type === 'MembreArrive') membres.set(donnees.compteId, 'ancien');
        if (type === 'EmplacementAjoute' || type === 'EmplacementRenomme') {
          const { emplacementId: id, nom } = donnees;
          emplacements.set(id, { id, nom, retire: !lue?.etat.emplacements.has(id) });
        }
      }
      for (const [compteId, role] of lue?.etat.roles ?? []) membres.set(compteId, role);

      return {
        version: lue?.version ?? 0,
        membres: [...membres]
          .map(([id, role]) => ({ id, role }))
          .sort(parId)
          .map(({ id, role }) => ({ compteId: id, role })),
        invitations: [...(lue?.etat.invitations ?? [])]
          .map(([id, invitation]) => ({ id, invitation }))
          .sort(parId)
          .map(({ id, invitation }) => ({ invitationId: id, ...invitation })),
        emplacements: [...emplacements.values()].sort(parId),
      };
    },

    async series(b) {
      return series(b).map(({ id, version, etat, evenements }) => {
        const manquants = new Map<Id, SerieLue['manquants'][number]>();
        for (const { type, donnees } of evenements) {
          if (type !== 'ManquantNote') continue;
          const { manquantId } = donnees;
          manquants.set(manquantId, { ...donnees, retire: !etat.manquants.has(manquantId) });
        }
        return {
          id,
          version,
          nom: etat.nom,
          suivie: etat.suivie,
          manquants: [...manquants.values()].sort((m, n) => comparer(m.manquantId, n.manquantId)),
          ignores: [...etat.ignores].sort((m, n) => m - n),
        };
      });
    },

    async albums(b) {
      return agregats(b, 'album', album).flatMap(({ id, version, etat: { fiche } }) =>
        fiche ? [{ id, version, ...fiche }] : [],
      );
    },

    async exemplaires(b) {
      return agregats<typeof exemplaire.initial, EvenementExemplaire>(
        b,
        'exemplaire',
        exemplaire,
      ).flatMap(({ id, version, etat, evenements: [ajout] }) => {
        if (ajout?.type !== 'ExemplaireAjoute') return [];
        const { retire, proprietaires, emplacementId, dedicace, remarque } = etat;
        const { albumId } = ajout.donnees;
        return [
          { id, version, albumId, retire, proprietaires, emplacementId, dedicace, remarque },
        ];
      });
    },

    async souhaits(b) {
      return souhaits(b);
    },

    async historique(b, { avantPosition = Infinity, nombre }) {
      const siens = evenements.filter((evt) => evt.bibliothequeId === b);
      const lues: OperationLue[] = [];
      for (const [id, faits] of [...Map.groupBy(siens, (evt) => evt.operationId)].reverse()) {
        const operation = operations.get(id);
        if (!operation || faits[0]!.position >= avantPosition) continue;
        const { auteurId, type, date, resume } = operation;
        lues.push({ id, auteurId, type, date, resume: resume?.texte ?? null, evenements: faits });
      }
      return lues.slice(0, nombre);
    },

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
      const ouvert = souhaits(b).find(
        (lu) => lu.albumId === albumId && lu.statut !== 'recu' && lu.statut !== 'abandonne',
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

const comparer = (a: Id, b: Id): number => (a < b ? -1 : a > b ? 1 : 0);
const parId = (a: { id: Id }, b: { id: Id }): number => comparer(a.id, b.id);
