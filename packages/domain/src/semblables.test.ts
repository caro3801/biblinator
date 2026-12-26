import { describe, expect, it } from 'vitest';
import { lireTome, sontSemblables, type CleAlbum } from './index.ts';

const passagers6Livre1: CleAlbum = {
  isbn: null,
  serie: 'Les Passagers du vent',
  tome: lireTome('6'),
  titre: 'La Petite Fille Bois-Caïman, livre 1',
};
const passagers6Livre2: CleAlbum = {
  ...passagers6Livre1,
  titre: 'La Petite Fille Bois-Caïman, livre 2',
};
const okko4: CleAlbum = {
  isbn: null,
  serie: 'Okko',
  tome: lireTome('4'),
  titre: 'Le cycle de la terre II',
};
const autre: CleAlbum = { isbn: null, serie: 'Lanfeust', tome: lireTome('1'), titre: 'L’Ivoire' };
const vide: CleAlbum = { isbn: null, serie: null, tome: null, titre: null };

describe('sontSemblables', () => {
  it('distingue deux tomes 6 aux titres différents', () => {
    expect(sontSemblables(passagers6Livre1, passagers6Livre2)).toBe(false);
  });

  it('ignore la casse dans le titre', () => {
    expect(sontSemblables(okko4, { ...okko4, titre: 'LE CYCLE DE LA TERRE II' })).toBe(true);
  });

  it('ignore casse, accents et espaces dans la série et le libellé de tome', () => {
    const integrale = { ...okko4, serie: 'Cœur', tome: lireTome('Intégrale') };
    expect(
      sontSemblables(integrale, { ...integrale, serie: ' COEUR ', tome: lireTome('integrale') }),
    ).toBe(true);
  });

  it('rapproche deux albums de même ISBN', () => {
    const isbn = '9782756008677';
    expect(sontSemblables({ ...okko4, isbn }, { ...autre, isbn })).toBe(true);
  });

  it('rapproche série, tome et titre même si un seul ISBN est connu ou s’ils diffèrent', () => {
    const avecIsbn = { ...okko4, isbn: '9782756008677' };
    expect(sontSemblables(okko4, avecIsbn)).toBe(true);
    expect(sontSemblables(avecIsbn, { ...okko4, isbn: '9782205049657' })).toBe(true);
  });

  it.each<[string, Partial<CleAlbum>]>([
    ['la série', { serie: 'Okko bis' }],
    ['le tome', { tome: lireTome('5') }],
    ['l’absence de tome', { tome: null }],
    ['l’absence de titre', { titre: null }],
    ['l’absence de série', { serie: null }],
  ])('distingue deux albums par %s', (_, difference) => {
    expect(sontSemblables(okko4, { ...okko4, ...difference })).toBe(false);
  });

  it('tient deux valeurs absentes pour égales', () => {
    const sansTitre = { ...okko4, titre: null };
    expect(sontSemblables(sansTitre, { ...sansTitre })).toBe(true);
    const horsSerie = { ...vide, titre: 'Le Photographe' };
    expect(sontSemblables(horsSerie, { ...horsSerie })).toBe(true);
  });

  it('ne rapproche jamais sur le seul tome, sans série ni titre', () => {
    expect(sontSemblables(vide, vide)).toBe(false);
    const tomeSeul = { ...vide, tome: lireTome('1') };
    expect(sontSemblables(tomeSeul, { ...tomeSeul })).toBe(false);
  });
});
