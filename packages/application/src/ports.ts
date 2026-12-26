import type { ExemplaireVue, MembresVue, TypeOperation } from '@bedenator/contracts';
import type {
  CleAlbum,
  FicheAlbum,
  Id,
  Manquant,
  Role,
  SouhaitPourManquants,
} from '@bedenator/domain';

export type { TypeOperation } from '@bedenator/contracts';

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
  /**
   * Dans une écriture, un flux d'une autre bibliothèque est rendu vide. Dans une lecture, rien
   * n'est filtré : à l'appelant de vérifier `bibliothequeId`.
   */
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

export interface Contexte {
  auteurId: Id;
  bibliothequeId: Id;
  operationId: Id;
  typeOperation: TypeOperation;
}

export interface BibliothequeLue {
  version: number;
  membres: { compteId: Id; role: Role | 'ancien' }[];
  /** Ni révoquées ni acceptées ; peuvent être expirées. */
  invitations: MembresVue['invitations'];
  emplacements: { id: Id; nom: string; retire: boolean }[];
}

export interface SerieLue {
  id: Id;
  version: number;
  nom: string;
  suivie: boolean;
  manquants: (Manquant & { retire: boolean })[];
  ignores: number[];
}

export interface AlbumLu extends FicheAlbum {
  id: Id;
  version: number;
}

export interface ExemplaireLu extends ExemplaireVue {
  albumId: Id;
  retire: boolean;
}

export interface SouhaitLu {
  id: Id;
  version: number;
  albumId: Id;
  manquantId: Id | null;
  statut: SouhaitPourManquants['statut'] | 'abandonne';
}

export interface OperationLue {
  id: Id;
  auteurId: Id;
  type: TypeOperation;
  date: string;
  /** Texte donné à `definirResume`. */
  resume: string | null;
  /** Tous, du plus ancien au plus récent. */
  evenements: EvenementEnregistre[];
}

/**
 * Les listes sont triées par identifiant, donc de la plus ancienne création à la plus récente.
 * Elles gardent ce qui a été retiré, et le disent : l'historique doit encore pouvoir le nommer.
 */
export interface Vues {
  bibliotheque(b: Id): Promise<BibliothequeLue>;
  series(b: Id): Promise<SerieLue[]>;
  albums(b: Id): Promise<AlbumLu[]>;
  exemplaires(b: Id): Promise<ExemplaireLu[]>;
  souhaits(b: Id): Promise<SouhaitLu[]>;
  /** Les opérations ayant écrit avant `avantPosition`, de la plus récente à la plus ancienne. */
  historique(
    b: Id,
    page: { avantPosition?: number; nombre: number },
  ): Promise<OperationLue[]>;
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
  /** `texte` se lit après le nom de l'auteur : « a importé 236 BD ». */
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
