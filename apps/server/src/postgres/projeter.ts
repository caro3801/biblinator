import type { EvenementEnregistre } from '@bedenator/application';
import { normaliser, type EvenementMetier, type FicheAlbum } from '@bedenator/domain';
import type { ClientBase } from 'pg';

type EvenementAProjeter = Pick<
  EvenementEnregistre,
  'flux' | 'version' | 'bibliothequeId' | 'type' | 'donnees'
>;

/**
 * Met les vues à jour d'après un événement, dans la transaction qui l'enregistre. N'utilise rien
 * d'autre que l'événement et les vues : une reconstruction doit retrouver le même résultat.
 */
export async function projeter(client: ClientBase, evt: EvenementAProjeter): Promise<void> {
  const { flux, version, bibliothequeId } = evt;
  const id = flux.slice(flux.indexOf('-') + 1);
  const executer = (sql: string, valeurs: unknown[]) => client.query(sql, valeurs);
  const changerSerie = () =>
    executer('update v_series set version = $2 where id = $1', [id, version]);
  const changerSouhait = (statut: string) =>
    executer('update v_souhaits set version = $2, statut = $3 where id = $1', [
      id,
      version,
      statut,
    ]);
  /** `colonne` vient toujours de ce fichier. */
  const changerExemplaire = (colonne: string, valeur: unknown) =>
    executer(`update v_exemplaires set version = $2, ${colonne} = $3 where id = $1`, [
      id,
      version,
      valeur,
    ]);

  const metier = evt as unknown as EvenementMetier;
  switch (metier.type) {
    case 'BibliothequeCreee':
      return;
    case 'MembreInvite': {
      const { invitationId, role, expireLe } = metier.donnees;
      await executer(
        'insert into v_invitations (bibliotheque_id, id, role, expire_le) values ($1, $2, $3, $4)',
        [bibliothequeId, invitationId, role, expireLe],
      );
      return;
    }
    case 'InvitationRevoquee':
      await retirerInvitation(client, bibliothequeId, metier.donnees.invitationId);
      return;
    case 'MembreArrive': {
      const { compteId, role, invitationId } = metier.donnees;
      // un ancien membre peut revenir
      await executer(
        `insert into v_membres (bibliotheque_id, compte_id, role) values ($1, $2, $3)
         on conflict (bibliotheque_id, compte_id) do update set role = excluded.role`,
        [bibliothequeId, compteId, role],
      );
      if (invitationId !== null) await retirerInvitation(client, bibliothequeId, invitationId);
      return;
    }
    case 'RoleChange':
    case 'MembreParti': {
      const role = metier.type === 'RoleChange' ? metier.donnees.role : 'ancien';
      await executer(
        'update v_membres set role = $3 where bibliotheque_id = $1 and compte_id = $2',
        [bibliothequeId, metier.donnees.compteId, role],
      );
      return;
    }
    case 'EmplacementAjoute':
    case 'EmplacementRenomme': {
      const { emplacementId, nom } = metier.donnees;
      await executer(
        `insert into v_emplacements (bibliotheque_id, id, nom) values ($1, $2, $3)
         on conflict (bibliotheque_id, id) do update set nom = excluded.nom`,
        [bibliothequeId, emplacementId, nom],
      );
      return;
    }
    case 'EmplacementRetire':
      await executer(
        'update v_emplacements set retire = true where bibliotheque_id = $1 and id = $2',
        [bibliothequeId, metier.donnees.emplacementId],
      );
      return;

    case 'SerieAjoutee':
    case 'SerieRenommee': {
      const { nom } = metier.donnees;
      await executer(
        `insert into v_series (id, bibliotheque_id, version, nom, nom_normalise)
         values ($1, $2, $3, $4, $5)
         on conflict (id) do update set version = excluded.version, nom = excluded.nom,
           nom_normalise = excluded.nom_normalise`,
        [id, bibliothequeId, version, nom, normaliser(nom)],
      );
      return;
    }
    case 'SuiviActive':
    case 'SuiviArrete':
      await executer('update v_series set version = $2, suivie = $3 where id = $1', [
        id,
        version,
        metier.type === 'SuiviActive',
      ]);
      return;
    case 'ManquantNote': {
      const { manquantId, tome, titre, fiabilite, verifie, remarque } = metier.donnees;
      await changerSerie();
      // déjà noté : l'événement remplace toute la note, et la rétablit si elle était retirée
      await executer(
        `insert into v_manquants (bibliotheque_id, serie_id, id, tome, titre, fiabilite, verifie,
           remarque)
         values ($1, $2, $3, $4, $5, $6, $7, $8)
         on conflict (serie_id, id) do update set tome = excluded.tome, titre = excluded.titre,
           fiabilite = excluded.fiabilite, verifie = excluded.verifie,
           remarque = excluded.remarque, retire = false`,
        [
          bibliothequeId,
          id,
          manquantId,
          JSON.stringify(tome),
          titre,
          fiabilite,
          verifie,
          remarque,
        ],
      );
      return;
    }
    case 'ManquantRetire':
      await changerSerie();
      await executer('update v_manquants set retire = true where serie_id = $1 and id = $2', [
        id,
        metier.donnees.manquantId,
      ]);
      return;
    case 'TrouIgnore':
      await changerSerie();
      await executer(
        'insert into v_trous_ignores (bibliotheque_id, serie_id, numero) values ($1, $2, $3)',
        [bibliothequeId, id, metier.donnees.numero],
      );
      return;
    case 'TrouRetabli':
      await changerSerie();
      await executer('delete from v_trous_ignores where serie_id = $1 and numero = $2', [
        id,
        metier.donnees.numero,
      ]);
      return;

    case 'AlbumAjoute':
    case 'AlbumCorrige':
      await executer(
        `insert into v_albums (id, bibliotheque_id, version, serie_id, tome, titre,
           titre_normalise, auteurs, editeur, isbn)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         on conflict (id) do update set version = excluded.version, serie_id = excluded.serie_id,
           tome = excluded.tome, titre = excluded.titre,
           titre_normalise = excluded.titre_normalise, auteurs = excluded.auteurs,
           editeur = excluded.editeur, isbn = excluded.isbn`,
        [id, bibliothequeId, version, ...colonnesDeFiche(metier.donnees)],
      );
      return;
    case 'IsbnAssocie':
      await executer('update v_albums set version = $2, isbn = $3 where id = $1', [
        id,
        version,
        metier.donnees.isbn,
      ]);
      return;

    case 'ExemplaireAjoute': {
      const { albumId, proprietaires, emplacementId, dedicace, remarque } = metier.donnees;
      await executer(
        `insert into v_exemplaires (id, bibliotheque_id, version, album_id, proprietaires,
           emplacement_id, dedicace, remarque)
         values ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [
          id,
          bibliothequeId,
          version,
          albumId,
          proprietaires,
          emplacementId,
          dedicace && JSON.stringify(dedicace),
          remarque,
        ],
      );
      return;
    }
    case 'ProprietairesDefinis':
      await changerExemplaire('proprietaires', metier.donnees.proprietaires);
      return;
    case 'ExemplaireDeplace':
      await changerExemplaire('emplacement_id', metier.donnees.emplacementId);
      return;
    case 'DedicaceNotee':
      await changerExemplaire('dedicace', JSON.stringify(metier.donnees));
      return;
    case 'DedicaceRetiree':
      await changerExemplaire('dedicace', null);
      return;
    case 'RemarqueModifiee':
      await changerExemplaire('remarque', metier.donnees.remarque);
      return;
    case 'ExemplaireRetire':
      await changerExemplaire('retire', true);
      return;
    case 'ExemplaireRetabli':
      await executer(
        `update v_exemplaires set version = $2, retire = false, emplacement_id = $3 where id = $1`,
        [id, version, metier.donnees.emplacementId],
      );
      return;

    case 'SouhaitAjoute': {
      const { albumId, manquantId } = metier.donnees;
      await executer(
        `insert into v_souhaits (id, bibliotheque_id, version, album_id, manquant_id, statut)
         values ($1, $2, $3, $4, $5, 'a_acheter')`,
        [id, bibliothequeId, version, albumId, manquantId],
      );
      return;
    }
    case 'SouhaitCommande':
      await changerSouhait('commande');
      return;
    case 'SouhaitRecu':
      await changerSouhait('recu');
      return;
    case 'SouhaitAbandonne':
      await changerSouhait('abandonne');
      return;

    default: {
      metier satisfies never;
      throw new Error(`type d'événement inconnu : ${evt.type}`);
    }
  }
}

async function retirerInvitation(client: ClientBase, b: string, id: string): Promise<void> {
  await client.query('delete from v_invitations where bibliotheque_id = $1 and id = $2', [b, id]);
}

function colonnesDeFiche({ serieId, tome, titre, auteurs, editeur, isbn }: FicheAlbum): unknown[] {
  return [
    serieId,
    tome && JSON.stringify(tome),
    titre,
    normaliser(titre ?? ''),
    auteurs,
    editeur,
    isbn,
  ];
}
