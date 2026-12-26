<script setup lang="ts">
import { ref, useTemplateRef } from 'vue';
import Bouton from './Bouton.vue';
import Champ from './Champ.vue';
import Dialogue from './Dialogue.vue';
import Message from './Message.vue';

const { lien } = defineProps<{ titre: string; lien: string }>();
const emit = defineEmits<{ fermer: [] }>();

const etat = ref<'a-copier' | 'copie' | 'refuse' | 'averti'>('a-copier');
const champ = useTemplateRef('champ');

async function copier() {
  try {
    await navigator.clipboard.writeText(lien);
    etat.value = 'copie';
  } catch {
    etat.value = 'refuse';
    champ.value?.focus();
  }
}

function fermer() {
  if (etat.value === 'copie') emit('fermer');
  else etat.value = 'averti';
}
</script>

<template>
  <Dialogue :titre="titre" @fermer="fermer">
    <p>Copiez ce lien maintenant : il ne sera affiché qu’une fois.</p>
    <Champ
      ref="champ"
      etiquette="Lien"
      :model-value="lien"
      readonly
      @focus="($event.target as HTMLInputElement).select()"
      @copy="etat = 'copie'"
    />
    <Message v-if="etat === 'copie'" ton="reussite">Lien copié.</Message>
    <Message v-else-if="etat === 'refuse'" ton="erreur">
      Le navigateur a refusé la copie. Sélectionnez le lien, puis copiez-le à la main.
    </Message>
    <div v-else-if="etat === 'averti'" class="pile" role="alert">
      <p><b>Vous n’avez pas copié ce lien.</b> Il ne pourra plus être affiché.</p>
      <Bouton variante="retrait" @click="emit('fermer')">Fermer sans copier</Bouton>
    </div>
    <Bouton variante="principal" @click="copier">Copier le lien</Bouton>
  </Dialogue>
</template>
