// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import { defineComponent, ref } from 'vue';
import { createMemoryHistory } from 'vue-router';
import { api } from './api/client.ts';
import { creerRouteur } from './routeur.ts';
import { ouvrir, stabiliser } from './test/app.ts';
import { B1, B2, ALICE, moi, SANS_SESSION, simulerServeur } from './test/serveur.ts';

const menu = (app: Awaited<ReturnType<typeof ouvrir>>['app']) =>
  app.findAll('nav a').map((lien) => lien.text());

describe('démarrage', () => {
  it('ouvre la collection de la première bibliothèque, avec tout le menu pour un membre', async () => {
    simulerServeur(() => [200, moi()]);
    const { app, routeur } = await ouvrir('/');

    expect(routeur.currentRoute.value.fullPath).toBe(`/b/${B1}/collection`);
    expect(menu(app)).toEqual(['Collection', 'Manquants', 'Souhaits', 'Historique', 'Bibliothèque']);
    expect(app.get('nav [aria-current=page]').text()).toBe('Collection');
    expect(app.get('h1').text()).toBe('Collection');
    expect(document.title).toBe('Collection · Bédénator');
    expect(app.get('footer').text()).toBe(
      'Données : Bibliothèque nationale de France, Licence Ouverte',
    );
  });

  it('un invité ne voit que Collection, et les autres adresses l’y ramènent', async () => {
    simulerServeur(() => [200, moi('invite')]);
    const { app, routeur } = await ouvrir(`/b/${B1}/historique`);

    expect(menu(app)).toEqual(['Collection']);
    expect(routeur.currentRoute.value.fullPath).toBe(`/b/${B1}/collection`);
  });

  it('le rôle est celui de la bibliothèque affichée, pas celui de la première', async () => {
    const { compte, bibliotheques } = moi();
    simulerServeur(() => [
      200,
      { compte, bibliotheques: [...bibliotheques, { id: B2, nom: 'Amis', role: 'invite' }] },
    ]);
    const { app } = await ouvrir(`/b/${B2}/collection`);
    expect(menu(app)).toEqual(['Collection']);
  });

  it('une bibliothèque qui n’est pas la sienne ramène à l’accueil', async () => {
    simulerServeur(() => [200, moi()]);
    const { routeur } = await ouvrir(`/b/${B2}/collection`);
    expect(routeur.currentRoute.value.fullPath).toBe(`/b/${B1}/collection`);
  });

  it('sans bibliothèque, dit quoi faire', async () => {
    simulerServeur(() => [200, { compte: ALICE, bibliotheques: [] }]);
    const { app } = await ouvrir('/');
    expect(app.get('main').text()).toContain('Demandez une invitation');
  });

  it('sans bibliothèque, la liste est relue avant de le redire', async () => {
    let rejointe = false;
    simulerServeur(() => [200, rejointe ? moi() : { compte: ALICE, bibliotheques: [] }]);
    const { routeur } = await ouvrir('/');
    await routeur.push('/nulle-part');
    rejointe = true;
    await routeur.push('/');
    expect(routeur.currentRoute.value.fullPath).toBe(`/b/${B1}/collection`);
  });

  it('site injoignable : le dit, et « Réessayer » ouvre l’écran demandé', async () => {
    let coupe = true;
    simulerServeur(() => (coupe ? 'coupure' : [200, moi()]));
    const { app, bouton, routeur } = await ouvrir(`/b/${B1}/souhaits`);

    expect(app.get('[role=alert]').text()).toContain('Le site ne répond pas.');
    coupe = false;
    await bouton('Réessayer').trigger('click');
    await stabiliser();

    expect(routeur.currentRoute.value.fullPath).toBe(`/b/${B1}/souhaits`);
    expect(app.get('h1').text()).toBe('Souhaits');
  });

  it('changer d’écran place le focus sur son titre', async () => {
    simulerServeur(() => [200, moi()]);
    const { app } = await ouvrir('/');
    await app.findAll('nav a')[1]!.trigger('click');
    await stabiliser();

    expect(document.activeElement?.tagName).toBe('H1');
    expect(document.activeElement?.textContent).toBe('Manquants');
  });

  it('une adresse inconnue le dit', async () => {
    simulerServeur(() => [200, moi()]);
    const { app } = await ouvrir('/nulle-part');
    expect(app.get('h1').text()).toBe('Page introuvable');
  });
});

