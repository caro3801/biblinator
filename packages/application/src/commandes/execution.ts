import type { Commande, ResultatCommande } from '@bedenator/contracts';
import type { Id } from '@bedenator/domain';
import type { Vues } from '../ports.ts';
import type { Agregats } from './agregats.ts';

/** Ce dont une commande dispose, une fois son auteur reconnu comme membre. */
export interface Execution {
  bibliothequeId: Id;
  bibliotheque: Awaited<ReturnType<Agregats['bibliotheque']['trouver']>>;
  agregats: Agregats;
  vues: Vues;
  /** Instant de la commande, au format ISO. */
  maintenant: string;
  nouvelId(): Id;
}

export type Ids = ResultatCommande['ids'];

export type CommandeDe<Type extends Commande['type']> = Extract<Commande, { type: Type }>;
