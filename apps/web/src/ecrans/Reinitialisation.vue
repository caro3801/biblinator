<script setup lang="ts">
import type { Reinitialisation } from '@bedenator/contracts';
import { computed, nextTick, ref } from 'vue';
import { api } from '../api/client.ts';
import Bouton from '../composants/Bouton.vue';
import Champ from '../composants/Champ.vue';
import { AIDE_MOT_DE_PASSE, nouveauMotDePasse, useFormulaire } from '../composants/formulaire.ts';
import Message from '../composants/Message.vue';
import { focaliserEcran } from '../focus.ts';

const { jeton } = defineProps<{ jeton: string }>();

const change = ref(false);
const { valeurs, erreurs, enCours, echec, quitter, soumettre } = useFormulaire({
  motDePasse: nouveauMotDePasse,
});
const phrase = computed(() =>
  echec.value && ['INTROUVABLE', 'LIEN_INVALIDE'].includes(echec.value.code)
    ? 'Ce lien n’est plus valable. Demandez-en un autre à l’administrateur du site.'
    : echec.value?.message,
);

const changer = (evenement: Event) =>
  soumettre(evenement, async () => {
    const corps: Reinitialisation = { jeton, motDePasse: valeurs.motDePasse };
    await api.envoyer('POST', '/api/reinitialisation', corps);
    change.value = true;
    await nextTick();
    focaliserEcran();
  });
</script>

<template>
  <div v-if="change" class="pile">
    <h1>Mot de passe changé</h1>
    <p>Les appareils déjà connectés à votre compte ont été déconnectés.</p>
    <Bouton variante="principal" :vers="{ name: 'connexion' }">Se connecter</Bouton>
  </div>
  <div v-else class="pile etroit">
    <h1>Choisir un nouveau mot de passe</h1>
    <form class="pile" novalidate @submit.prevent="changer">
      <Champ
        v-model="valeurs.motDePasse"
        etiquette="Nouveau mot de passe"
        type="password"
        :aide="AIDE_MOT_DE_PASSE"
        autocomplete="new-password"
        :erreur="erreurs.motDePasse"
        @blur="quitter('motDePasse')"
      />
      <Message v-if="phrase" ton="erreur">{{ phrase }}</Message>
      <Bouton
        variante="principal"
        type="submit"
        :en-cours="enCours"
        texte-en-cours="Changement en cours…"
        >Changer le mot de passe</Bouton
      >
    </form>
  </div>
</template>
