<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, useId, useTemplateRef } from 'vue';
import { focaliserEcran } from '../focus.ts';
import Bouton from './Bouton.vue';

/** Ouvert tant qu'il est monté. `fermer` est une demande : l'écran décide de le démonter ou non. */
defineProps<{ titre: string }>();
const emit = defineEmits<{ fermer: [] }>();

const id = useId();
const dialogue = useTemplateRef('dialogue');
let ouvreur: Element | null = null;
let monte = true;

onMounted(() => {
  ouvreur = document.activeElement;
  dialogue.value!.showModal();
});

onBeforeUnmount(() => {
  monte = false;
  dialogue.value!.close();
  if (ouvreur instanceof HTMLElement && ouvreur !== document.body && ouvreur.isConnected) {
    ouvreur.focus();
  } else {
    focaliserEcran();
  }
});

/** Un second Échap ferme le dialogue sans demander : le rouvrir si l'écran le garde. */
async function fermeParLeNavigateur() {
  if (!monte) return;
  emit('fermer');
  await nextTick();
  if (monte && !dialogue.value!.open) dialogue.value!.showModal();
}
</script>

<template>
  <dialog
    ref="dialogue"
    :aria-labelledby="id"
    @cancel.prevent="emit('fermer')"
    @close="fermeParLeNavigateur"
  >
    <div class="pile">
      <h2 :id="id">{{ titre }}</h2>
      <slot />
      <Bouton class="fermer" @click="emit('fermer')">Fermer</Bouton>
    </div>
  </dialog>
</template>

<style scoped>
dialog {
  margin: auto;
  width: min(100% - 2 * var(--e4), 30rem);
  max-height: calc(100dvh - 2 * var(--e4));
  overflow: auto;
  border: 0;
  border-radius: var(--r2);
  padding: var(--e6) var(--e4);
  color: var(--texte);
  background: var(--fond);
  box-shadow: 0 0.5rem 1.5rem var(--ombre);
}
dialog::backdrop {
  background: var(--voile);
}
</style>
