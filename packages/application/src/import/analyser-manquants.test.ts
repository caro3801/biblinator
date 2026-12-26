import { describe, expect, it } from 'vitest';
import { analyserManquants } from './analyser-manquants.ts';
import type { Csv } from './ports.ts';

const COLONNES = ['Vérifié', 'Série', 'Tome(s) manquant(s)', 'Titre', 'Fiabilité', 'Remarque'];

function onglet(...lignes: Record<string, string>[]): Csv {
  const vide = Object.fromEntries(COLONNES.map((colonne) => [colonne, '']));
  return { colonnes: COLONNES, lignes: lignes.map((ligne) => ({ ...vide, ...ligne })) };
}

const varne = (tomes: string, autres: Record<string, string> = {}) => ({
  Série: 'Les Gobelins de Varne',
  'Tome(s) manquant(s)': tomes,
  ...autres,
});

describe('analyserManquants', () => {
  it.each([
    ['5 à 8', [5, 6, 7, 8]],
    ['5-6', [5, 6]],
  ])('donne un manquant par tome de « %s », et passe le titre commun en remarque', (plage, numeros) => {
    const csv = onglet(
      varne(plage, {
        Titre: 'La Mine',
        Fiabilité: 'Probable',
        Vérifié: 'VRAI',
        Remarque: 'vu en librairie',
      }),
    );

    expect(analyserManquants(csv)).toEqual([
      {
        cle: 'manq:2',
        ligne: 2,
        etat: 'ok',
        serie: 'Les Gobelins de Varne',
        manquants: numeros.map((numero) => ({
          tome: { libelle: String(numero), numero },
          // gardé comme titre, il ne serait celui d'aucun tome et le manquant ne partirait jamais
          titre: null,
          fiabilite: 'probable',
          verifie: true,
          remarque: 'La Mine\nvu en librairie',
        })),
        semblecommande: false,
        message: null,
      },
    ]);
  });

  it('garde le titre d’un tome seul', () => {
    const [ligne] = analyserManquants(onglet(varne('5', { Titre: 'La Mine' })));

    expect(ligne?.manquants).toMatchObject([{ titre: 'La Mine', remarque: null }]);
  });

  it.each(['2 et +', 'Suite'])('garde tel quel le libellé ouvert « %s »', (libelle) => {
    expect(analyserManquants(onglet(varne(libelle)))[0]?.manquants).toEqual([
      {
        tome: { libelle, numero: null },
        titre: null,
        fiabilite: 'a_verifier',
        verifie: false,
        remarque: null,
      },
    ]);
  });

  it.each([
    ['Sûr', 'sur'],
    ['probable', 'probable'],
    ['À vérifier', 'a_verifier'],
  ])('lit la fiabilité « %s »', (valeur, attendu) => {
    const [ligne] = analyserManquants(onglet(varne('2', { Fiabilité: valeur })));

    expect(ligne?.manquants[0]?.fiabilite).toBe(attendu);
  });

  it('garde en remarque une fiabilité inconnue', () => {
    const [ligne] = analyserManquants(
      onglet(varne('2', { Fiabilité: 'moyenne', Remarque: 'vu en ligne' })),
    );

    expect(ligne).toMatchObject({
      etat: 'ok',
      message: 'Fiabilité « moyenne » non reconnue : notée « à vérifier » et gardée en remarque.',
      manquants: [{ fiabilite: 'a_verifier', remarque: 'vu en ligne\nFiabilité : moyenne' }],
    });
  });

  it.each([
    ['Commandé, pas encore reçu', true],
    ['COMMANDE le 3 mai', true],
    ['Commandés le 3 mai', true],
    ['BD commandée', true],
    ['pas encore commandés', false],
    ['à commander', false],
    ['pas encore commandé', false],
    ['non commandé', false],
  ])('devine une commande dans la remarque « %s »', (remarque, attendu) => {
    const [ligne] = analyserManquants(onglet(varne('1', { Remarque: remarque })));

    expect(ligne?.semblecommande).toBe(attendu);
  });

  it.each([
    [varne('8-5'), 'La plage de tomes « 8-5 » n’est pas valide.'],
    [varne('1-1000'), 'La plage de tomes « 1-1000 » n’est pas valide.'],
    [varne(''), 'Le tome manquant n’est pas indiqué.'],
    [{ 'Tome(s) manquant(s)': '3' }, 'La série manque.'],
    [varne('3', { Vérifié: 'bientôt' }), 'Vérifié « bientôt » non compris : écrire oui ou non.'],
  ])('met en erreur %o sans bloquer les autres', (fautive, message) => {
    const lignes = analyserManquants(onglet(fautive, varne('9')));

    expect(lignes[0]).toMatchObject({ cle: 'manq:2', etat: 'erreur', manquants: [], message });
    expect(lignes[1]).toMatchObject({ cle: 'manq:3', etat: 'ok' });
  });

  it('ignore les lignes vides, même avec une case « Vérifié » décochée', () => {
    const lignes = analyserManquants(onglet({ Vérifié: 'FALSE' }, varne('2')));

    expect(lignes.map((ligne) => ligne.cle)).toEqual(['manq:3']);
  });

  it.each(['Série', 'Tome(s) manquant(s)'])('refuse un fichier sans colonne « %s »', (absente) => {
    const csv = { colonnes: COLONNES.filter((colonne) => colonne !== absente), lignes: [] };

    expect(() => analyserManquants(csv)).toThrow(
      expect.objectContaining({
        code: 'IMPORT_INVALIDE',
        details: { message: `La colonne « ${absente} » est introuvable.` },
      }),
    );
  });
});
