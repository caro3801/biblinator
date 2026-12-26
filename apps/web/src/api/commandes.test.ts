// @vitest-environment happy-dom
import { flushPromises, mount } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';
import { defineComponent, h } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';
import { B2, simulerServeur } from '../test/serveur.ts';
import { useCommande } from './commandes.ts';

const UUID_V7 = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

async function monter(recharger?: () => Promise<void>) {
  const Ecran = defineComponent({
    setup: () => useCommande(recharger ? { recharger } : {}),
    render() {
      return h('p', this.erreur?.message);
    },
  });
  const routeur = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/b/:bibliothequeId/collection', component: Ecran }],
  });
  await routeur.push(`/b/${B2}/collection`);
  const ecran = mount(Ecran, { global: { plugins: [routeur] } });
  return Object.assign(ecran.vm, { texte: () => ecran.text() });
}

const ajouter = (nom: string) => ({ type: 'AjouterEmplacement', nom }) as const;
const operations = (appels: { corps: unknown }[]) =>
  appels.map(({ corps }) => (corps as { operationId: string }).operationId);

describe('useCommande', () => {
  it('envoie la commande à la bibliothèque affichée, avec un operationId UUID v7', async () => {
    const appels = simulerServeur(() => [200, { ids: { emplacementId: 'e1' } }]);
    const commande = await monter();

    expect(await commande.envoyer(ajouter('Bureau'))).toEqual({ ids: { emplacementId: 'e1' } });

    expect(appels).toEqual([
      {
        methode: 'POST',
        chemin: `/api/bibliotheques/${B2}/commandes`,
        corps: {
          type: 'AjouterEmplacement',
          nom: 'Bureau',
          operationId: expect.stringMatching(UUID_V7),
        },
      },
    ]);
  });

  it('renvoyée après une coupure, la même commande garde son operationId', async () => {
    let coupe = true;
    const appels = simulerServeur(() => (coupe ? 'coupure' : [200, { ids: {} }]));
    const commande = await monter();

    await expect(commande.envoyer(ajouter('Bureau'))).rejects.toMatchObject({ code: 'RESEAU' });
    expect(commande.erreur?.code).toBe('RESEAU');
    expect(commande.enCours).toBe(false);
    coupe = false;
    await commande.envoyer(ajouter('Bureau'));

    const [premier, second] = operations(appels);
    expect(second).toBe(premier);
    expect(commande.erreur).toBeNull();
  });

  it('une commande réussie puis refaite, ou une commande différente, est une autre opération', async () => {
    let coupe = false;
    const appels = simulerServeur(() => (coupe ? 'coupure' : [200, { ids: {} }]));
    const commande = await monter();

    await commande.envoyer(ajouter('Bureau'));
    coupe = true;
    await commande.envoyer(ajouter('Bureau')).catch(() => {});
    coupe = false;
    await commande.envoyer(ajouter('Salon'));

    expect(new Set(operations(appels)).size).toBe(3);
  });

  it('un double clic n’envoie qu’une requête', async () => {
    const appels = simulerServeur(() => [200, { ids: {} }]);
    const commande = await monter();

    const deux = [commande.envoyer(ajouter('Bureau')), commande.envoyer(ajouter('Bureau'))];
    expect(commande.enCours).toBe(true);
    await Promise.all(deux);

    expect(appels).toHaveLength(1);
    expect(commande.enCours).toBe(false);
  });

  it('CONFLIT_VERSION : la phrase dit ce qui s’est passé et l’écran est rechargé', async () => {
    simulerServeur(() => [409, { code: 'CONFLIT_VERSION', message: 'conflit' }]);
    const recharger = vi.fn(async () => {});
    const commande = await monter(recharger);

    await commande.envoyer(ajouter('Bureau')).catch(() => {});
    await flushPromises();

    expect(recharger).toHaveBeenCalledOnce();
    expect(commande.texte()).toBe('Cette fiche a changé entre-temps.');
  });
});
