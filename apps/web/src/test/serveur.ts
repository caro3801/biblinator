import type { Compte, Moi } from '@bedenator/contracts';
import { afterEach, vi } from 'vitest';

export interface Appel {
  methode: string;
  chemin: string;
  corps: unknown;
}

type Reponse = 'coupure' | [statut: number, corps?: unknown];

/** Remplace le réseau : rend la liste des appels reçus, dans l'ordre. */
export function simulerServeur(repondre: (appel: Appel) => Reponse | Promise<Reponse>) {
  const appels: Appel[] = [];
  vi.stubGlobal('fetch', async (chemin: string, init: RequestInit = {}) => {
    const appel = {
      methode: init.method ?? 'GET',
      chemin,
      corps: init.body === undefined ? undefined : JSON.parse(init.body as string),
    };
    appels.push(appel);
    const reponse = await repondre(appel);
    if (reponse === 'coupure') throw new TypeError('Failed to fetch');
    const [status, corps] = reponse;
    return new Response(typeof corps === 'object' ? JSON.stringify(corps) : (corps as string), {
      status,
    });
  });
  return appels;
}

afterEach(() => vi.unstubAllGlobals());

export const B1 = '01900000-0000-7000-8000-0000000000b1';
export const B2 = '01900000-0000-7000-8000-0000000000b2';

export const ALICE: Compte = {
  id: '01900000-0000-7000-8000-0000000000c1',
  email: 'alice@exemple.fr',
  nom: 'Alice',
  admin: false,
};

export const moi = (role: 'membre' | 'invite' = 'membre'): Moi => ({
  compte: ALICE,
  bibliotheques: [{ id: B1, nom: 'Maison', role }],
});

export const SANS_SESSION: Reponse = [
  401,
  { code: 'SESSION_ABSENTE', message: 'Connectez-vous pour continuer.' },
];
