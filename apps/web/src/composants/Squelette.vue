<script setup lang="ts">
/** Une forme grise à la taille du contenu attendu. L'attente est annoncée par `EtatEcran`. */
defineProps<{ largeur: string; hauteur: string }>();
</script>

<template>
  <span class="squelette" aria-hidden="true" :style="{ width: largeur, height: hauteur }"></span>
</template>

<style scoped>
.squelette {
  display: block;
  max-width: 100%;
  background: var(--squelette);
  border-radius: var(--r1);
  animation: attente 1.4s ease-in-out infinite alternate;
}
@keyframes attente {
  to {
    opacity: 0.5;
  }
}
</style>
