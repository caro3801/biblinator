<script setup lang="ts">
import { nextTick, shallowRef } from 'vue';
import { type RouteLocationNormalized, RouterView, useRouter } from 'vue-router';
import { ErreurApi } from './api/client.ts';
import { reconnexion } from './api/reconnexion.ts';
import { session } from './api/session.ts';
import Annulation from './composants/Annulation.vue';
import Cadre from './composants/Cadre.vue';
import Dialogue from './composants/Dialogue.vue';
import EtatEcran from './composants/EtatEcran.vue';
import FormulaireConnexion from './composants/FormulaireConnexion.vue';
import Squelette from './composants/Squelette.vue';
import { focaliserEcran } from './focus.ts';

const routeur = useRouter();

/** Écran demandé mais impossible à ouvrir : site injoignable, au démarrage ou plus tard. */
const panne = shallowRef<{ message: string; vers: RouteLocationNormalized } | null>(null);

routeur.onError((erreur, vers) => {
  const message =
    erreur instanceof ErreurApi
      ? erreur.message
      : 'Cet écran n’a pas pu être chargé. Vérifiez votre connexion, puis réessayez.';
  panne.value = { message, vers };
});

routeur.afterEach(async (vers, depuis, echec) => {
  if (echec) return;
  panne.value = null;
  document.title = [vers.meta.titre, 'Bédénator'].filter(Boolean).join(' · ');
  // au premier écran, le navigateur annonce déjà la page
  if (depuis.matched.length === 0 || vers.path === depuis.path) return;
  await nextTick();
  focaliserEcran();
});
</script>

<template>
  <Cadre>
    <EtatEcran
      v-if="panne"
      etat="erreur"
      :message="panne.message"
      @reessayer="routeur.push(panne.vers.fullPath)"
    />
    <EtatEcran v-else-if="$route.matched.length === 0" etat="chargement">
      <template #squelette>
        <Squelette largeur="12rem" hauteur="2rem" />
        <Squelette largeur="100%" hauteur="2.75rem" />
        <Squelette largeur="100%" hauteur="2.75rem" />
      </template>
    </EtatEcran>
    <RouterView v-else />
  </Cadre>
  <Annulation />
  <Dialogue v-if="reconnexion" titre="Se reconnecter" @fermer="reconnexion.terminer(false)">
    <p>Votre session a expiré. Reconnectez-vous pour continuer : votre saisie est conservée.</p>
    <FormulaireConnexion :email="session.compte?.email" @connecte="reconnexion.terminer(true)" />
  </Dialogue>
</template>
