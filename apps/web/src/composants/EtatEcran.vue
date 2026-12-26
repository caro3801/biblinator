<script setup lang="ts">
import Bouton from './Bouton.vue';
import Message from './Message.vue';

/** Les états que tout écran doit couvrir. `partiel` : le contenu, sans une partie des données. */
defineProps<{
  etat: 'chargement' | 'erreur' | 'vide' | 'partiel' | 'pret';
  /** Phrase des états `erreur` et `partiel`. */
  message?: string | undefined;
}>();
defineEmits<{ reessayer: [] }>();
</script>

<template>
  <div v-if="etat === 'chargement'" class="pile">
    <span role="status" class="pour-lecteur">Chargement…</span>
    <slot name="squelette" />
  </div>
  <slot v-else-if="etat === 'vide'" name="vide" />
  <template v-else>
    <div v-if="etat !== 'pret'" class="pile incident">
      <Message :ton="etat === 'erreur' ? 'erreur' : 'information'">{{ message }}</Message>
      <Bouton @click="$emit('reessayer')">Réessayer</Bouton>
    </div>
    <slot v-if="etat !== 'erreur'" />
  </template>
</template>

<style scoped>
.incident {
  margin-bottom: var(--e6);
}
</style>
