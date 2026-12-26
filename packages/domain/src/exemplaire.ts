import { ErreurMetier, type Decideur, type Id } from './partage.ts';

export interface Dedicace {
  auteur: string | null;
  /** AAAA-MM-JJ, AAAA-MM ou AAAA. */
  date: string | null;
  lieu: string | null;
}

export type EvenementExemplaire =
  | {
      type: 'ExemplaireAjoute';
      donnees: {
        albumId: Id;
        proprietaires: Id[];
        emplacementId: Id | null;
        dedicace: Dedicace | null;
        remarque: string | null;
      };
    }
  | { type: 'ProprietairesDefinis'; donnees: { proprietaires: Id[] } }
  | { type: 'ExemplaireDeplace'; donnees: { emplacementId: Id | null } }
  | { type: 'DedicaceNotee'; donnees: Dedicace }
  | { type: 'DedicaceRetiree'; donnees: Record<string, never> }
  | { type: 'RemarqueModifiee'; donnees: { remarque: string | null } }
  | { type: 'ExemplaireRetire'; donnees: Record<string, never> }
  | { type: 'ExemplaireRetabli'; donnees: { emplacementId: Id | null } };

/** Un champ absent reste tel quel ; `null` l'efface. */
export interface Modification {
  proprietaires?: Id[];
  emplacementId?: Id | null;
  dedicace?: Dedicace | null;
  remarque?: string | null;
}

export type CommandeExemplaire =
  | {
      type: 'Ajouter';
      albumId: Id;
      proprietaires: Id[];
      emplacementId: Id | null;
      dedicace: Dedicace | null;
      remarque: string | null;
      membresActuels: Id[];
    }
  | { type: 'Modifier'; modification: Modification; membresActuels: Id[] }
  | { type: 'Retirer' }
  | { type: 'Retablir'; emplacementId: Id | null };

export interface EtatExemplaire {
  existe: boolean;
  retire: boolean;
  proprietaires: Id[];
  emplacementId: Id | null;
  dedicace: Dedicace | null;
  remarque: string | null;
}

function evoluer(etat: EtatExemplaire, evt: EvenementExemplaire): EtatExemplaire {
  switch (evt.type) {
    case 'ExemplaireAjoute': {
      const { proprietaires, emplacementId, dedicace, remarque } = evt.donnees;
      return { existe: true, retire: false, proprietaires, emplacementId, dedicace, remarque };
    }
    case 'ProprietairesDefinis':
      return { ...etat, proprietaires: evt.donnees.proprietaires };
    case 'ExemplaireDeplace':
      return { ...etat, emplacementId: evt.donnees.emplacementId };
    case 'DedicaceNotee':
      return { ...etat, dedicace: evt.donnees };
    case 'DedicaceRetiree':
      return { ...etat, dedicace: null };
    case 'RemarqueModifiee':
      return { ...etat, remarque: evt.donnees.remarque };
    case 'ExemplaireRetire':
      return { ...etat, retire: true };
    case 'ExemplaireRetabli':
      return { ...etat, retire: false, emplacementId: evt.donnees.emplacementId };
  }
}

function decider(etat: EtatExemplaire, cmd: CommandeExemplaire): EvenementExemplaire[] {
  if (cmd.type === 'Ajouter') {
    if (etat.existe) throw new ErreurMetier('INTERDIT');
    const { albumId, emplacementId } = cmd;
    const proprietaires = lireProprietaires(cmd.proprietaires, cmd.membresActuels);
    const dedicace = cmd.dedicace && lireDedicace(cmd.dedicace);
    const remarque = lireTexte(cmd.remarque);
    return [
      {
        type: 'ExemplaireAjoute',
        donnees: { albumId, proprietaires, emplacementId, dedicace, remarque },
      },
    ];
  }
  if (!etat.existe) throw new ErreurMetier('INTROUVABLE');

  switch (cmd.type) {
    case 'Modifier':
      if (etat.retire) throw new ErreurMetier('DEJA_RETIRE');
      return modifier(etat, cmd.modification, cmd.membresActuels);
    case 'Retirer':
      if (etat.retire) throw new ErreurMetier('DEJA_RETIRE');
      return [{ type: 'ExemplaireRetire', donnees: {} }];
    case 'Retablir':
      if (!etat.retire) throw new ErreurMetier('PAS_RETIRE');
      return [{ type: 'ExemplaireRetabli', donnees: { emplacementId: cmd.emplacementId } }];
  }
}

