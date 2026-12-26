export type Id = string;

export type CodeErreur =
  | 'NOM_VIDE'
  | 'ISBN_INVALIDE'
  | 'ALBUM_SANS_TITRE'
  | 'ALBUM_SEMBLABLE'
  | 'CONFLIT_VERSION'
  | 'INTERDIT'
  | 'INTROUVABLE'
  | 'DERNIER_MEMBRE'
  | 'DEJA_MEMBRE'
  | 'PROPRIETAIRE_INVALIDE'
  | 'EMPLACEMENT_OCCUPE'
  | 'EMPLACEMENT_EXISTE'
  | 'SERIE_EXISTE'
  | 'INVITATION_INVALIDE'
  | 'DEJA_RETIRE'
  | 'PAS_RETIRE'
  | 'SOUHAIT_CLOS'
  | 'TOME_REQUIS'
  | 'BIBLIOTHEQUE_NON_VIDE'
  | 'IMPORT_INVALIDE'
  | 'NOTICES_INDISPONIBLES'
  | 'IDENTIFIANTS_INVALIDES'
  | 'TROP_D_ESSAIS'
  | 'MOT_DE_PASSE_TROP_COURT'
  | 'EMAIL_DEJA_UTILISE'
  | 'LIEN_INVALIDE'
  | 'DATE_INVALIDE';

export class ErreurMetier extends Error {
  // Champs déclarés à part : Node ne sait pas exécuter les « parameter properties ».
  readonly code: CodeErreur;
  readonly details: Record<string, unknown> | undefined;

  constructor(code: CodeErreur, details?: Record<string, unknown>) {
    super(code);
    this.name = 'ErreurMetier';
    this.code = code;
    this.details = details;
  }
}

export interface Decideur<Etat, Commande, Evenement> {
  initial: Etat;
  evoluer(etat: Etat, evt: Evenement): Etat;
  decider(etat: Etat, cmd: Commande): Evenement[];
}
