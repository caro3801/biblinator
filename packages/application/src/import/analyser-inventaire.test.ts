import { ErreurMetier } from '@bedenator/domain';
import { describe, expect, it } from 'vitest';
import { analyserInventaire } from './analyser-inventaire.ts';
import type { Csv } from './ports.ts';

const COLONNES = [
  'Série / Titre',
  'Tome',
  'Titre du tome',
  'Auteurs',
  'Éditeur',
  'Emplacement',
  'Remarque',
  'Propriétaire',
  'Dédicace',
];

function feuille(...lignes: Record<string, string>[]): Csv {
  const vide = Object.fromEntries(COLONNES.map((colonne) => [colonne, '']));
  return { colonnes: COLONNES, lignes: lignes.map((ligne) => ({ ...vide, ...ligne })) };
}

const brume = (tome: string, autres: Record<string, string> = {}) => ({
  'Série / Titre': 'Les Lanternes de Brume',
  Tome: tome,
  ...autres,
});

describe('analyserInventaire', () => {
  it('lit une ligne complète', () => {
    const csv = feuille(
      brume('1', {
        'Titre du tome': 'La Cale sèche',
        Auteurs: 'Marn, Ostel',
        Éditeur: 'Éditions du Phare',
        Emplacement: 'Salon',
        Remarque: 'Coin abîmé',
        Propriétaire: 'Zélie ; Malo',
        Dédicace: 'oui',
      }),
    );

    expect(analyserInventaire(csv)).toEqual([
      {
        cle: 'inv:2',
        ligne: 2,
        etat: 'ok',
        message: null,
        album: {
          serie: 'Les Lanternes de Brume',
          tome: { libelle: '1', numero: 1 },
          titre: 'La Cale sèche',
          auteurs: ['Marn', 'Ostel'],
          editeur: 'Éditions du Phare',
        },
        emplacement: 'Salon',
        proprietaires: ['Zélie', 'Malo'],
        dedicace: true,
        remarque: 'Coin abîmé',
      },
    ]);
  });

  it('développe une plage en un exemplaire par tome', () => {
    const lignes = analyserInventaire(feuille(brume('1-10', { Emplacement: 'Bureau' })));

    expect(lignes).toHaveLength(10);
    expect(lignes[2]).toMatchObject({
      cle: 'inv:2:3',
      ligne: 2,
      etat: 'ok',
      album: { tome: { libelle: '3', numero: 3 }, titre: null },
      emplacement: 'Bureau',
    });
    expect(new Set(lignes.map((ligne) => ligne.cle)).size).toBe(10);
  });

  it('fait d’une ligne sans tome un album hors série, sans emplacement', () => {
    const csv = feuille({ 'Série / Titre': 'Un hiver à Kermadec' });

    expect(analyserInventaire(csv)[0]).toMatchObject({
      etat: 'ok',
      album: { serie: null, tome: null, titre: 'Un hiver à Kermadec' },
      emplacement: null,
      proprietaires: [],
      dedicace: false,
      remarque: null,
    });
  });

  it('garde les deux titres d’une ligne sans tome qui a un titre du tome', () => {
    const csv = feuille({ 'Série / Titre': 'Kermadec', 'Titre du tome': 'L’Hiver' });

    expect(analyserInventaire(csv)[0]?.album).toMatchObject({
      serie: null,
      titre: 'Kermadec : L’Hiver',
    });
  });

  it('laisse vide le titre d’un tome qui n’en a pas', () => {
    expect(analyserInventaire(feuille(brume('2')))[0]?.album.titre).toBeNull();
  });

  it('signale en doublon le deuxième exemplaire d’un même album', () => {
    const lignes = analyserInventaire(
      feuille(
        brume('1', { 'Titre du tome': 'La Cale sèche', Emplacement: 'Salon' }),
        brume('1.0', { 'Titre du tome': 'la cale seche', Emplacement: 'Bureau' }),
      ),
    );

    expect(lignes.map((ligne) => ligne.etat)).toEqual(['ok', 'doublon']);
    expect(lignes[1]).toMatchObject({
      message: 'Même album qu’à la ligne 2 : un exemplaire de plus.',
      emplacement: 'Bureau',
    });
  });

  it('distingue deux titres de la même série et du même tome', () => {
    const lignes = analyserInventaire(
      feuille(
        brume('6', { 'Titre du tome': 'Première partie' }),
        brume('6', { 'Titre du tome': 'Seconde partie' }),
      ),
    );

    expect(lignes.map((ligne) => ligne.etat)).toEqual(['ok', 'ok']);
  });

  it('garde « Intégrale » comme libellé, sans numéro', () => {
    expect(analyserInventaire(feuille(brume('Intégrale')))[0]?.album.tome).toEqual({
      libelle: 'Intégrale',
      numero: null,
    });
  });

  it('conserve la remarque telle quelle', () => {
    const csv = feuille(brume('1', { Remarque: ' prêtée ?\nà vérifier ' }));

    expect(analyserInventaire(csv)[0]?.remarque).toBe(' prêtée ?\nà vérifier ');
  });

  it.each([
    ['TRUE', true],
    ['VRAI', true],
    ['x', true],
    ['FALSE', false],
    ['Faux', false],
    ['non', false],
    ['', false],
  ])('lit la dédicace « %s »', (valeur, attendu) => {
    const [ligne] = analyserInventaire(feuille(brume('1', { Dédicace: valeur })));

    expect(ligne).toMatchObject({ etat: 'ok', dedicace: attendu });
  });

  it('met en erreur une dédicace qui n’est ni oui ni non', () => {
    const csv = feuille(brume('1', { Dédicace: 'par Marn' }));

    expect(analyserInventaire(csv)[0]).toMatchObject({
      etat: 'erreur',
      message: 'Dédicace « par Marn » non comprise : écrire oui ou non.',
    });
  });

  it.each(['1-1000', '8-5'])('met en erreur la plage « %s » sans bloquer les autres', (plage) => {
    const lignes = analyserInventaire(feuille(brume(plage), brume('9')));

    expect(lignes.map((ligne) => [ligne.cle, ligne.etat])).toEqual([
      ['inv:2', 'erreur'],
      ['inv:3', 'ok'],
    ]);
    expect(lignes[0]).toMatchObject({
      message: `La plage de tomes « ${plage} » n’est pas valide.`,
      album: { tome: { libelle: plage, numero: null } },
    });
  });

  it('met en erreur une ligne sans série ni titre', () => {
    const csv = feuille({ Tome: '3', Emplacement: 'Salon' });

    expect(analyserInventaire(csv)[0]).toMatchObject({
      cle: 'inv:2',
      etat: 'erreur',
      message: 'La série ou le titre manque.',
    });
  });

  it('ignore les lignes vides sans décaler les numéros', () => {
    const lignes = analyserInventaire(feuille(brume('1'), { Tome: '  ' }, brume('2')));

    expect(lignes.map((ligne) => ligne.cle)).toEqual(['inv:2', 'inv:4']);
  });

  it('reconnaît les colonnes sans tenir compte des accents ni des majuscules', () => {
    const csv: Csv = {
      colonnes: ['SERIE / TITRE', 'tome', 'editeur', 'proprietaires', 'DEDICACE'],
      lignes: [
        {
          'SERIE / TITRE': 'Varne',
          tome: '1',
          editeur: 'La Barque',
          proprietaires: 'Malo',
          DEDICACE: 'VRAI',
        },
      ],
    };

    expect(analyserInventaire(csv)[0]).toMatchObject({
      album: { serie: 'Varne', editeur: 'La Barque' },
      proprietaires: ['Malo'],
      dedicace: true,
    });
  });

  it('ne prend pas une colonne sans nom pour une colonne absente', () => {
    const csv: Csv = {
      colonnes: ['Série / Titre', ''],
      lignes: [{ 'Série / Titre': 'Kermadec', '': 'brouillon' }],
    };

    expect(analyserInventaire(csv)[0]).toMatchObject({
      etat: 'ok',
      album: { serie: null, tome: null, titre: 'Kermadec', auteurs: [], editeur: null },
      emplacement: null,
    });
  });

  it('refuse un fichier sans colonne « Série / Titre »', () => {
    const analyser = () => analyserInventaire({ colonnes: ['Tome'], lignes: [] });

    expect(analyser).toThrow(ErreurMetier);
    expect(analyser).toThrow(
      expect.objectContaining({
        code: 'IMPORT_INVALIDE',
        details: { message: 'La colonne « Série / Titre » est introuvable.' },
      }),
    );
  });
});
