<script setup lang="ts">
import { nextTick, onBeforeUnmount, reactive, ref, watch } from 'vue';
import { focaliserEcran } from '../focus.ts';
import { proposition } from './annulation.ts';

const DUREE = 10_000;

const retenu = reactive({ focus: false, pointeur: false });
const enCours = ref(false);
const echec = ref('');
const annulee = ref(false);
let minuterie: ReturnType<typeof setTimeout> | undefined;

function relancer() {
  clearTimeout(minuterie);
  if (proposition.value && !retenu.focus && !retenu.pointeur && !enCours.value) {
    minuterie = setTimeout(() => (proposition.value = null), DUREE);
  }
}

watch(retenu, relancer, { flush: 'sync' });
watch(
  proposition,
  (nouvelle) => {
    echec.value = '';
    if (nouvelle) annulee.value = false;
    else Object.assign(retenu, { focus: false, pointeur: false });
    relancer();
  },
  { immediate: true },
);
onBeforeUnmount(() => clearTimeout(minuterie));

async function annuler() {
  const choisie = proposition.value;
  if (!choisie || enCours.value) return;
  enCours.value = true;
  echec.value = '';
  try {
    await choisie.annuler();
    // une autre action a pu être proposée entre-temps : elle reste
    if (proposition.value === choisie) {
      const avaitLeFocus = retenu.focus;
      proposition.value = null;
      annulee.value = true;
      await nextTick();
      if (avaitLeFocus) focaliserEcran();
    }
  } catch (cause) {
    if (proposition.value === choisie) echec.value = (cause as Error).message;
  } finally {
    enCours.value = false;
    relancer();
  }
}
</script>

<template>
  <!-- La zone existe avant le message : sans cela, beaucoup de lecteurs d'écran ne le disent pas. -->
  <div role="status">
    <span v-if="annulee" class="pour-lecteur">Action annulée.</span>
    <div
      v-if="proposition"
      class="annulation"
      @focusin="retenu.focus = true"
      @focusout="retenu.focus = false"
      @pointerenter="retenu.pointeur = true"
      @pointerleave="retenu.pointeur = false"
    >
      <span>{{ proposition.texte }}<template v-if="echec"> Erreur : {{ echec }}</template></span>
      <button type="button" :aria-busy="enCours || undefined" @click="annuler">
        {{ enCours ? 'Annulation en cours…' : echec ? 'Réessayer' : 'Annuler' }}
      </button>
    </div>
  </div>
</template>

<style scoped>
.annulation {
  position: fixed;
  z-index: 1;
  left: var(--e3);
  right: var(--e3);
  bottom: calc(var(--menu-bas) + var(--e3));
  background: var(--texte);
  color: var(--sur-fonce);
  border-radius: var(--r2);
  padding: var(--e1) var(--e2) var(--e1) var(--e4);
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: var(--e4);
  box-shadow: 0 0.5rem 1.5rem var(--ombre);
}
button {
  background: none;
  border: 0;
  color: inherit;
  font-weight: 700;
  text-decoration: underline;
  min-height: var(--cible);
  padding: 0 var(--e3);
  cursor: pointer;
}
@media (min-width: 1024px) {
  .annulation {
    left: calc(var(--menu-gauche) + var(--e8));
    right: auto;
    min-width: 22rem;
    bottom: var(--e6);
  }
}
</style>
