import { describe, expect, it } from 'vitest';
import { ErreurMetier } from './index.ts';

describe('ErreurMetier', () => {
  it('porte un code et des détails', () => {
    const erreur = new ErreurMetier('INTROUVABLE', { id: 'a1' });

    expect(erreur).toBeInstanceOf(Error);
    expect(erreur.name).toBe('ErreurMetier');
    expect(erreur.message).toBe('INTROUVABLE');
    expect(erreur.code).toBe('INTROUVABLE');
    expect(erreur.details).toEqual({ id: 'a1' });
  });

  it('peut se passer de détails', () => {
    expect(new ErreurMetier('NOM_VIDE').details).toBeUndefined();
  });
});
