import { describe, expect, it } from 'vitest';
import { normaliser } from './index.ts';

describe('normaliser', () => {
  it('met en minuscules, retire les accents et les espaces autour', () => {
    expect(normaliser("  L'Âge d'Eau ")).toBe("l'age d'eau");
  });

  it('retire aussi les accents saisis en caractères combinants', () => {
    expect(normaliser('E\u0301te\u0301')).toBe('ete');
  });

  it('développe œ et æ', () => {
    expect(normaliser('Cœur’s')).toBe("coeur's");
    expect(normaliser('Ægypte Œuvre')).toBe('aegypte oeuvre');
  });

  it('unifie les apostrophes typographiques', () => {
    expect(normaliser('l’a l‘b lʼc l‛d l＇e')).toBe("l'a l'b l'c l'd l'e");
  });

  it('réduit les suites d’espaces à une seule, insécables comprises', () => {
    expect(normaliser('le \t  grand\u00a0\u202fpouvoir\n')).toBe('le grand pouvoir');
  });
});
