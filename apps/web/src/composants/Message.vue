<script setup lang="ts">
import IconeErreur from './IconeErreur.vue';

const { ton = 'information' } = defineProps<{ ton?: 'information' | 'reussite' | 'erreur' }>();
</script>

<template>
  <div class="message" :class="ton" :role="ton === 'erreur' ? 'alert' : 'status'">
    <b v-if="ton === 'erreur'" class="mot"><IconeErreur />Erreur. </b><slot />
  </div>
</template>

<style scoped>
.message {
  border-left: 4px solid var(--nuit);
  background: var(--nuit-clair);
  padding: var(--e3) var(--e4);
  border-radius: 0 var(--r2) var(--r2) 0;
}
.reussite {
  border-color: var(--reussite);
  background: var(--reussite-fond);
}
.erreur {
  border-color: var(--erreur);
  background: var(--erreur-fond);
}
.mot {
  color: var(--erreur);
}
</style>
