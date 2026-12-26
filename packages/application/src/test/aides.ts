import type { Id } from '@bedenator/domain';
import type { GenerateurIdentifiants, Horloge } from '../ports.ts';

const enUuid = (prefixe: string, n: number): Id =>
  `${prefixe}-0000-7000-8000-${n.toString(16).padStart(12, '0')}`;

/** Identifiant fixe, jamais rendu par `identifiantsEnSerie`. */
export const uuid = (n: number): Id => enUuid('01900000', n);

export function identifiantsEnSerie(): GenerateurIdentifiants {
  let n = 0;
  return { nouveau: () => enUuid('01910000', ++n) };
}

export const MAINTENANT = '2026-12-26T10:00:00.000Z';

export const horlogeFixe: Horloge = { maintenant: () => new Date(MAINTENANT) };
