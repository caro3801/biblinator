import { ErreurMetier, type Decideur, type Id } from './partage.ts';
import type { Tome } from './tome.ts';

export type Fiabilite = 'sur' | 'probable' | 'a_verifier';

/** Un tome manquant saisi par un membre. */
export interface Manquant {
  manquantId: Id;
  tome: Tome;
  titre: string | null;
  fiabilite: Fiabilite;
  verifie: boolean;
  remarque: string | null;
}

export type EvenementSerie =
  | { type: 'SerieAjoutee' | 'SerieRenommee'; donnees: { nom: string } }
  | { type: 'SuiviActive' | 'SuiviArrete'; donnees: Record<string, never> }
  | { type: 'ManquantNote'; donnees: Manquant }
  | { type: 'ManquantRetire'; donnees: { manquantId: Id } }
  | { type: 'TrouIgnore' | 'TrouRetabli'; donnees: { numero: number } };

export type CommandeSerie =
  | { type: 'Ajouter' | 'Renommer'; nom: string }
  | { type: 'Suivre'; suivie: boolean }
  | { type: 'NoterManquant'; manquant: Manquant }
  | { type: 'RetirerManquant'; manquantId: Id }
  | { type: 'IgnorerTrou' | 'RetablirTrou'; numero: number };

export interface EtatSerie {
  existe: boolean;
  nom: string;
  suivie: boolean;
  manquants: Map<Id, Manquant>;
  ignores: Set<number>;
}

function evoluer(etat: EtatSerie, evt: EvenementSerie): EtatSerie {
  switch (evt.type) {
    case 'SerieAjoutee':
    case 'SerieRenommee':
      return { ...etat, existe: true, nom: evt.donnees.nom };
    case 'SuiviActive':
    case 'SuiviArrete':
      return { ...etat, suivie: evt.type === 'SuiviActive' };
    case 'ManquantNote':
      return {
        ...etat,
        manquants: new Map(etat.manquants).set(evt.donnees.manquantId, evt.donnees),
      };
    case 'ManquantRetire': {
      const manquants = new Map(etat.manquants);
      manquants.delete(evt.donnees.manquantId);
      return { ...etat, manquants };
    }
    case 'TrouIgnore':
      return { ...etat, ignores: new Set(etat.ignores).add(evt.donnees.numero) };
    case 'TrouRetabli': {
      const ignores = new Set(etat.ignores);
      ignores.delete(evt.donnees.numero);
      return { ...etat, ignores };
    }
  }
}

function decider(etat: EtatSerie, cmd: CommandeSerie): EvenementSerie[] {
  if (cmd.type === 'Ajouter') {
    if (etat.existe) throw new ErreurMetier('INTERDIT');
    return [{ type: 'SerieAjoutee', donnees: { nom: lireNom(cmd.nom) } }];
  }
  if (!etat.existe) throw new ErreurMetier('INTROUVABLE');

  switch (cmd.type) {
    case 'Renommer': {
      const nom = lireNom(cmd.nom);
      return nom === etat.nom ? [] : [{ type: 'SerieRenommee', donnees: { nom } }];
    }
    case 'Suivre':
      if (cmd.suivie === etat.suivie) return [];
      return [{ type: cmd.suivie ? 'SuiviActive' : 'SuiviArrete', donnees: {} }];
    case 'NoterManquant': {
      const manquant = lireManquant(cmd.manquant);
      const ancien = etat.manquants.get(manquant.manquantId);
      if (ancien && identiques(ancien, manquant)) return [];
      return [{ type: 'ManquantNote', donnees: manquant }];
    }
    case 'RetirerManquant': {
      const { manquantId } = cmd;
      if (!etat.manquants.has(manquantId)) throw new ErreurMetier('INTROUVABLE');
      return [{ type: 'ManquantRetire', donnees: { manquantId } }];
    }
    case 'IgnorerTrou':
    case 'RetablirTrou': {
      const { numero } = cmd;
      const ignorer = cmd.type === 'IgnorerTrou';
      if (etat.ignores.has(numero) === ignorer) return [];
      return [{ type: ignorer ? 'TrouIgnore' : 'TrouRetabli', donnees: { numero } }];
    }
  }
}

function lireNom(saisie: string): string {
  const nom = saisie.trim();
  if (!nom) throw new ErreurMetier('NOM_VIDE');
  return nom;
}

/** Champ par champ : l'événement ne garde rien d'autre de ce que l'appelant a transmis. */
function lireManquant(saisie: Manquant): Manquant {
  const { manquantId, tome, titre, fiabilite, verifie, remarque } = saisie;
  const libelle = tome.libelle.trim();
  if (!libelle) throw new ErreurMetier('TOME_REQUIS');
  return {
    manquantId,
    tome: { libelle, numero: tome.numero },
    titre,
    fiabilite,
    verifie,
    remarque,
  };
}

function identiques(a: Manquant, b: Manquant): boolean {
  return (
    a.tome.libelle === b.tome.libelle &&
    a.tome.numero === b.tome.numero &&
    a.titre === b.titre &&
    a.fiabilite === b.fiabilite &&
    a.verifie === b.verifie &&
    a.remarque === b.remarque
  );
}

export const serie: Decideur<EtatSerie, CommandeSerie, EvenementSerie> = {
  initial: { existe: false, nom: '', suivie: false, manquants: new Map(), ignores: new Set() },
  evoluer,
  decider,
};
