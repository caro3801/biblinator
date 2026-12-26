<script setup lang="ts">
import { computed, ref, useId, useTemplateRef } from 'vue';
import IconeErreur from './IconeErreur.vue';

defineOptions({ inheritAttrs: false });
const {
  etiquette,
  type = 'text',
  aide,
  erreur,
} = defineProps<{
  etiquette: string;
  type?: 'text' | 'email' | 'password';
  aide?: string | undefined;
  /** Dit quoi corriger, sans majuscule : « Erreur : » est ajouté devant. */
  erreur?: string | null | undefined;
}>();
const valeur = defineModel<string>({ required: true });

const id = useId();
const affiche = ref(false);
const saisie = useTemplateRef('saisie');
const decritPar = computed(
  () => [aide && `${id}-aide`, erreur && `${id}-erreur`].filter(Boolean).join(' ') || undefined,
);

defineExpose({ focus: () => saisie.value?.focus() });
</script>

<template>
  <div class="champ" :class="{ fautif: erreur }">
    <label :for="id">{{ etiquette }}</label>
    <span v-if="aide" :id="`${id}-aide`" class="petit">{{ aide }}</span>
    <input
      v-bind="$attrs"
      :id="id"
      ref="saisie"
      v-model="valeur"
      class="champ-saisie"
      :type="affiche ? 'text' : type"
      :aria-invalid="erreur ? true : undefined"
      :aria-describedby="decritPar"
    />
    <span v-if="erreur" :id="`${id}-erreur`" class="erreur"><IconeErreur />Erreur : {{ erreur }}</span>
    <label v-if="type === 'password'" class="case">
      <input v-model="affiche" type="checkbox" />Afficher le mot de passe
    </label>
  </div>
</template>

<style scoped>
.champ {
  display: grid;
  gap: var(--e1);
  width: 100%;
}
.champ > label:first-child {
  font-weight: 650;
}
.champ-saisie {
  min-height: var(--cible);
  border: 1.5px solid var(--bord);
  border-radius: var(--r2);
  background: var(--surface);
  padding: var(--e2) var(--e3);
  width: 100%;
}
.champ-saisie:read-only {
  background: none;
}
.fautif .champ-saisie {
  border-color: var(--erreur);
  border-width: 2px;
}
.erreur {
  color: var(--erreur);
  font-size: var(--t-petit);
  font-weight: 600;
}
</style>
