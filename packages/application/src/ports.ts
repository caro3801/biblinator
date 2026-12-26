import type { CleAlbum, Id } from '@bedenator/domain';

export interface EvenementEnregistre {
  id: Id;
  /** Rang dans tout le journal, toutes bibliothèques confondues. */
  position: number;
  /** `<agregat>-<id>`, par exemple `exemplaire-0190…`. */
  flux: string;
  version: number;
  bibliothequeId: Id;
  type: string;
  versionSchema: number;
  date: string;
  auteurId: Id;
  operationId: Id;
  donnees: unknown;
}

export interface EventStore {
  /** Dans une écriture, un flux d'une autre bibliothèque est rendu vide. */
  charger(flux: string): Promise<EvenementEnregistre[]>;
  /** `versionAttendue` : celle du dernier événement du flux, 0 s'il est vide. */
  ajouter(
    flux: string,
    versionAttendue: number,
    evenements: { type: string; donnees: unknown }[],
  ): Promise<void>;
  /** Du plus récent au plus ancien ; `avantPosition` est exclue. */
  lire(filtre: {
    bibliothequeId: Id;
    avantPosition?: number;
    limite: number;
  }): Promise<EvenementEnregistre[]>;
}

export type TypeOperation = 'simple' | 'lot' | 'import' | 'restauration';

export interface Contexte {
  auteurId: Id;
  bibliothequeId: Id;
  operationId: Id;
  typeOperation: TypeOperation;
}

export interface Vues {
  serieParNom(b: Id, nom: string): Promise<{ id: Id; version: number } | null>;
  albumsSemblables(
    b: Id,
    cle: CleAlbum,
  ): Promise<{ id: Id; version: number; titre: string | null }[]>;
  souhaitOuvert(b: Id, albumId: Id): Promise<{ id: Id; version: number } | null>;
  exemplairesActifs(b: Id, emplacementId: Id): Promise<number>;
  /** Vrai sans série, album, exemplaire ni souhait ; membres et emplacements ne comptent pas. */
  bibliothequeVide(b: Id): Promise<boolean>;
  /** Date du dernier import de ce fichier. */
  importParEmpreinte(b: Id, empreinte: string): Promise<string | null>;
}

export interface DepotComptes {
  /** Les comptes inconnus sont absents du résultat. */
  noms(ids: Id[]): Promise<Map<Id, string>>;
}

export interface Transaction {
  evenements: EventStore;
  vues: Vues;
  comptes: DepotComptes;
  definirResume(resume: { texte: string; empreinte?: string }): void;
}

export interface UniteDeTravail {
  /**
   * Comptes et sessions (liste vide), ou écriture dans plusieurs bibliothèques en une transaction.
   * Écrire un événement demande un auteur.
   */
  executerCompte<R>(
    ctx: { auteurId: Id | null; bibliothequeIds: Id[] },
    action: (t: {
      comptes: DepotComptes;
      vues: Vues;
      evenements(bibliothequeId: Id): EventStore;
    }) => Promise<R>,
  ): Promise<R>;
  /**
   * Écriture idempotente par `operationId` : rejouée, elle rend le premier résultat, relu depuis
   * sa forme JSON.
   */
  executer<R>(ctx: Contexte, action: (t: Transaction) => Promise<R>): Promise<R>;
  lire<R>(
    action: (t: Pick<Transaction, 'vues' | 'evenements' | 'comptes'>) => Promise<R>,
  ): Promise<R>;
}

export interface Horloge {
  maintenant(): Date;
}

export interface GenerateurIdentifiants {
  nouveau(): Id;
}
