import {
  createRouter,
  type RouteLocationNormalized,
  type RouteRecordRaw,
  type RouterHistory,
} from 'vue-router';
import type { ErreurApi } from './api/client.ts';
import { chargerMoi, session } from './api/session.ts';
import PageSimple from './ecrans/PageSimple.vue';

declare module 'vue-router' {
  interface RouteMeta {
    titre?: string;
    /** Accessible sans être connecté. */
    publique?: boolean;
    /** Dans le menu, et refusé aux invités si `membre`. */
    menu?: 'tous' | 'membre';
  }
}

/** Écran dont la tâche n'est pas encore faite. */
const provisoire = (nom: string, titre: string, menu: 'tous' | 'membre'): RouteRecordRaw => ({
  path: `/b/:bibliothequeId/${nom}`,
  name: nom,
  component: PageSimple,
  props: { titre, texte: 'Cet écran arrive bientôt.' },
  meta: { titre, menu },
});

/** Dans l'ordre du menu. */
const ECRANS = [
  provisoire('collection', 'Collection', 'tous'),
  provisoire('manquants', 'Manquants', 'membre'),
  provisoire('souhaits', 'Souhaits', 'membre'),
  provisoire('historique', 'Historique', 'membre'),
  provisoire('bibliotheque', 'Bibliothèque', 'membre'),
];

export const ENTREES_MENU = ECRANS.map(({ name, meta }) => ({
  nom: name as string,
  titre: meta!.titre!,
  pourInvite: meta!.menu === 'tous',
}));

const accueil = () => {
  const [premiere] = session.bibliotheques;
  return premiere ? { name: 'collection', params: { bibliothequeId: premiere.id } } : true;
};

async function verifierAcces(vers: RouteLocationNormalized) {
  if (vers.meta.publique) return true;
  // sans bibliothèque, la liste est relue : une invitation a pu être acceptée depuis
  if (!session.compte || (vers.name === 'accueil' && session.bibliotheques.length === 0)) {
    try {
      await chargerMoi();
    } catch (cause) {
      if ((cause as ErreurApi).code !== 'SESSION_ABSENTE') throw cause;
      return { name: 'connexion', query: { retour: vers.fullPath } };
    }
  }

  const { bibliothequeId } = vers.params;
  if (!bibliothequeId) return true;
  const bibliotheque = session.bibliotheques.find(({ id }) => id === bibliothequeId);
  if (!bibliotheque) return { name: 'accueil' };
  if (bibliotheque.role === 'invite' && vers.meta.menu === 'membre') {
    return { name: 'collection', params: { bibliothequeId } };
  }
  return true;
}

export function creerRouteur(history: RouterHistory) {
  const routeur = createRouter({
    history,
    scrollBehavior: (_vers, _depuis, position) => position ?? { top: 0 },
    routes: [
      {
        path: '/',
        name: 'accueil',
        component: PageSimple,
        beforeEnter: accueil,
        props: {
          titre: 'Aucune bibliothèque',
          texte:
            'Vous ne faites partie d’aucune bibliothèque. Demandez une invitation à un de ses membres.',
        },
        meta: { titre: 'Aucune bibliothèque' },
      },
      ...ECRANS,
      {
        path: '/connexion',
        name: 'connexion',
        component: () => import('./ecrans/Connexion.vue'),
        meta: { titre: 'Se connecter', publique: true },
      },
      {
        path: '/invitation/:jeton',
        component: () => import('./ecrans/Invitation.vue'),
        props: true,
        meta: { titre: 'Invitation', publique: true },
      },
      {
        path: '/reinitialisation/:jeton',
        component: () => import('./ecrans/Reinitialisation.vue'),
        props: true,
        meta: { titre: 'Nouveau mot de passe', publique: true },
      },
      ...(import.meta.env.DEV
        ? [
            {
              path: '/galerie',
              name: 'galerie',
              component: () => import('./ecrans/Galerie.vue'),
              meta: { titre: 'Galerie', publique: true },
            },
          ]
        : []),
      {
        path: '/:reste(.*)*',
        component: PageSimple,
        props: {
          titre: 'Page introuvable',
          texte: 'Cette adresse ne mène à rien. Vérifiez-la, ou revenez à la collection.',
          retour: true,
        },
        meta: { titre: 'Page introuvable', publique: true },
      },
    ],
  });
  routeur.beforeEach(verifierAcces);
  return routeur;
}
