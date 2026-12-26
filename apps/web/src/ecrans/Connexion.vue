<script setup lang="ts">
import { useRoute, useRouter } from 'vue-router';
import FormulaireConnexion from '../composants/FormulaireConnexion.vue';

const route = useRoute();
const routeur = useRouter();

function continuer() {
  const { retour } = route.query;
  // un chemin du site seulement : l'adresse a pu être fabriquée
  return routeur.replace(typeof retour === 'string' && /^\/(?!\/)/.test(retour) ? retour : '/');
}
</script>

<template>
  <div class="pile etroit">
    <h1>Se connecter</h1>
    <FormulaireConnexion @connecte="continuer" />
  </div>
</template>
