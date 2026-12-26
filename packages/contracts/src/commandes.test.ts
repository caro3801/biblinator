import { describe, expect, it } from 'vitest';
import { Commande } from './commandes.ts';

const ID = '01900000-0000-7000-8000-000000000001';
const AUTRE_ID = '01900000-0000-7000-8000-000000000002';
const operationId = '01900000-0000-7000-8000-000000000003';

const fiche = {
  serie: 'Okko',
  tome: { libelle: '1', numero: 1 },
  titre: null,
  auteurs: ['Hub'],
  editeur: null,
  isbn: null,
};
const cible = { id: ID, version: 1 };

const accepte = (commande: object) => Commande.safeParse({ operationId, ...commande }).success;

describe('Commande', () => {
  it('rend telle quelle une commande valide', () => {
    const commande = {
      type: 'AjouterExemplaire',
      operationId,
      album: { fiche, confirmeNouveau: true },
      proprietaires: [ID],
      emplacementId: null,
      dedicace: { auteur: null, date: '2024-05', lieu: 'Angoulême' },
      remarque: null,
      souhaitRecuId: AUTRE_ID,
    };

    expect(Commande.parse(commande)).toEqual(commande);
  });

  it.each([
    ['un album connu', { album: { albumId: ID }, statut: 'a_acheter' }],
    ['un nouvel album', { album: { fiche }, statut: 'commande' }],
    ['un manquant noté', { serieId: ID, manquantId: AUTRE_ID, statut: 'a_acheter' }],
    ['un trou détecté', { serieId: ID, manquantId: null, tome: '5', statut: 'a_acheter' }],
    // l'application répond TOME_REQUIS, plus clair qu'un refus de format
    ['un trou sans tome', { serieId: ID, manquantId: null, statut: 'a_acheter' }],
  ])('AjouterSouhait accepte %s', (_cas, champs) => {
    expect(accepte({ type: 'AjouterSouhait', ...champs })).toBe(true);
  });

  it.each([
    ['sans statut', { album: { albumId: ID } }],
    ['au statut inconnu', { album: { albumId: ID }, statut: 'clos' }],
    ['sur un album et un manquant', {
      album: { albumId: ID },
      serieId: ID,
      manquantId: null,
      statut: 'a_acheter',
    }],
  ])('AjouterSouhait refuse un souhait %s', (_cas, champs) => {
    expect(accepte({ type: 'AjouterSouhait', ...champs })).toBe(false);
  });

  it('une modification distingue un champ absent d’un champ effacé', () => {
    const modification = { emplacementId: null };
    const commande = {
      type: 'ModifierExemplaires',
      operationId,
      changements: [{ cible, modification }],
    };

    expect(Commande.parse(commande)).toEqual(commande);
  });

  it.each([
    ['un type inconnu', { type: 'ViderBibliotheque' }],
    ['un champ inconnu', { type: 'RetirerExemplaire', cible, motif: 'perdu' }],
    ['un identifiant qui n’est pas un UUID', {
      type: 'RetirerExemplaire',
      cible: { id: 'exemplaire-1', version: 1 },
    }],
    ['une version nulle', { type: 'RetirerExemplaire', cible: { id: ID, version: 0 } }],
    ['un lot vide', { type: 'ModifierExemplaires', changements: [] }],
    ['un album à la fois connu et nouveau', {
      type: 'AjouterSouhait',
      album: { albumId: ID, fiche },
      statut: 'a_acheter',
    }],
    ['un rôle inconnu', { type: 'InviterMembre', role: 'administrateur' }],
  ])('refuse %s', (_cas, commande) => {
    expect(accepte(commande)).toBe(false);
  });

  it('met tous les identifiants en minuscules, comme la base les rend', () => {
    const commande = {
      type: 'AjouterExemplaire',
      operationId: '01900000-0000-7000-8000-00000000000a',
      album: { albumId: '01900000-0000-7000-8000-00000000000b' },
      proprietaires: ['01900000-0000-7000-8000-00000000000c'],
      emplacementId: '01900000-0000-7000-8000-00000000000d',
      dedicace: null,
      remarque: null,
      souhaitRecuId: '01900000-0000-7000-8000-00000000000e',
    };
    const enMajuscules = JSON.parse(
      JSON.stringify(commande).replace(/0190[-0-9a-f]+/g, (id) => id.toUpperCase()),
    );

    expect(Commande.parse(enMajuscules)).toEqual(commande);
  });

  it('refuse une commande sans operationId', () => {
    expect(Commande.safeParse({ type: 'RetirerExemplaire', cible }).success).toBe(false);
  });
});
