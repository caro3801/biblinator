import { describe, it } from 'vitest';
import {
  exemplaire,
  type Dedicace,
  type EvenementExemplaire,
  type Modification,
} from './exemplaire.ts';
import { scenarios } from './test/scenario.ts';

const etantDonne = scenarios(exemplaire);

const dedicace = (champs: Partial<Dedicace> = {}): Dedicace => ({
  auteur: 'Bourgeon',
  date: '2025-01-25',
  lieu: 'Angoulême',
  ...champs,
});

type Ajout = Extract<EvenementExemplaire, { type: 'ExemplaireAjoute' }>['donnees'];
const donnees = (champs: Partial<Ajout> = {}): Ajout => ({
  albumId: 'album',
  proprietaires: ['ana'],
  emplacementId: 'salon',
  dedicace: null,
  remarque: null,
  ...champs,
});
const ajoute = (champs: Partial<Ajout> = {}): EvenementExemplaire => ({
  type: 'ExemplaireAjoute',
  donnees: donnees(champs),
});
const definis = (...proprietaires: string[]): EvenementExemplaire => ({
  type: 'ProprietairesDefinis',
  donnees: { proprietaires },
});
const deplace = (emplacementId: string | null): EvenementExemplaire => ({
  type: 'ExemplaireDeplace',
  donnees: { emplacementId },
});
const notee = (champs: Partial<Dedicace> = {}): EvenementExemplaire => ({
  type: 'DedicaceNotee',
  donnees: dedicace(champs),
});
const sansDedicace: EvenementExemplaire = { type: 'DedicaceRetiree', donnees: {} };
const remarque = (texte: string | null): EvenementExemplaire => ({
  type: 'RemarqueModifiee',
  donnees: { remarque: texte },
});
const retire: EvenementExemplaire = { type: 'ExemplaireRetire', donnees: {} };
const retabli = (emplacementId: string | null): EvenementExemplaire => ({
  type: 'ExemplaireRetabli',
  donnees: { emplacementId },
});

const ajouter = (champs: Partial<Ajout> = {}, membresActuels = ['ana', 'bob']) => ({
  type: 'Ajouter' as const,
  ...donnees(champs),
  membresActuels,
});
const modifier = (modification: Modification, membresActuels = ['ana', 'bob']) => ({
  type: 'Modifier' as const,
  modification,
  membresActuels,
});
const retirer = { type: 'Retirer' as const };
const retablir = (emplacementId: string | null) => ({
  type: 'Retablir' as const,
  emplacementId,
});

describe('Ajouter', () => {
  it('ajoute un exemplaire', () => {
    etantDonne([]).quand(ajouter()).alors([ajoute()]);
  });

  it('accepte un exemplaire sans propriétaire ni emplacement', () => {
    const champs = { proprietaires: [], emplacementId: null };
    etantDonne([]).quand(ajouter(champs)).alors([ajoute(champs)]);
  });

  it('nettoie les saisies', () => {
    etantDonne([])
      .quand(
        ajouter({
          proprietaires: ['ana', 'ana'],
          dedicace: dedicace({ auteur: ' ', date: '', lieu: ' Angoulême ' }),
          remarque: '  ',
        }),
      )
      .alors([ajoute({ dedicace: dedicace({ auteur: null, date: null }) })]);
  });

  it('refuse un propriétaire qui n’est pas membre', () => {
    etantDonne([])
      .quand(ajouter({ proprietaires: ['zoe'] }))
      .alors('PROPRIETAIRE_INVALIDE');
  });

  it('refuse une date de dédicace impossible', () => {
    etantDonne([])
      .quand(ajouter({ dedicace: dedicace({ date: '2025-02-30' }) }))
      .alors('DATE_INVALIDE');
  });

  it('refuse d’ajouter deux fois le même exemplaire', () => {
    etantDonne([ajoute()]).quand(ajouter()).alors('INTERDIT');
  });
});

