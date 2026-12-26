import { describe, expect, it } from 'vitest';
import { lireCsv } from './lire-csv.ts';

const octets = (texte: string) => new TextEncoder().encode(texte);
const refus = (message: string) =>
  expect.objectContaining({ code: 'IMPORT_INVALIDE', details: { message } });

describe('lireCsv', () => {
  it('lit les colonnes et les lignes', () => {
    expect(lireCsv(octets('Série,Tome\nVarne,1\n'))).toEqual({
      colonnes: ['Série', 'Tome'],
      lignes: [{ Série: 'Varne', Tome: '1' }],
    });
  });

  it.each([
    ['point-virgule', 'a;b\n1;2\n'],
    ['BOM', '\uFEFFa,b\n1,2\n'],
    ['fins de ligne Windows', 'a,b\r\n1,2\r\n'],
    ['retour chariot seul', 'a,b\r1,2\r'],
    ['sans fin de ligne finale', 'a,b\n1,2'],
  ])('accepte : %s', (_, texte) => {
    expect(lireCsv(octets(texte))).toEqual({
      colonnes: ['a', 'b'],
      lignes: [{ a: '1', b: '2' }],
    });
  });

  it('lit les guillemets : séparateurs, sauts de ligne et guillemets doublés', () => {
    const texte = '"a, dite ""A""";b\n"1;\n2";"il dit ""oui"""\n';

    expect(lireCsv(octets(texte))).toEqual({
      colonnes: ['a, dite "A"', 'b'],
      lignes: [{ 'a, dite "A"': '1;\n2', b: 'il dit "oui"' }],
    });
  });

  it('garde les lignes vides, pour que les numéros restent ceux du tableur', () => {
    expect(lireCsv(octets('a,b\n\n1,2\n')).lignes).toEqual([
      { a: '', b: '' },
      { a: '1', b: '2' },
    ]);
  });

  it('refuse un fichier de plus de 5 Mo', () => {
    const limite = 5 * 1024 * 1024;

    expect(() => lireCsv(new Uint8Array(limite + 1).fill(97))).toThrow(
      refus('Le fichier dépasse 5 Mo.'),
    );
    expect(lireCsv(new Uint8Array(limite).fill(97)).colonnes).toHaveLength(1);
  });

  it('refuse un fichier qui n’est pas en UTF-8', () => {
    // « é » en Latin-1
    expect(() => lireCsv(Uint8Array.of(0x53, 0xe9))).toThrow(
      refus('Le fichier n’est pas en UTF-8.'),
    );
  });

  it('refuse un guillemet jamais refermé', () => {
    expect(() => lireCsv(octets('a\n"1\n2\n'))).toThrow(refus('Un guillemet n’est pas refermé.'));
  });
});
