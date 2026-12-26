import type {
  AlbumLu,
  BibliothequeLue,
  ExemplaireLu,
  OperationLue,
  SerieLue,
  SouhaitLu,
  TypeOperation,
  Vues,
} from '@bedenator/application';
import { normaliser, sontSemblables, type CleAlbum, type Id } from '@bedenator/domain';
import type { ClientBase, QueryResultRow } from 'pg';
import { enEvenement, type LigneEvenement } from './event-store.ts';

export function vuesPostgres(client: ClientBase): Vues {
  // une requête à la fois : une connexion ne sait pas en mener deux de front
  const lignes = async <L extends QueryResultRow>(sql: string, valeurs: unknown[]) =>
    (await client.query<L>(sql, valeurs)).rows;

  return {
    async bibliotheque(b) {
      const [version] = await lignes<{ version: number }>(
        'select coalesce(max(version), 0) as version from evenements where flux = $1',
        [`bibliotheque-${b}`],
      );
      const membres = await lignes<BibliothequeLue['membres'][number]>(
        `select compte_id as "compteId", role from v_membres
         where bibliotheque_id = $1 order by compte_id`,
        [b],
      );
      const invitations = await lignes<{
        invitationId: Id;
        role: BibliothequeLue['invitations'][number]['role'];
        expireLe: Date;
      }>(
        `select id as "invitationId", role, expire_le as "expireLe" from v_invitations
         where bibliotheque_id = $1 order by id`,
        [b],
      );
      const emplacements = await lignes<BibliothequeLue['emplacements'][number]>(
        'select id, nom, retire from v_emplacements where bibliotheque_id = $1 order by id',
        [b],
      );
      return {
        version: version?.version ?? 0,
        membres,
        invitations: invitations.map((invitation) => ({
          ...invitation,
          expireLe: invitation.expireLe.toISOString(),
        })),
        emplacements,
      };
    },

    async series(b) {
      const series = await lignes<Pick<SerieLue, 'id' | 'version' | 'nom' | 'suivie'>>(
        'select id, version, nom, suivie from v_series where bibliotheque_id = $1 order by id',
        [b],
      );
      const manquants = await lignes<SerieLue['manquants'][number] & { serieId: Id }>(
        `select serie_id as "serieId", id as "manquantId", tome, titre, fiabilite, verifie,
           remarque, retire
         from v_manquants where bibliotheque_id = $1 order by id`,
        [b],
      );
      // `bigint`, que `pg` rend en texte
      const ignores = await lignes<{ serieId: Id; numero: string }>(
        `select serie_id as "serieId", numero from v_trous_ignores
         where bibliotheque_id = $1 order by numero`,
        [b],
      );
      const manquantsDe = Map.groupBy(manquants, ({ serieId }) => serieId);
      const ignoresDe = Map.groupBy(ignores, ({ serieId }) => serieId);
      return series.map((serie) => ({
        ...serie,
        manquants: (manquantsDe.get(serie.id) ?? []).map((note) => ({
          manquantId: note.manquantId,
          tome: note.tome,
          titre: note.titre,
          fiabilite: note.fiabilite,
          verifie: note.verifie,
          remarque: note.remarque,
          retire: note.retire,
        })),
        ignores: (ignoresDe.get(serie.id) ?? []).map(({ numero }) => Number(numero)),
      }));
    },

    albums: (b) =>
      lignes<AlbumLu>(
        `select id, version, serie_id as "serieId", tome, titre, auteurs, editeur, isbn
         from v_albums where bibliotheque_id = $1 order by id`,
        [b],
      ),

    exemplaires: (b) =>
      lignes<ExemplaireLu>(
        `select id, version, album_id as "albumId", proprietaires,
           emplacement_id as "emplacementId", dedicace, remarque, retire
         from v_exemplaires where bibliotheque_id = $1 order by id`,
        [b],
      ),

    souhaits: (b) =>
      lignes<SouhaitLu>(
        `select id, version, album_id as "albumId", manquant_id as "manquantId", statut
         from v_souhaits where bibliotheque_id = $1 order by id`,
        [b],
      ),

    async historique(b, { avantPosition = null, nombre }) {
      const evenements = await lignes<
        LigneEvenement & { type_operation: TypeOperation; texte: string | null }
      >(
        `with page as (
           select operation_id, max(position) as fin from evenements
           where bibliotheque_id = $1 and ($2::bigint is null or position < $2)
           group by operation_id order by fin desc limit $3
         )
         select evenements.*, operations.type as type_operation,
           operations.resume ->> 'texte' as texte
         from page
         join evenements using (operation_id)
         join operations on operations.id = operation_id
         order by page.fin desc, position`,
        [b, avantPosition, nombre],
      );
      const operations = new Map<Id, OperationLue>();
      for (const { type_operation: type, texte: resume, ...ligne } of evenements) {
        const evt = enEvenement(ligne);
        const { operationId: id, auteurId, date } = evt;
        const operation = operations.get(id);
        if (operation) operation.evenements.push(evt);
        else operations.set(id, { id, auteurId, type, date, resume, evenements: [evt] });
      }
      return [...operations.values()];
    },

    async serieParNom(b, nom) {
      const [serie] = await lignes<{ id: Id; version: number }>(
        `select id, version from v_series
         where bibliotheque_id = $1 and nom_normalise = $2 order by id limit 1`,
        [b, normaliser(nom)],
      );
      return serie ?? null;
    },

    async albumsSemblables(b, cle) {
      // présélection large par ISBN ou titre ; la règle elle-même reste dans le domaine
      const candidats = await lignes<CleAlbum & { id: Id; version: number }>(
        `select v_albums.id, v_albums.version, titre, tome, isbn, v_series.nom as serie
         from v_albums left join v_series on v_series.id = serie_id
         where v_albums.bibliotheque_id = $1 and (isbn = $2 or titre_normalise = $3)
         order by v_albums.id`,
        [b, cle.isbn, normaliser(cle.titre ?? '')],
      );
      return candidats
        .filter((candidat) => sontSemblables(candidat, cle))
        .map(({ id, version, titre }) => ({ id, version, titre }));
    },

    async souhaitOuvert(b, albumId) {
      const [souhait] = await lignes<{ id: Id; version: number }>(
        `select id, version from v_souhaits
         where bibliotheque_id = $1 and album_id = $2 and statut in ('a_acheter', 'commande')
         order by id limit 1`,
        [b, albumId],
      );
      return souhait ?? null;
    },

    async exemplairesActifs(b, emplacementId) {
      const [compte] = await lignes<{ nombre: number }>(
        `select count(*)::int as nombre from v_exemplaires
         where bibliotheque_id = $1 and emplacement_id = $2 and not retire`,
        [b, emplacementId],
      );
      return compte?.nombre ?? 0;
    },

    async bibliothequeVide(b) {
      const [reponse] = await lignes<{ vide: boolean }>(
        `select not (
           exists (select from v_series where bibliotheque_id = $1)
           or exists (select from v_albums where bibliotheque_id = $1)
           or exists (select from v_exemplaires where bibliotheque_id = $1)
           or exists (select from v_souhaits where bibliotheque_id = $1)
         ) as vide`,
        [b],
      );
      return reponse?.vide ?? true;
    },

    async importParEmpreinte(b, empreinte) {
      const [dernier] = await lignes<{ date: Date }>(
        `select date from operations
         where bibliotheque_id = $1 and type = 'import' and resume ->> 'empreinte' = $2
         order by date desc limit 1`,
        [b, empreinte],
      );
      return dernier?.date.toISOString() ?? null;
    },
  };
}
