import { flushPromises, mount } from '@vue/test-utils';
import { afterEach } from 'vitest';
import type { Component } from 'vue';
import { createMemoryHistory } from 'vue-router';
import App from '../App.vue';
import { session } from '../api/session.ts';
import { proposition } from '../composants/annulation.ts';
import { creerRouteur } from '../routeur.ts';

// chargés d'avance : les tests n'ont pas à attendre la lecture des écrans à la demande
await Promise.all(Object.values(import.meta.glob('../ecrans/*.vue')).map((lire) => lire()));

let demonter = () => {};

/** Ouvre le site à cette adresse. `essai` : un écran de plus, à l'adresse `/essai`. */
export async function ouvrir(chemin: string, essai?: Component) {
  const historique = createMemoryHistory();
  historique.replace(chemin);
  const routeur = creerRouteur(historique);
  if (essai) routeur.addRoute({ path: '/essai', component: essai });
  const app = mount(App, { global: { plugins: [routeur] }, attachTo: document.body });
  demonter = () => app.unmount();
  await stabiliser();
  const bouton = (texte: string) => {
    const trouve = app.findAll('button').find((b) => b.text() === texte);
    if (!trouve) throw new Error(`Pas de bouton « ${texte} » dans : ${app.text()}`);
    return trouve;
  };
  const champ = (etiquette: string) => {
    const label = app.findAll('label').find((l) => l.text() === etiquette);
    if (!label) throw new Error(`Pas de champ « ${etiquette} » dans : ${app.text()}`);
    return app.get<HTMLInputElement>(`[id="${label.attributes('for')}"]`);
  };
  return { app, routeur, bouton, champ };
}

/** Laisse finir la navigation et les requêtes simulées. */
export async function stabiliser() {
  for (let i = 0; i < 5; i++) await flushPromises();
}

afterEach(() => {
  demonter();
  demonter = () => {};
  Object.assign(session, { compte: null, bibliotheques: [], avis: [] });
  proposition.value = null;
});