/** Un événement par champ qui change réellement. */
function modifier(
  etat: EtatExemplaire,
  modification: Modification,
  membresActuels: Id[],
): EvenementExemplaire[] {
  const { emplacementId, dedicace, remarque } = modification;
  const evenements: EvenementExemplaire[] = [];

  if (modification.proprietaires !== undefined) {
    // ceux déjà inscrits peuvent le rester, même s'ils ne sont plus membres
    const proprietaires = lireProprietaires(modification.proprietaires, [
      ...membresActuels,
      ...etat.proprietaires,
    ]);
    if (!memesProprietaires(etat.proprietaires, proprietaires)) {
      evenements.push({ type: 'ProprietairesDefinis', donnees: { proprietaires } });
    }
  }

  if (emplacementId !== undefined && emplacementId !== etat.emplacementId) {
    evenements.push({ type: 'ExemplaireDeplace', donnees: { emplacementId } });
  }

  if (dedicace !== undefined) {
    const nouvelle = dedicace && lireDedicace(dedicace);
    if (!memeDedicace(etat.dedicace, nouvelle)) {
      evenements.push(
        nouvelle
          ? { type: 'DedicaceNotee', donnees: nouvelle }
          : { type: 'DedicaceRetiree', donnees: {} },
      );
    }
  }

  if (remarque !== undefined && lireTexte(remarque) !== etat.remarque) {
    evenements.push({ type: 'RemarqueModifiee', donnees: { remarque: lireTexte(remarque) } });
  }

  return evenements;
}

/** Sans doublons ; refuse quiconque n'est pas dans `admis`. */
function lireProprietaires(saisie: Id[], admis: Id[]): Id[] {
  const proprietaires = [...new Set(saisie)];
  if (proprietaires.some((id) => !admis.includes(id))) {
    throw new ErreurMetier('PROPRIETAIRE_INVALIDE');
  }
  return proprietaires;
}

/** Compare des listes sans doublons comme des ensembles. */
function memesProprietaires(a: Id[], b: Id[]): boolean {
  return a.length === b.length && a.every((id) => b.includes(id));
}

function lireTexte(saisie: string | null): string | null {
  return saisie?.trim() || null;
}

function lireDedicace(saisie: Dedicace): Dedicace {
  const date = lireTexte(saisie.date);
  if (date !== null && !dateReelle(date)) throw new ErreurMetier('DATE_INVALIDE', { date });
  return { auteur: lireTexte(saisie.auteur), date, lieu: lireTexte(saisie.lieu) };
}

function dateReelle(date: string): boolean {
  if (!/^\d{4}(-\d{2}(-\d{2})?)?$/.test(date)) return false;
  // une date partielle est complétée au premier mois, au premier jour
  const complete = `${date}-01-01`.slice(0, 10);
  const instant = new Date(`${complete}T00:00:00Z`);
  // le 30 février est reporté en mars : l'aller-retour le trahit
  return !Number.isNaN(instant.getTime()) && instant.toISOString().startsWith(complete);
}

function memeDedicace(a: Dedicace | null, b: Dedicace | null): boolean {
  if (!a || !b) return a === b;
  return a.auteur === b.auteur && a.date === b.date && a.lieu === b.lieu;
}

export const exemplaire: Decideur<EtatExemplaire, CommandeExemplaire, EvenementExemplaire> = {
  initial: {
    existe: false,
    retire: false,
    proprietaires: [],
    emplacementId: null,
    dedicace: null,
    remarque: null,
  },
  evoluer,
  decider,
};
