import { describe, expect, it } from 'vitest';
import { developperPlage, ErreurMetier, estPlage, lireTome } from './index.ts';

describe('lireTome', () => {
  it('donne un numéro de tri à un tome numéroté', () => {
    expect(lireTome('3')).toEqual({ libelle: '3', numero: 3 });
    expect(lireTome(' 12 ')).toEqual({ libelle: '12', numero: 12 });
  });

  it('efface la décimale nulle ajoutée par un tableur', () => {
    expect(lireTome('3.0')).toEqual({ libelle: '3', numero: 3 });
    expect(lireTome('3,0')).toEqual({ libelle: '3', numero: 3 });
  });

  it.each(['Intégrale', 'HS 2', '3.5', '5-6', ''])('garde « %s » sans numéro', (libelle) => {
    expect(lireTome(libelle)).toEqual({ libelle, numero: null });
  });

  it('numérote jusqu’au plus grand entier exact', () => {
    expect(lireTome('9007199254740991')).toEqual({
      libelle: '9007199254740991',
      numero: Number.MAX_SAFE_INTEGER,
    });
  });

  it.each(['9007199254740992', '9007199254740993', '1'.repeat(400)])(
    'garde sans numéro le nombre trop grand « %s »',
    (libelle) => {
      expect(lireTome(libelle)).toEqual({ libelle, numero: null });
    },
  );

  it('retire les espaces autour d’un libellé', () => {
    expect(lireTome(' Intégrale ')).toEqual({ libelle: 'Intégrale', numero: null });
  });
});

describe('developperPlage', () => {
  it('développe une plage écrite avec « à » ou un tiret', () => {
    expect(developperPlage('5 à 8')).toEqual([5, 6, 7, 8]);
    expect(developperPlage('5-6')).toEqual([5, 6]);
    expect(developperPlage(' 1 – 3 ')).toEqual([1, 2, 3]);
  });

  it.each(['2 et +', 'Suite', '3', 'Intégrale', ''])('« %s » n’est pas une plage', (libelle) => {
    expect(developperPlage(libelle)).toBeNull();
  });

  it('accepte jusqu’à 200 tomes', () => {
    expect(developperPlage('1-200')).toHaveLength(200);
  });

  it.each(['1-201', '1-1000', '8-5'])('refuse la plage « %s »', (libelle) => {
    expect(() => developperPlage(libelle)).toThrow(ErreurMetier);
    expect(() => developperPlage(libelle)).toThrow('IMPORT_INVALIDE');
  });
});

describe('estPlage', () => {
  // trop longue ou à l'envers, une plage n'en désigne pas pour autant un tome
  it.each(['5 à 8', ' 5-6 ', '1 – 3', '1-1000', '8-5'])('« %s » en est une', (libelle) => {
    expect(estPlage(libelle)).toBe(true);
  });

  it.each(['5', '2 et +', 'HS 2', 'Intégrale', ''])('« %s » n’en est pas une', (libelle) => {
    expect(estPlage(libelle)).toBe(false);
  });
});
