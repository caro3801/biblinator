import { describe, expect, it } from 'vitest';
import { Identifiants, NouveauCompte, Reinitialisation } from './comptes.ts';

const compte = { email: 'alice@exemple.fr', nom: 'Alice', motDePasse: 'douze lettre' };

describe('comptes', () => {
  it('un nouveau mot de passe a au moins 12 caractères', () => {
    expect(NouveauCompte.safeParse(compte).success).toBe(true);
    expect(NouveauCompte.safeParse({ ...compte, motDePasse: 'onze lettre' }).success).toBe(false);
    expect(Reinitialisation.safeParse({ jeton: 'j', motDePasse: 'douze lettre' }).success).toBe(true);
    expect(Reinitialisation.safeParse({ jeton: 'j', motDePasse: 'onze lettre' }).success).toBe(false);
  });

  it('la connexion ne juge pas la longueur du mot de passe : il est vrai ou faux', () => {
    expect(Identifiants.safeParse({ email: compte.email, motDePasse: 'court' }).success).toBe(true);
  });

  it('l’e-mail et le nom perdent leurs espaces autour, le mot de passe garde les siens', () => {
    expect(
      NouveauCompte.parse({ email: ' alice@exemple.fr ', nom: ' Alice ', motDePasse: ' douze lettre ' }),
    ).toEqual({ email: 'alice@exemple.fr', nom: 'Alice', motDePasse: ' douze lettre ' });
  });

  it('refuse un nom vide et un e-mail mal formé', () => {
    expect(NouveauCompte.safeParse({ ...compte, nom: '  ' }).success).toBe(false);
    expect(NouveauCompte.safeParse({ ...compte, email: 'alice@' }).success).toBe(false);
  });
});
