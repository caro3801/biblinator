import { LONGUEUR_MIN_MOT_DE_PASSE, NouveauCompte } from '@bedenator/contracts';
import { nextTick, reactive, ref, shallowRef, watch } from 'vue';
import type { ErreurApi } from '../api/client.ts';

/** Rend ce qu'il faut corriger, ou `null`. */
type Regle = (valeur: string) => string | null;

export const requis =
  (consigne: string): Regle =>
  (valeur) =>
    valeur.trim() ? null : consigne;

export const emailValide: Regle = (valeur) => {
  if (!valeur.trim()) return 'indiquez votre e-mail.';
  return NouveauCompte.shape.email.safeParse(valeur).success
    ? null
    : 'cet e-mail est incomplet. Exemple : prenom@exemple.fr.';
};

export const AIDE_MOT_DE_PASSE = `${LONGUEUR_MIN_MOT_DE_PASSE} caractères au moins.`;

export const nouveauMotDePasse: Regle = (valeur) => {
  const manque = LONGUEUR_MIN_MOT_DE_PASSE - valeur.length;
  if (manque <= 0) return null;
  if (!valeur) return `choisissez un mot de passe de ${LONGUEUR_MIN_MOT_DE_PASSE} caractères au moins.`;
  return `il manque ${manque} ${manque > 1 ? 'caractères' : 'caractère'}, sur ${LONGUEUR_MIN_MOT_DE_PASSE} au moins.`;
};

/** Champs vérifiés à leur sortie, puis tous ensemble à l'envoi, le bouton restant actif. */
export function useFormulaire<Nom extends string>(
  regles: Record<Nom, Regle>,
  depart: Partial<Record<Nom, string>> = {},
) {
  const noms = Object.keys(regles) as Nom[];
  const remplir = <V>(valeur: (nom: Nom) => V) =>
    Object.fromEntries(noms.map((nom) => [nom, valeur(nom)])) as Record<Nom, V>;

  const valeurs = reactive(remplir((nom) => depart[nom] ?? '')) as Record<Nom, string>;
  const erreurs = reactive(remplir<string | null>(() => null)) as Record<Nom, string | null>;
  const enCours = ref(false);
  const echec = shallowRef<ErreurApi | null>(null);

  const verifier = (nom: Nom) => (erreurs[nom] = regles[nom](valeurs[nom]));

  // une erreur affichée disparaît dès qu'elle est corrigée
  watch(valeurs, () => noms.filter((nom) => erreurs[nom]).forEach(verifier));

  return {
    valeurs,
    erreurs,
    enCours,
    echec,
    /** À la sortie du champ. Un champ encore vide n'est pas une faute avant l'envoi. */
    quitter(nom: Nom) {
      if (valeurs[nom]) verifier(nom);
    },
    async soumettre(evenement: Event, envoi: () => Promise<void>) {
      const formulaire = evenement.currentTarget as HTMLFormElement;
      if (enCours.value) return;
      echec.value = null;
      noms.forEach(verifier);
      if (noms.some((nom) => erreurs[nom])) {
        await nextTick();
        formulaire.querySelector<HTMLElement>('[aria-invalid=true]')?.focus();
        return;
      }
      enCours.value = true;
      try {
        await envoi();
      } catch (cause) {
        echec.value = cause as ErreurApi;
      } finally {
        enCours.value = false;
      }
    },
  };
}
