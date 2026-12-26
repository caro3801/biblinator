import type { Id } from '@bedenator/domain';
import type { EvenementEnregistre, TypeOperation } from '../ports.ts';

export interface Operation {
  id: Id;
  bibliothequeId: Id;
  auteurId: Id;
  type: TypeOperation;
  date: string;
  resume: { texte: string; empreinte?: string } | null;
  resultat: unknown;
}

export interface Journal {
  evenements: EvenementEnregistre[];
  operations: Map<Id, Operation>;
}
