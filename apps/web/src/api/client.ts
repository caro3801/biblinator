import type { CorpsErreur } from '@bedenator/contracts';
import { demanderReconnexion } from './reconnexion.ts';

export class ErreurApi extends Error {
  override name = 'ErreurApi';
  readonly code: CorpsErreur['code'] | 'RESEAU';
  readonly details: Record<string, unknown> | undefined;

  constructor({ code, message, details }: Omit<CorpsErreur, 'code'> & { code: ErreurApi['code'] }) {
    super(message);
    this.code = code;
    this.details = details;
  }
}

const inattendue = () =>
  new ErreurApi({
    code: 'INATTENDUE',
    message: 'Le site a rencontré un problème. Réessayez dans un instant.',
  });

export interface OptionsRequete {
  /** `false` : une session absente est une réponse comme une autre, sans dialogue. */
  reconnecter?: boolean;
}

async function requete<T>(
  methode: string,
  chemin: string,
  corps?: unknown,
  { reconnecter = true }: OptionsRequete = {},
): Promise<T> {
  const init: RequestInit = { method: methode };
  if (corps !== undefined) {
    init.headers = { 'Content-Type': 'application/json' };
    init.body = JSON.stringify(corps);
  }

  for (;;) {
    let statut: number;
    let texte: string;
    try {
      const reponse = await fetch(chemin, init);
      statut = reponse.status;
      texte = await reponse.text();
    } catch {
      throw new ErreurApi({
        code: 'RESEAU',
        message: 'Le site ne répond pas. Vérifiez votre connexion, puis réessayez.',
      });
    }

    let contenu: unknown;
    try {
      contenu = texte === '' ? undefined : JSON.parse(texte);
    } catch {
      throw inattendue();
    }
    if (statut >= 200 && statut < 300) return contenu as T;

    const erreur = contenu as CorpsErreur | undefined;
    if (!erreur?.code) throw inattendue();
    const sessionAbsente = statut === 401 && erreur.code !== 'IDENTIFIANTS_INVALIDES';
    if (!sessionAbsente || !reconnecter || !(await demanderReconnexion())) {
      throw new ErreurApi(erreur);
    }
  }
}

/** Toute requête échoue avec une `ErreurApi`, dont le message peut être montré tel quel. */
export const api = {
  lire: <T>(chemin: string, options?: OptionsRequete) =>
    requete<T>('GET', chemin, undefined, options),
  envoyer: <T = void>(
    methode: 'POST' | 'PUT' | 'DELETE',
    chemin: string,
    corps?: unknown,
    options?: OptionsRequete,
  ) => requete<T>(methode, chemin, corps, options),
};
