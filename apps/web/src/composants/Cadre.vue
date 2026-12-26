<script setup lang="ts">
import type { Avis } from '@bedenator/contracts';
import { computed } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import { session } from '../api/session.ts';
import { ENTREES_MENU } from '../routeur.ts';
import Bouton from './Bouton.vue';
import Message from './Message.vue';

const TEXTES_AVIS: Record<Avis, string> = {
  mot_de_passe_reinitialise:
    'Votre mot de passe a été changé avec un lien de réinitialisation. Si ce n’était pas vous, prévenez l’administrateur du site.',
};

const route = useRoute();
const bibliotheque = computed(() =>
  session.bibliotheques.find(({ id }) => id === route.params.bibliothequeId),
);
const entrees = computed(() =>
  ENTREES_MENU.filter(({ pourInvite }) => pourInvite || bibliotheque.value?.role === 'membre'),
);
</script>

<template>
  <div class="cadre" :class="{ 'avec-menu': bibliotheque }">
    <component :is="bibliotheque ? 'nav' : 'header'" :aria-label="bibliotheque && 'Menu'">
      <div class="logo"><i></i><i></i><i></i>Bédénator</div>
      <template v-if="bibliotheque">
        <RouterLink
          v-for="{ nom, titre } in entrees"
          :key="nom"
          :to="{ name: nom, params: { bibliothequeId: bibliotheque.id } }"
          >{{ titre }}</RouterLink
        >
      </template>
    </component>
    <div class="colonne">
      <main id="contenu">
        <div v-for="avis in session.avis" :key="avis" class="pile avis">
          <Message>{{ TEXTES_AVIS[avis] }}</Message>
          <Bouton @click="session.avis = session.avis.filter((a) => a !== avis)"
            >Masquer ce message</Bouton
          >
        </div>
        <slot />
      </main>
      <footer class="petit">
        Données : Bibliothèque nationale de France, Licence Ouverte
      </footer>
    </div>
  </div>
</template>

<style scoped>
.cadre {
  min-height: 100dvh;
  display: flex;
  flex-direction: column;
}
.colonne {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}
main {
  flex: 1;
  padding: var(--e4);
}
footer {
  padding: var(--e4);
}
.avis {
  margin-bottom: var(--e6);
}

.logo {
  font-weight: 800;
  font-size: var(--t-sous);
  display: flex;
  gap: var(--e2);
  align-items: center;
}
.logo i {
  width: 0.6rem;
  height: 0.85rem;
  border-radius: 2px;
  background: currentColor;
}
.logo i + i {
  margin-left: -0.3rem;
}
.logo i:nth-child(3) {
  background: none;
  border: 1.5px dashed currentColor;
}

header {
  background: var(--nuit);
  color: var(--sur-fonce);
  padding: var(--e3) var(--e4);
}

nav {
  order: 2;
  position: sticky;
  bottom: 0;
  height: var(--menu-bas);
  display: flex;
  background: var(--nuit);
  color: var(--sur-fonce);
}
nav .logo {
  display: none;
}
nav a {
  flex: 1 1 auto;
  display: grid;
  place-items: center;
  color: inherit;
  text-decoration: none;
  font-size: var(--t-menu);
  letter-spacing: -0.01em;
}
nav a[aria-current] {
  font-weight: 700;
  background: var(--surface);
  color: var(--nuit);
  border-top: 1px solid var(--nuit);
}

@media (min-width: 1024px) {
  .avec-menu {
    flex-direction: row;
  }
  nav {
    order: 0;
    top: 0;
    height: 100dvh;
    flex: none;
    flex-direction: column;
    width: var(--menu-gauche);
    padding: var(--e6) var(--e3);
    gap: var(--e1);
  }
  nav .logo {
    display: flex;
    margin: 0 var(--e2) var(--e6);
  }
  nav a {
    flex: none;
    place-items: center start;
    min-height: var(--cible);
    font-size: var(--t-corps);
    padding: 0 var(--e3);
    border-radius: var(--r2);
  }
  nav a[aria-current] {
    border: 0;
  }
  nav a:not([aria-current]):hover {
    background: var(--nuit-survol);
  }
  main {
    padding: var(--e6) var(--e8);
  }
  footer,
  header {
    padding-inline: var(--e8);
  }
}
</style>
