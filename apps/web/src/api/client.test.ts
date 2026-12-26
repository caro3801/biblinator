import { afterEach, describe, expect, it } from 'vitest';
import { SANS_SESSION, simulerServeur } from '../test/serveur.ts';
import { api } from './client.ts';
import { reconnexion } from './reconnexion.ts';

const tick = () => new Promise((resoudre) => setTimeout(resoudre));

afterEach(() => reconnexion.value?.terminer(false));

describe('api', () => {
  it('rend le corps de la réponse, ou rien pour un 204', async () => {
    const appels = simulerServeur(({ methode }) => (methode === 'GET' ? [200, { a: 1 }] : [204]));

    expect(await api.lire('/api/x')).toEqual({ a: 1 });
    expect(await api.envoyer('DELETE', '/api/x')).toBeUndefined();
    expect(appels).toEqual([
      { methode: 'GET', chemin: '/api/x', corps: undefined },
      { methode: 'DELETE', chemin: '/api/x', corps: undefined },
    ]);
  });

  it('une erreur du serveur garde son code, sa phrase et ses détails', async () => {
    simulerServeur(() => [
      409,
      { code: 'ALBUM_SEMBLABLE', message: 'Vous avez déjà cette BD.', details: { albums: ['a1'] } },
    ]);

    await expect(api.lire('/api/x')).rejects.toMatchObject({
      code: 'ALBUM_SEMBLABLE',
      message: 'Vous avez déjà cette BD.',
      details: { albums: ['a1'] },
    });
  });

  it('une coupure donne une phrase qui dit quoi faire', async () => {
    simulerServeur(() => 'coupure');
    await expect(api.lire('/api/x')).rejects.toMatchObject({
      code: 'RESEAU',
      message: 'Le site ne répond pas. Vérifiez votre connexion, puis réessayez.',
    });
  });

  it.each([
    ['page d’erreur d’un relais', 502],
    ['page d’un portail wifi', 200],
  ])('%s : erreur inattendue, jamais un résultat', async (_cas, statut) => {
    simulerServeur(() => [statut, '<html></html>']);
    await expect(api.lire('/api/x')).rejects.toMatchObject({
      code: 'INATTENDUE',
      message: 'Le site a rencontré un problème. Réessayez dans un instant.',
    });
  });

  it('session absente : la requête attend la reconnexion, puis repart seule', async () => {
    let connecte = false;
    simulerServeur(() => (connecte ? [200, { a: 1 }] : SANS_SESSION));

    const lectures = Promise.all([api.lire('/api/x'), api.lire('/api/y')]);
    await tick();
    expect(reconnexion.value).not.toBeNull();
    connecte = true;
    reconnexion.value!.terminer(true);

    expect(await lectures).toEqual([{ a: 1 }, { a: 1 }]);
    expect(reconnexion.value).toBeNull();
  });

  it('reconnexion abandonnée : la requête échoue', async () => {
    simulerServeur(() => SANS_SESSION);
    const lecture = api.lire('/api/x');
    const echec = expect(lecture).rejects.toMatchObject({ code: 'SESSION_ABSENTE' });
    await tick();
    reconnexion.value!.terminer(false);
    await echec;
  });

  it('un mot de passe faux n’est pas une session absente', async () => {
    simulerServeur(() => [401, { code: 'IDENTIFIANTS_INVALIDES', message: 'Faux.' }]);
    await expect(api.envoyer('POST', '/api/session', {})).rejects.toMatchObject({
      code: 'IDENTIFIANTS_INVALIDES',
    });
    expect(reconnexion.value).toBeNull();
  });
});
