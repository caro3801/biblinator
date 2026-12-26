<script setup lang="ts">
import type { RouteLocationRaw } from 'vue-router';
import { RouterLink } from 'vue-router';

const {
  variante = 'secondaire',
  type = 'button',
  enCours = false,
  texteEnCours = '',
  vers,
} = defineProps<{
  /** `principal` : un seul par écran. */
  variante?: 'principal' | 'secondaire' | 'discret' | 'retrait';
  type?: 'button' | 'submit';
  enCours?: boolean;
  /** Remplace le texte pendant l'envoi : « Ajout en cours… ». */
  texteEnCours?: string;
  /** Fait du bouton un lien vers un autre écran. */
  vers?: RouteLocationRaw;
}>();

/** `disabled` ferait perdre le focus : les clics sont arrêtés ici, envoi du formulaire compris. */
function filtrer(evenement: Event) {
  if (!enCours) return;
  evenement.preventDefault();
  evenement.stopImmediatePropagation();
}
</script>

<template>
  <RouterLink v-if="vers" :to="vers" class="bouton" :class="variante"><slot /></RouterLink>
  <button
    v-else
    :type="type"
    class="bouton"
    :class="variante"
    :aria-busy="enCours || undefined"
    :aria-disabled="enCours || undefined"
    @click.capture="filtrer"
  >
    <template v-if="enCours && texteEnCours">{{ texteEnCours }}</template>
    <slot v-else />
  </button>
</template>

<style scoped>
.bouton {
  min-height: var(--cible);
  padding: var(--e2) var(--e4);
  border-radius: var(--r2);
  border: 1.5px solid var(--nuit);
  background: var(--surface);
  color: var(--nuit);
  font-weight: 650;
  cursor: pointer;
  display: inline-flex;
  gap: var(--e2);
  align-items: center;
  justify-content: center;
  text-decoration: none;
}
.bouton:hover {
  background: var(--nuit-clair);
}
.principal {
  background: var(--action);
  border-color: var(--action);
  color: var(--sur-fonce);
}
.principal:hover {
  background: var(--action-fort);
}
.retrait {
  border-color: transparent;
  background: none;
  color: var(--erreur);
}
.retrait:hover {
  background: var(--erreur-fond);
}
.discret {
  border-color: transparent;
  background: none;
  text-decoration: underline;
  padding-inline: var(--e2);
}
.bouton[aria-busy='true'] {
  cursor: progress;
}
</style>
