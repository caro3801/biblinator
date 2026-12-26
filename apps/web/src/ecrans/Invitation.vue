<script setup lang="ts">
import type { InvitationLue } from '@bedenator/contracts';
import { nextTick, ref, shallowRef } from 'vue';
import { useRouter } from 'vue-router';
import { api, type ErreurApi } from '../api/client.ts';
import { chargerMoi, ouvrirSession, session } from '../api/session.ts';
import Bouton from '../composants/Bouton.vue';
import Champ from '../composants/Champ.vue';
import EtatEcran from '../composants/EtatEcran.vue';
import {
  AIDE_MOT_DE_PASSE,
  emailValide,
  nouveauMotDePasse,
  requis,
  useFormulaire,
} from '../composants/formulaire.ts';
import Message from '../composants/Message.vue';
import Squelette from '../composants/Squelette.vue';
import { focaliserEcran } from '../focus.ts';

const { jeton } = defineProps<{ jeton: string }>();
const routeur = useRouter();
const chemin = `/api/invitations/${encodeURIComponent(jeton)}`;

const etat = ref<'chargement' | 'erreur' | 'vide' | 'pret'>('chargement');
const message = ref('');
const invitation = shallowRef<InvitationLue | null>(null);
const connecte = ref(false);

const perimee = (erreur: ErreurApi) =>
  ['INTROUVABLE', 'INVITATION_INVALIDE', 'LIEN_INVALIDE'].includes(erreur.code);

async function charger() {
  etat.value = 'chargement';
  try {
    const [lue, estConnecte] = await Promise.all([
      api.lire<InvitationLue>(chemin),
      chargerMoi().then(
        () => true,
        (erreur: ErreurApi) => {
          if (erreur.code === 'SESSION_ABSENTE') return false;
          throw erreur;
        },
      ),
    ]);
    invitation.value = lue;
    connecte.value = estConnecte;
    etat.value = 'pret';
  } catch (cause) {
    const erreur = cause as ErreurApi;
    message.value = erreur.message;
    etat.value = perimee(erreur) ? 'vide' : 'erreur';
  }
}
void charger();

const { valeurs, erreurs, enCours, echec, quitter, soumettre } = useFormulaire({
  nom: requis('indiquez votre nom.'),
  email: emailValide,
  motDePasse: nouveauMotDePasse,
});
/** Le lien ne sert qu'une fois : une fois accepté, il n'est plus renvoyé. */
let acceptee = false;
/** Un envoi est resté sans réponse claire : il a pu réussir. */
let enDoute = false;
let bibliothequesAvant: Set<string> | undefined;

async function accepter(corps?: Record<'nom' | 'email' | 'motDePasse', string>) {
  if (acceptee) return;
  try {
    await api.envoyer('POST', chemin, corps);
    acceptee = true;
  } catch (cause) {
    enDoute ||= ['RESEAU', 'INATTENDUE'].includes((cause as ErreurApi).code);
    throw cause;
  }
}

/** Le lien a pu servir ou être révoqué pendant la saisie. */
async function signalerPerimee(envoi: () => Promise<void>) {
  try {
    await envoi();
  } catch (cause) {
    if (!perimee(cause as ErreurApi)) throw cause;
    etat.value = 'vide';
    await nextTick();
    focaliserEcran();
  }
}

const connecter = () =>
  ouvrirSession({ email: valeurs.email, motDePasse: valeurs.motDePasse });

/** Après un envoi sans réponse, un refus peut vouloir dire que le compte existe déjà. */
async function retrouverCompte(refus: ErreurApi) {
  try {
    await connecter();
  } catch (cause) {
    throw (cause as ErreurApi).code === 'IDENTIFIANTS_INVALIDES' ? refus : cause;
  }
  if (session.bibliotheques.some(({ nom }) => nom === invitation.value?.bibliotheque)) {
    await routeur.replace('/');
  } else if (perimee(refus)) {
    throw refus;
  } else {
    // le compte existait déjà : l'écran propose maintenant de rejoindre
    connecte.value = true;
  }
}

