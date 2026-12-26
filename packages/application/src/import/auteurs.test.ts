import { describe, expect, it } from 'vitest';
import { separerAuteurs } from './auteurs.ts';

describe('separerAuteurs', () => {
  it('découpe aux virgules, une parenthèse restant avec son auteur', () => {
    expect(separerAuteurs("Blondel, Cano, Telo (d'après Moorcock)")).toEqual([
      'Blondel',
      'Cano',
      "Telo (d'après Moorcock)",
    ]);
  });

  it('ne découpe pas à l’intérieur d’une parenthèse', () => {
    expect(separerAuteurs('Collectif (Crisse, Ange, Paty)')).toEqual([
      'Collectif (Crisse, Ange, Paty)',
    ]);
  });

  it('ignore les morceaux vides', () => {
    expect(separerAuteurs(' Marn,, Ostel, ')).toEqual(['Marn', 'Ostel']);
    expect(separerAuteurs('  ')).toEqual([]);
  });

  it('découpe encore après une parenthèse fermante en trop', () => {
    expect(separerAuteurs('Marn), Ostel')).toEqual(['Marn)', 'Ostel']);
  });
});
