<script setup lang="ts">
import Bouton from '../composants/Bouton.vue';

defineProps<{ titre: string; texte: string; retour?: boolean }>();
</script>

<template>
  <div class="pile">
    <h1>{{ titre }}</h1>
    <p>{{ texte }}</p>
    <Bouton v-if="retour" vers="/">Voir la collection</Bouton>
  </div>
</template>