const creerCompte = (evenement: Event) =>
  soumettre(evenement, () =>
    signalerPerimee(async () => {
      try {
        await accepter({ ...valeurs });
      } catch (cause) {
        const refus = cause as ErreurApi;
        if (!enDoute || !(perimee(refus) || refus.code === 'EMAIL_DEJA_UTILISE')) throw refus;
        return retrouverCompte(refus);
      }
      await connecter();
      await routeur.replace('/');
    }),
  );

async function rejoindre() {
  bibliothequesAvant ??= new Set(session.bibliotheques.map(({ id }) => id));
  const avant = bibliothequesAvant;
  enCours.value = true;
  echec.value = null;
  try {
    await signalerPerimee(async () => {
      let refus: ErreurApi | null = null;
      try {
        await accepter();
      } catch (cause) {
        refus = cause as ErreurApi;
        if (!perimee(refus) && refus.code !== 'DEJA_MEMBRE') throw refus;
      }
      // même refusé, le lien a pu servir lors d'un envoi dont la réponse s'est perdue
      await chargerMoi();
      const rejointe = session.bibliotheques.find(({ id }) => !avant.has(id));
      if (refus && !rejointe) throw refus;
      await routeur.replace(
        rejointe ? { name: 'collection', params: { bibliothequeId: rejointe.id } } : '/',
      );
    });
  } catch (cause) {
    echec.value = cause as ErreurApi;
  } finally {
    enCours.value = false;
  }
}
</script>

<template>
  <EtatEcran :etat="etat" :message="message" @reessayer="charger">
    <template #squelette>
      <Squelette largeur="18rem" hauteur="2rem" />
      <Squelette largeur="22rem" hauteur="1.5rem" />
      <Squelette largeur="100%" hauteur="4.25rem" />
      <Squelette largeur="100%" hauteur="4.25rem" />
    </template>

    <template #vide>
      <div class="pile">
        <h1>Cette invitation n’est plus valable</h1>
        <p>
          Un lien sert une seule fois, pendant 7 jours. Demandez un nouveau lien à la personne qui
          vous a invité.
        </p>
        <Bouton vers="/">Voir la collection</Bouton>
      </div>
    </template>

    <div v-if="invitation" class="pile etroit">
      <h1>Rejoindre « {{ invitation.bibliotheque }} »</h1>
      <p v-if="invitation.role === 'invite'">Vous pourrez voir les BD, sans les modifier.</p>
      <p v-else>Vous pourrez voir, ajouter et modifier les BD, et inviter d’autres personnes.</p>

      <template v-if="connecte">
        <p>Vous êtes connecté avec {{ session.compte?.email }}.</p>
        <Message v-if="echec" ton="erreur">{{ echec.message }}</Message>
        <Bouton
          variante="principal"
          :en-cours="enCours"
          texte-en-cours="Un instant…"
          @click="rejoindre"
          >Rejoindre la bibliothèque</Bouton
        >
        <Bouton v-if="echec?.code === 'DEJA_MEMBRE'" vers="/">Voir la collection</Bouton>
      </template>

      <template v-else>
        <form class="pile" novalidate @submit.prevent="creerCompte">
          <Champ
            v-model="valeurs.nom"
            etiquette="Nom"
            aide="Celui que les autres verront."
            autocomplete="name"
            :erreur="erreurs.nom"
            @blur="quitter('nom')"
          />
          <Champ
            v-model="valeurs.email"
            etiquette="E-mail"
            type="email"
            autocomplete="username"
            :erreur="erreurs.email"
            @blur="quitter('email')"
          />
          <Champ
            v-model="valeurs.motDePasse"
            etiquette="Mot de passe"
            type="password"
            :aide="AIDE_MOT_DE_PASSE"
            autocomplete="new-password"
            :erreur="erreurs.motDePasse"
            @blur="quitter('motDePasse')"
          />
          <Message v-if="echec" ton="erreur">{{ echec.message }}</Message>
          <Bouton
            variante="principal"
            type="submit"
            :en-cours="enCours"
            texte-en-cours="Création en cours…"
            >Créer mon compte</Bouton
          >
        </form>
        <Bouton
          variante="discret"
          :vers="{ name: 'connexion', query: { retour: $route.fullPath } }"
          >J’ai déjà un compte</Bouton
        >
      </template>
    </div>
  </EtatEcran>
</template>
