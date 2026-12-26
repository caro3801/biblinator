<script setup lang="ts">
import { ref } from 'vue';
import { useAnnulation } from '../composants/annulation.ts';
import Bouton from '../composants/Bouton.vue';
import Champ from '../composants/Champ.vue';
import Dialogue from '../composants/Dialogue.vue';
import EtatEcran from '../composants/EtatEcran.vue';
import LienUnique from '../composants/LienUnique.vue';
import Message from '../composants/Message.vue';
import Squelette from '../composants/Squelette.vue';

const serie = ref('Okko');
const isbn = ref('978-2-7560-0867-3');
const motDePasse = ref('');
const ouvert = ref<'dialogue' | 'lien' | null>(null);
const { proposer } = useAnnulation();

const reussir = async () => {};
const echouer = () => Promise.reject(new Error('Le site ne répond pas. Réessayez.'));
</script>

<template>
  <div class="galerie">
    <h1>Galerie des composants</h1>

    <section class="pile">
      <h2>Boutons</h2>
      <div class="rangee">
        <Bouton variante="principal">Ajouter la BD</Bouton>
        <Bouton>Corriger la fiche</Bouton>
        <Bouton variante="discret">Changer</Bouton>
        <Bouton variante="retrait">Retirer la BD</Bouton>
        <Bouton vers="/galerie">Lien vers un écran</Bouton>
        <Bouton variante="principal" en-cours texte-en-cours="Ajout en cours…">Ajouter</Bouton>
      </div>
    </section>

    <section class="pile">
      <h2>Champs</h2>
      <Champ v-model="serie" etiquette="Série" aide="Son nom, sans le tome." />
      <Champ
        v-model="isbn"
        etiquette="ISBN"
        erreur="cet ISBN a un chiffre faux. Vérifiez-le au dos de la BD."
      />
      <Champ v-model="motDePasse" etiquette="Mot de passe" type="password" />
    </section>

    <section class="pile">
      <h2>Messages</h2>
      <Message>Cette BD n’est plus dans votre collection.</Message>
      <Message ton="reussite"><b>Okko, tome 5 ajouté.</b></Message>
      <Message ton="erreur">La BnF ne répond pas. Vous pouvez saisir la BD à la main.</Message>
    </section>

    <section class="pile">
      <h2>Annulation</h2>
      <div class="rangee">
        <Bouton @click="proposer('Okko, tome 4 retiré.', reussir)">Montrer le bandeau</Bouton>
        <Bouton @click="proposer('Okko, tome 4 retiré.', echouer)">Avec une annulation ratée</Bouton>
      </div>
    </section>

    <section class="pile">
      <h2>Attente et états d’un écran</h2>
      <EtatEcran etat="chargement">
        <template #squelette>
          <div class="rangee">
            <Squelette largeur="6rem" hauteur="1.25rem" />
            <Squelette v-for="n in 3" :key="n" largeur="2.75rem" hauteur="2.75rem" />
          </div>
        </template>
      </EtatEcran>
      <EtatEcran etat="vide">
        <template #vide>
          <p><b>Votre bibliothèque est vide.</b></p>
          <Bouton>Ajouter une BD</Bouton>
        </template>
      </EtatEcran>
      <EtatEcran etat="erreur" message="La collection n’a pas pu être chargée." />
      <EtatEcran etat="partiel" message="Les souhaits n’ont pas pu être chargés.">
        <p>Le reste de l’écran.</p>
      </EtatEcran>
    </section>

    <section class="pile">
      <h2>Dialogue et lien unique</h2>
      <div class="rangee">
        <Bouton @click="ouvert = 'dialogue'">Ouvrir un dialogue</Bouton>
        <Bouton @click="ouvert = 'lien'">Montrer un lien unique</Bouton>
      </div>
      <Dialogue v-if="ouvert === 'dialogue'" titre="Retirer Bob ?" @fermer="ouvert = null">
        <p>Bob ne pourra plus voir la bibliothèque. Ses BD restent à son nom.</p>
      </Dialogue>
      <LienUnique
        v-if="ouvert === 'lien'"
        titre="Lien d’invitation"
        lien="https://bedenator.exemple/invitation/exemple"
        @fermer="ouvert = null"
      />
    </section>

    <section class="pile">
      <h2>Textes</h2>
      <p>Texte courant. <a href="#contenu">Un lien</a></p>
      <p class="petit">Texte secondaire.</p>
      <label class="case"><input type="checkbox" checked />Signaler les tomes manquants</label>
    </section>
  </div>
</template>

<style scoped>
.galerie {
  display: grid;
  gap: var(--e8);
  max-width: 52rem;
}
</style>
