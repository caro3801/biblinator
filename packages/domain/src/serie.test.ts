import { describe, expect, it } from 'vitest';
import { serie, type EvenementSerie, type Manquant } from './serie.ts';
import { scenarios } from './test/scenario.ts';

const etantDonne = scenarios(serie);

const ajoutee: EvenementSerie = { type: 'SerieAjoutee', donnees: { nom: 'Thorgal' } };
const renommee = (nom: string): EvenementSerie => ({ type: 'SerieRenommee', donnees: { nom } });
const suivie: EvenementSerie = { type: 'SuiviActive', donnees: {} };
const arretee: EvenementSerie = { type: 'SuiviArrete', donnees: {} };
const cinq: Manquant = {
  manquantId: 'm1',
  tome: { libelle: '5', numero: 5 },
  titre: null,
  fiabilite: 'probable',
  verifie: false,
  remarque: null,
};
const notee = (manquant: Manquant = cinq): EvenementSerie => ({
  type: 'ManquantNote',
  donnees: manquant,
});
const retiree: EvenementSerie = { type: 'ManquantRetire', donnees: { manquantId: 'm1' } };
const ignore: EvenementSerie = { type: 'TrouIgnore', donnees: { numero: 5 } };
const retabli: EvenementSerie = { type: 'TrouRetabli', donnees: { numero: 5 } };

describe('Ajouter', () => {
  it('ajoute la série, sans les espaces autour du nom', () => {
    etantDonne([]).quand({ type: 'Ajouter', nom: ' Thorgal ' }).alors([ajoutee]);
  });

  it('refuse un nom vide', () => {
    etantDonne([]).quand({ type: 'Ajouter', nom: '  ' }).alors('NOM_VIDE');
  });

  it('refuse de rajouter une série', () => {
    etantDonne([ajoutee]).quand({ type: 'Ajouter', nom: 'Autre' }).alors('INTERDIT');
  });
});

describe('série inexistante', () => {
  it.each([
    { type: 'Renommer', nom: 'Thorgal' },
    { type: 'Suivre', suivie: true },
    { type: 'NoterManquant', manquant: cinq },
    { type: 'RetirerManquant', manquantId: 'm1' },
    { type: 'IgnorerTrou', numero: 5 },
    { type: 'RetablirTrou', numero: 5 },
  ] as const)('$type est introuvable', (commande) => {
    etantDonne([]).quand(commande).alors('INTROUVABLE');
  });
});

describe('Renommer', () => {
  it('renomme', () => {
    etantDonne([ajoutee]).quand({ type: 'Renommer', nom: ' Aria ' }).alors([renommee('Aria')]);
  });

  it('n’émet rien si le nom ne change pas', () => {
    etantDonne([ajoutee, renommee('Aria')]).quand({ type: 'Renommer', nom: 'Aria' }).alors([]);
  });

  it('refuse un nom vide', () => {
    etantDonne([ajoutee]).quand({ type: 'Renommer', nom: '' }).alors('NOM_VIDE');
  });
});

describe('Suivre', () => {
  it('active puis arrête le suivi', () => {
    etantDonne([ajoutee]).quand({ type: 'Suivre', suivie: true }).alors([suivie]);
    etantDonne([ajoutee, suivie]).quand({ type: 'Suivre', suivie: false }).alors([arretee]);
  });

  it.each([
    [false, []],
    [true, [suivie]],
    [false, [suivie, arretee]],
  ])('n’émet rien sans changement (suivie : %s)', (voulue, passe) => {
    etantDonne([ajoutee, ...passe]).quand({ type: 'Suivre', suivie: voulue }).alors([]);
  });
});

describe('NoterManquant', () => {
  const noter = (manquant: Manquant = cinq) => ({ type: 'NoterManquant', manquant }) as const;

  it('note un manquant', () => {
    etantDonne([ajoutee]).quand(noter()).alors([notee()]);
  });

  it('corrige un manquant déjà noté', () => {
    const corrige = { ...cinq, verifie: true };

    etantDonne([ajoutee, notee()]).quand(noter(corrige)).alors([notee(corrige)]);
  });

  it('n’émet rien si le manquant ne change pas', () => {
    etantDonne([ajoutee, notee()])
      .quand(noter({ ...cinq, tome: { ...cinq.tome } }))
      .alors([]);
  });

  const saisi = {
    ...cinq,
    tome: { libelle: ' 5 ', numero: 5, enTrop: 'x' },
    email: 'x@example.test',
  };

  it('ne garde que les champs d’un manquant, le libellé rogné', () => {
    etantDonne([ajoutee]).quand(noter(saisi)).alors([notee()]);
  });

  it('n’émet rien si seuls les espaces du libellé changent', () => {
    etantDonne([ajoutee, notee()]).quand(noter(saisi)).alors([]);
  });

  it('tire le numéro du libellé, pas du numéro reçu', () => {
    etantDonne([ajoutee])
      .quand(noter({ ...cinq, tome: { libelle: '5', numero: 9 } }))
      .alors([notee()]);
  });

  it('refuse un tome sans libellé', () => {
    etantDonne([ajoutee])
      .quand(noter({ ...cinq, tome: { libelle: ' ', numero: null } }))
      .alors('TOME_REQUIS');
  });
});

describe('RetirerManquant', () => {
  const retirer = { type: 'RetirerManquant', manquantId: 'm1' } as const;

  it('retire un manquant noté', () => {
    etantDonne([ajoutee, notee()]).quand(retirer).alors([retiree]);
  });

  it.each([
    ['inconnu', []],
    ['déjà retiré', [notee(), retiree]],
  ])('ne trouve pas un manquant %s', (_, passe) => {
    etantDonne([ajoutee, ...passe]).quand(retirer).alors('INTROUVABLE');
  });
});

describe('trous', () => {
  const ignorer = { type: 'IgnorerTrou', numero: 5 } as const;
  const retablir = { type: 'RetablirTrou', numero: 5 } as const;

  it('ignore puis rétablit un trou', () => {
    etantDonne([ajoutee]).quand(ignorer).alors([ignore]);
    etantDonne([ajoutee, ignore]).quand(retablir).alors([retabli]);
  });

  it('n’émet rien sans changement', () => {
    etantDonne([ajoutee, ignore]).quand(ignorer).alors([]);
    etantDonne([ajoutee]).quand(retablir).alors([]);
    etantDonne([ajoutee, ignore, retabli]).quand(retablir).alors([]);
  });
});

describe('evoluer', () => {
  it('ne modifie pas l’état reçu', () => {
    [ajoutee, suivie, notee(), ignore].reduce(
      (etat, evt) => serie.evoluer(etat, evt),
      serie.initial,
    );

    expect(serie.initial).toEqual({
      existe: false,
      nom: '',
      suivie: false,
      manquants: new Map(),
      ignores: new Set(),
    });
  });
});