describe('Modifier', () => {
  it('émet un événement par champ changé', () => {
    etantDonne([ajoute()])
      .quand(
        modifier({
          proprietaires: ['ana', 'bob'],
          emplacementId: null,
          dedicace: dedicace(),
          remarque: 'Jauni',
        }),
      )
      .alors([definis('ana', 'bob'), deplace(null), notee(), remarque('Jauni')]);
  });

  it('n’émet que ce qui change', () => {
    etantDonne([ajoute()])
      .quand(modifier({ proprietaires: ['ana'], emplacementId: 'bureau' }))
      .alors([deplace('bureau')]);
  });

  it('n’émet rien si rien ne change', () => {
    const champs = { proprietaires: ['ana', 'bob'], dedicace: dedicace(), remarque: 'Jauni' };
    etantDonne([ajoute(champs)])
      .quand(
        modifier({
          proprietaires: ['bob', 'ana', 'bob'],
          emplacementId: 'salon',
          dedicace: dedicace(),
          remarque: ' Jauni ',
        }),
      )
      .alors([]);
    etantDonne([ajoute()]).quand(modifier({})).alors([]);
    etantDonne([ajoute()]).quand(modifier({ dedicace: null, remarque: '' })).alors([]);
  });

  it('compare à l’état issu des modifications précédentes', () => {
    etantDonne([ajoute(), definis('bob'), deplace('bureau'), notee(), remarque('Jauni')])
      .quand(
        modifier({
          proprietaires: ['bob'],
          emplacementId: 'bureau',
          dedicace: dedicace(),
          remarque: 'Jauni',
        }),
      )
      .alors([]);
  });

  it.each<Partial<Dedicace>>([{ auteur: null }, { date: '2025' }, { lieu: null }])(
    'voit la dédicace changer : %o',
    (champs) => {
      etantDonne([ajoute({ dedicace: dedicace() })])
        .quand(modifier({ dedicace: dedicace(champs) }))
        .alors([notee(champs)]);
    },
  );

  it('retire la dédicace et la remarque', () => {
    etantDonne([ajoute({ dedicace: dedicace(), remarque: 'Jauni' })])
      .quand(modifier({ dedicace: null, remarque: null }))
      .alors([sansDedicace, remarque(null)]);
    etantDonne([ajoute({ dedicace: dedicace() }), sansDedicace])
      .quand(modifier({ dedicace: null }))
      .alors([]);
  });

  it('note une dédicace sans aucun détail', () => {
    const vide = { auteur: null, date: null, lieu: null };
    etantDonne([ajoute()]).quand(modifier({ dedicace: vide })).alors([notee(vide)]);
  });

  it.each(['1999', '1999-12', '2024-02-29'])('accepte la date %s', (date) => {
    etantDonne([ajoute()])
      .quand(modifier({ dedicace: dedicace({ date }) }))
      .alors([notee({ date })]);
  });

  it.each(['99', '1999-13', '1999-00', '2025-02-29', '2025-04-31', '2025-1-5', '25/01/2025'])(
    'refuse la date %s',
    (date) => {
      etantDonne([ajoute()])
        .quand(modifier({ dedicace: dedicace({ date }) }))
        .alors('DATE_INVALIDE');
    },
  );

  it('refuse un nouveau propriétaire qui n’est pas membre', () => {
    etantDonne([ajoute()])
      .quand(modifier({ proprietaires: ['ana', 'zoe'] }))
      .alors('PROPRIETAIRE_INVALIDE');
  });

  it('laisse un ancien membre propriétaire quand on modifie autre chose', () => {
    etantDonne([ajoute({ proprietaires: ['zoe'] })])
      .quand(modifier({ emplacementId: 'bureau' }))
      .alors([deplace('bureau')]);
  });

  it('garde un ancien membre déjà inscrit quand on ajoute un propriétaire', () => {
    etantDonne([ajoute({ proprietaires: ['zoe'] })])
      .quand(modifier({ proprietaires: ['zoe', 'bob'] }))
      .alors([definis('zoe', 'bob')]);
  });

  it('refuse de réinscrire un ancien membre retiré du champ', () => {
    etantDonne([ajoute({ proprietaires: ['zoe'] }), definis('ana')])
      .quand(modifier({ proprietaires: ['ana', 'zoe'] }))
      .alors('PROPRIETAIRE_INVALIDE');
  });

  it('refuse un exemplaire retiré', () => {
    etantDonne([ajoute(), retire])
      .quand(modifier({ emplacementId: 'bureau' }))
      .alors('DEJA_RETIRE');
  });

  it('refuse un exemplaire inconnu', () => {
    etantDonne([]).quand(modifier({})).alors('INTROUVABLE');
  });
});

describe('Retirer et Retablir', () => {
  it('retire un exemplaire actif', () => {
    etantDonne([ajoute()]).quand(retirer).alors([retire]);
  });

  it('refuse de retirer deux fois', () => {
    etantDonne([ajoute(), retire]).quand(retirer).alors('DEJA_RETIRE');
  });

  it('rétablit un exemplaire retiré à l’emplacement donné', () => {
    etantDonne([ajoute(), retire]).quand(retablir(null)).alors([retabli(null)]);
  });

  it('rend l’exemplaire rétabli de nouveau modifiable, à son nouvel emplacement', () => {
    etantDonne([ajoute(), retire, retabli('bureau')])
      .quand(modifier({ emplacementId: 'bureau' }))
      .alors([]);
  });

  it('refuse de rétablir un exemplaire actif', () => {
    etantDonne([ajoute()]).quand(retablir('salon')).alors('PAS_RETIRE');
  });

  it('refuse un exemplaire inconnu', () => {
    etantDonne([]).quand(retirer).alors('INTROUVABLE');
    etantDonne([]).quand(retablir(null)).alors('INTROUVABLE');
  });
});
