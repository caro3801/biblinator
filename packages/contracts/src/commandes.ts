import type {
  Dedicace as DedicaceDuDomaine,
  FicheAlbum,
  Id as IdDuDomaine,
  Modification as ModificationDuDomaine,
  Tome as TomeDuDomaine,
} from '@bedenator/domain';
import { z } from 'zod';

/** En minuscules, comme PostgreSQL les rend : les comparaisons distinguent la casse. */
const Id = z.uuid().toLowerCase();
const Role = z.enum(['membre', 'invite']);
const Texte = z.string().nullable();

const Tome = z.strictObject({
  libelle: z.string(),
  numero: z.int().nonnegative().nullable(),
}) satisfies z.ZodType<TomeDuDomaine>;

const Dedicace = z.strictObject({
  auteur: Texte,
  date: Texte,
  lieu: Texte,
}) satisfies z.ZodType<DedicaceDuDomaine>;

/** La série est donnée par son nom : le serveur la retrouve, ou la crée. */
const Fiche = z.strictObject({
  serie: Texte,
  tome: Tome.nullable(),
  titre: Texte,
  auteurs: z.array(z.string()),
  editeur: Texte,
  isbn: Texte,
}) satisfies z.ZodType<Omit<FicheAlbum, 'serieId'>>;

const ChoixAlbum = z.union([
  z.strictObject({ albumId: Id }),
  z.strictObject({
    fiche: Fiche,
    /** Crée l'album même s'il ressemble à un autre. */
    confirmeNouveau: z.boolean().exactOptional(),
  }),
]);

/** Ce que la personne avait à l'écran : une version dépassée est refusée. */
const version = z.int().positive();
export const Cible = z.strictObject({ id: Id, version });
export type Cible = z.infer<typeof Cible>;

const DetailsExemplaire = {
  proprietaires: z.array(Id),
  emplacementId: Id.nullable(),
  dedicace: Dedicace.nullable(),
  remarque: Texte,
};

const Modification = z.strictObject({
  proprietaires: DetailsExemplaire.proprietaires.exactOptional(),
  emplacementId: DetailsExemplaire.emplacementId.exactOptional(),
  dedicace: DetailsExemplaire.dedicace.exactOptional(),
  remarque: DetailsExemplaire.remarque.exactOptional(),
}) satisfies z.ZodType<ModificationDuDomaine>;

const commande = <const Type extends string, Champs extends z.core.$ZodLooseShape>(
  type: Type,
  champs: Champs,
) => z.strictObject({ type: z.literal(type), operationId: Id, ...champs });

const statut = z.enum(['a_acheter', 'commande']);

export const Commande = z.union([
  z.discriminatedUnion('type', [
    commande('AjouterExemplaire', {
      album: ChoixAlbum,
      ...DetailsExemplaire,
      souhaitRecuId: Id.exactOptional(),
    }),
    // une modification par cible : annuler un lot rend à chacune ses anciennes valeurs
    commande('ModifierExemplaires', {
      changements: z.array(z.strictObject({ cible: Cible, modification: Modification })).min(1),
    }),
    commande('RetirerExemplaire', { cible: Cible }),
    commande('RetablirExemplaire', { cible: Cible }),
    commande('CorrigerAlbum', { cible: Cible, fiche: Fiche }),
    commande('CommanderSouhait', { cible: Cible }),
    commande('AbandonnerSouhait', { cible: Cible }),
    commande('RecevoirSouhait', { cible: Cible, ...DetailsExemplaire }),
    commande('SuivreSerie', { cible: Cible, suivie: z.boolean() }),
    commande('RenommerSerie', { cible: Cible, nom: z.string() }),
    commande('NoterManquant', {
      serieId: Id,
      tome: Tome,
      titre: Texte,
      fiabilite: z.enum(['sur', 'probable', 'a_verifier']),
      verifie: z.boolean(),
      remarque: Texte,
    }),
    commande('RetirerManquant', { serieId: Id, version, manquantId: Id }),
    commande('IgnorerTrou', { serieId: Id, version, numero: z.int().nonnegative() }),
    commande('RetablirTrou', { serieId: Id, version, numero: z.int().nonnegative() }),
    commande('InviterMembre', { role: Role }),
    commande('RevoquerInvitation', { invitationId: Id }),
    commande('ChangerRole', { version, compteId: Id, role: Role }),
    commande('RetirerMembre', { version, compteId: Id }),
    commande('AjouterEmplacement', { nom: z.string() }),
    commande('RenommerEmplacement', { version, emplacementId: Id, nom: z.string() }),
    commande('RetirerEmplacement', { version, emplacementId: Id }),
  ]),
  // à part : une union discriminée n'admet qu'une forme par type
  commande('AjouterSouhait', { album: ChoixAlbum, statut }),
  commande('AjouterSouhait', {
    serieId: Id,
    /** `null` pour un trou détecté, que personne n'a noté. */
    manquantId: Id.nullable(),
    /** Obligatoire pour un trou, un libellé ouvert (« 2 et + ») ou une plage ; ignoré sinon. */
    tome: z.string().exactOptional(),
    statut,
  }),
]);
export type Commande = z.infer<typeof Commande>;

export interface ResultatCommande {
  /** Ce que la commande a créé ou choisi, par exemple `{ exemplaireId, albumId }`. */
  ids: Record<string, IdDuDomaine>;
  /** Affiché une seule fois, jamais enregistré. */
  lien?: string;
}
