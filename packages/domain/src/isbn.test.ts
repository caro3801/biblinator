import { describe, expect, it } from 'vitest';
import { normaliserIsbn } from './index.ts';

describe('normaliserIsbn', () => {
  it('convertit un ISBN-10 en ISBN-13', () => {
    expect(normaliserIsbn('2-205-04965-8')).toBe('9782205049657');
  });

  it('accepte la clé X d’un ISBN-10, en majuscule ou en minuscule', () => {
    expect(normaliserIsbn('0-8044-2957-X')).toBe('9780804429573');
    expect(normaliserIsbn('080442957x')).toBe('9780804429573');
  });

  it('garde un ISBN-13, sans tirets ni espaces', () => {
    expect(normaliserIsbn('978-2-7560-0867-7')).toBe('9782756008677');
    expect(normaliserIsbn(' 978 2756 008677 ')).toBe('9782756008677');
    expect(normaliserIsbn('979-10-90636-07-1')).toBe('9791090636071');
  });

  it.each([
    ['insécables (U+2011)', '978\u20112\u20117560\u20110867\u20117'],
    ['demi-cadratins (U+2013)', '978\u20132\u20137560\u20130867\u20137'],
  ])('retire les tirets %s', (_nom, saisie) => {
    expect(normaliserIsbn(saisie)).toBe('9782756008677');
  });

  it('refuse une clé fausse', () => {
    expect(normaliserIsbn('2-205-04965-9')).toBeNull();
    expect(normaliserIsbn('2-8001-0009-X')).toBeNull();
    expect(normaliserIsbn('978-2-7560-0867-8')).toBeNull();
  });

  it('refuse un code-barres à 13 chiffres qui n’est pas un ISBN', () => {
    expect(normaliserIsbn('4006381333931')).toBeNull();
  });

  it.each(['', '12345', 'abcdefghij', 'X205049658', '97827560086770', 'ISBN 2205049658'])(
    'refuse « %s »',
    (saisie) => {
      expect(normaliserIsbn(saisie)).toBeNull();
    },
  );
});