describe('session expirée', () => {
  const Essai = defineComponent({
    setup() {
      const saisie = ref('');
      const resultat = ref('');
      const envoyer = async () => {
        try {
          resultat.value = (await api.lire<{ mot: string }>('/api/essai')).mot;
        } catch (erreur) {
          resultat.value = (erreur as Error).message;
        }
      };
      return { saisie, resultat, envoyer };
    },
    template: `<h1>Essai</h1><input id="saisie" v-model="saisie">
      <button id="envoyer" @click="envoyer">Envoyer</button><p id="resultat">{{ resultat }}</p>`,
  });

  function serveur() {
    const etat = { connecte: false };
    const appels = simulerServeur(({ chemin, corps }) => {
      if (chemin === '/api/moi') return [200, moi()];
      if (chemin === '/api/session') {
        if ((corps as { motDePasse: string }).motDePasse !== 'le bon mot de passe') {
          return [401, { code: 'IDENTIFIANTS_INVALIDES', message: 'Mot de passe faux.' }];
        }
        etat.connecte = true;
        return [200, { compte: ALICE, avis: [] }];
      }
      return etat.connecte ? [200, { mot: 'reçu' }] : SANS_SESSION;
    });
    return appels;
  }

  it('le dialogue s’ouvre par-dessus l’écran, garde la saisie, et la requête repart', async () => {
    const appels = serveur();
    const { app, bouton, champ } = await ouvrir('/essai', Essai);
    const saisie = app.get<HTMLInputElement>('#saisie');
    await saisie.setValue('Okko');
    await app.get('#envoyer').trigger('click');
    await stabiliser();

    expect(app.get('dialog').text()).toContain('Votre session a expiré');
    expect(app.get('#saisie').element).toBe(saisie.element);
    expect(champ('E-mail').element.value).toBe(ALICE.email);
    expect(champ('E-mail').attributes()).toHaveProperty('readonly');

    await champ('Mot de passe').setValue('un mauvais');
    await app.get('dialog form').trigger('submit');
    await stabiliser();
    expect(app.get('dialog [role=alert]').text()).toContain('Mot de passe faux.');
    expect(app.findAll('dialog')).toHaveLength(1);

    await champ('Mot de passe').setValue('le bon mot de passe');
    await app.get('dialog form').trigger('submit');
    await stabiliser();

    expect(app.find('dialog').exists()).toBe(false);
    expect(app.get('#saisie').element).toBe(saisie.element);
    expect(saisie.element.value).toBe('Okko');
    expect(app.get('#resultat').text()).toBe('reçu');
    expect(appels.filter(({ chemin }) => chemin === '/api/essai')).toHaveLength(2);
    expect(bouton('Envoyer').exists()).toBe(true);
  });

  it('fermer le dialogue laisse l’écran en place, avec l’erreur', async () => {
    serveur();
    const { app, bouton } = await ouvrir('/essai', Essai);
    await app.get('#envoyer').trigger('click');
    await stabiliser();
    await bouton('Fermer').trigger('click');
    await stabiliser();

    expect(app.find('dialog').exists()).toBe(false);
    expect(app.get('#resultat').text()).toBe('Connectez-vous pour continuer.');
  });
});

describe('galerie', () => {
  const existe = () => creerRouteur(createMemoryHistory()).hasRoute('galerie');

  it('n’est servie qu’en développement', () => {
    vi.stubEnv('DEV', true);
    expect(existe()).toBe(true);
    vi.stubEnv('DEV', false);
    expect(existe()).toBe(false);
    vi.unstubAllEnvs();
  });

  it('montre chaque composant de base', async () => {
    simulerServeur(() => SANS_SESSION);
    const { app } = await ouvrir('/galerie');
    expect(app.findAll('main h2').map((titre) => titre.text())).toEqual([
      'Boutons',
      'Champs',
      'Messages',
      'Annulation',
      'Attente et états d’un écran',
      'Dialogue et lien unique',
      'Textes',
    ]);
  });
});
