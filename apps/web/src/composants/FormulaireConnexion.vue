<script setup lang="ts">
import { ouvrirSession } from '../api/session.ts';
import Bouton from './Bouton.vue';
import Champ from './Champ.vue';
import { requis, useFormulaire } from './formulaire.ts';
import Message from './Message.vue';

/** `email` : reconnexion au même compte, l'e-mail n'est pas modifiable. */
const { email } = defineProps<{ email?: string | undefined }>();
const emit = defineEmits<{ connecte: [] }>();

const { valeurs, erreurs, enCours, echec, soumettre } = useFormulaire(
  {
    email: requis('indiquez votre e-mail.'),
    motDePasse: requis('indiquez votre mot de passe.'),
  },
  { email: email ?? '' },
);

const connecter = (evenement: Event) =>
  soumettre(evenement, async () => {
    await ouvrirSession({ ...valeurs });
    emit('connecte');
  });
</script>

<template>
  <form class="pile" novalidate @submit.prevent="connecter">
    <Champ
      v-model="valeurs.email"
      etiquette="E-mail"
      type="email"
      autocomplete="username"
      :erreur="erreurs.email"
      :readonly="email !== undefined"
    />
    <Champ
      v-model="valeurs.motDePasse"
      etiquette="Mot de passe"
      type="password"
      autocomplete="current-password"
      :erreur="erreurs.motDePasse"
      :autofocus="email !== undefined"
    />
    <Message v-if="echec" ton="erreur">{{ echec.message }}</Message>
    <Bouton
      variante="principal"
      type="submit"
      :en-cours="enCours"
      texte-en-cours="Connexion en cours…"
      >Se connecter</Bouton
    >
    <p class="petit">
      Mot de passe oublié ? Demandez un lien de réinitialisation à l’administrateur du site.
    </p>
  </form>
</template>
