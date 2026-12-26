import {
  album,
  bibliotheque,
  ErreurMetier,
  exemplaire,
  serie,
  souhait,
  type Decideur,
  type Id,
} from '@bedenator/domain';
import type { EventStore, GenerateurIdentifiants } from '../ports.ts';

/** Un agrégat chargé : chaque commande enregistre ses événements et met l'état à jour. */
export interface Agregat<Etat, Commande, Evenement> {
  readonly id: Id;
  readonly etat: Etat;
  /** Ceux du journal au chargement, sans les ajouts faits depuis. */
  readonly passes: readonly Evenement[];
  /** Refuse si l'agrégat a changé depuis la version que la personne avait à l'écran. */
  verifierVersion(affichee: number): void;
  executer(commande: Commande): Promise<void>;
}

/** Les agrégats d'une bibliothèque, dans une écriture. */
export function creerAgregats(evenements: EventStore, ids: GenerateurIdentifiants) {
  const depot = <Etat, Commande, Evenement extends { type: string; donnees: unknown }>(
    nom: string,
    decideur: Decideur<Etat, Commande, Evenement>,
  ) => {
    function ouvrir(id: Id, passes: Evenement[]): Agregat<Etat, Commande, Evenement> {
      let version = passes.length;
      let etat = passes.reduce(decideur.evoluer, decideur.initial);
      return {
        id,
        passes,
        get etat() {
          return etat;
        },
        verifierVersion(affichee) {
          if (affichee !== version) throw new ErreurMetier('CONFLIT_VERSION');
        },
        async executer(commande) {
          const ajouts = decideur.decider(etat, commande);
          await evenements.ajouter(`${nom}-${id}`, version, ajouts);
          version += ajouts.length;
          etat = ajouts.reduce(decideur.evoluer, etat);
        },
      };
    }

    /** Refuse un agrégat inconnu, ou d'une autre bibliothèque. */
    async function trouver(id: Id) {
      const passes = await evenements.charger(`${nom}-${id}`);
      if (passes.length === 0) throw new ErreurMetier('INTROUVABLE');
      return ouvrir(id, passes as unknown as Evenement[]);
    }

    return {
      nouveau: () => ouvrir(ids.nouveau(), []),
      trouver,
      async trouverCible(cible: { id: Id; version: number }) {
        const agregat = await trouver(cible.id);
        agregat.verifierVersion(cible.version);
        return agregat;
      },
    };
  };

  return {
    album: depot('album', album),
    bibliotheque: depot('bibliotheque', bibliotheque),
    exemplaire: depot('exemplaire', exemplaire),
    serie: depot('serie', serie),
    souhait: depot('souhait', souhait),
  };
}

export type Agregats = ReturnType<typeof creerAgregats>;
