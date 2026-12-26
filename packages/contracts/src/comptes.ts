import type { CodeErreur, Id, Role } from '@bedenator/domain';
import { z } from 'zod';

export const LONGUEUR_MIN_MOT_DE_PASSE = 12;

const email = z.string().trim().pipe(z.email());
const nouveauMotDePasse = z.string().min(LONGUEUR_MIN_MOT_DE_PASSE);

/** Corps de `POST /api/session`. */
export const Identifiants = z.strictObject({
  email: z.string().trim().min(1),
  motDePasse: z.string().min(1),
});
export type Identifiants = z.infer<typeof Identifiants>;

/** Corps de `POST /api/invitations/:jeton` sans session ; avec une session, il n'y en a pas. */
export const NouveauCompte = z.strictObject({
  email,
  nom: z.string().trim().min(1),
  motDePasse: nouveauMotDePasse,
});
export type NouveauCompte = z.infer<typeof NouveauCompte>;

/** Corps de `POST /api/reinitialisation`. */
export const Reinitialisation = z.strictObject({
  jeton: z.string().min(1),
  motDePasse: nouveauMotDePasse,
});
export type Reinitialisation = z.infer<typeof Reinitialisation>;

export interface Compte {
  id: Id;
  email: string;
  nom: string;
  admin: boolean;
}

/** Montré une fois, à la connexion qui suit. */
export type Avis = 'mot_de_passe_reinitialise';

/** Réponse de `POST /api/session`. */
export interface SessionOuverte {
  compte: Compte;
  avis: Avis[];
}

export interface BibliothequeDuCompte {
  id: Id;
  nom: string;
  role: Role;
}

/** Réponse de `GET /api/moi`. */
export interface Moi {
  compte: Compte;
  bibliotheques: BibliothequeDuCompte[];
}

/** Réponse de `GET /api/invitations/:jeton`. */
export interface InvitationLue {
  bibliotheque: string;
  role: Role;
}

/** Corps de toute réponse en erreur. `message` est une phrase française, montrée telle quelle. */
export interface CorpsErreur {
  /** `SESSION_ABSENTE` : 401 ; `CORPS_INVALIDE` : 422 ; `INATTENDUE` : 500. */
  code: CodeErreur | 'SESSION_ABSENTE' | 'CORPS_INVALIDE' | 'INATTENDUE';
  message: string;
  details?: Record<string, unknown>;
}
