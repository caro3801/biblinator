import type { LigneHistorique, PageHistorique } from '@bedenator/contracts';
import type { EvenementMetier, Id, Tome } from '@bedenator/domain';
import type { DepotComptes, EvenementEnregistre, OperationLue, Vues } from '../ports.ts';
import { ouvrirEnMembre, type DependancesDeLecture, type Lecteur } from './acces.ts';

const OPERATIONS_PAR_PAGE = 50;

export async function lireHistorique(
  { uow }: DependancesDeLecture,
  ctx: Lecteur,
  { avantPosition }: { avantPosition?: number } = {},
): Promise<PageHistorique> {
  return uow.lire(async ({ vues, comptes }) => {
    await ouvrirEnMembre(vues, ctx);
    const operations = await vues.historique(ctx.bibliothequeId, {
      ...(avantPosition !== undefined && { avantPosition }),
      // une de plus que la page : dit s'il y a une suite
      nombre: OPERATIONS_PAR_PAGE + 1,
    });
    const page = operations.slice(0, OPERATIONS_PAR_PAGE);
    const noms = await lireNoms(vues, comptes, ctx.bibliothequeId);
    return {
      lignes: page.map((operation) => enLigne(operation, noms)),
      suite:
        operations.length > page.length ? (page.at(-1)?.evenements[0]?.position ?? null) : null,
    };
  });
}

function enLigne(operation: OperationLue, noms: Noms): LigneHistorique {
  const { id, auteurId, type, date, evenements } = operation;
  const exemplaires = new Set(
    evenements.filter((evt) => evt.flux.startsWith('exemplaire-')).map(objet),
  );
  // une fiche naît avec un exemplaire ou un souhait, qui la nomme déjà
  const details = evenements
    .filter((evt) => evt.type !== 'AlbumAjoute')
    .map((evt) => decrire(evt, noms));
  const [retrait, autre] = evenements.filter((evt) => evt.type === 'ExemplaireRetire');
  const seulEtActuel =
    retrait && !autre && noms.versionRetiree.get(objet(retrait)) === retrait.version;

  return {
    operationId: id,
    position: evenements.at(-1)?.position ?? 0,
    date,
    auteurId,
    type,
    resume: operation.resume ?? resumer(operation, [...exemplaires], details, noms),
    nombre: exemplaires.size || 1,
    retablissable: seulEtActuel ? { id: objet(retrait), version: retrait.version } : null,
    details: details.length > 1 ? details : [],
  };
}

function resumer(
  { type, evenements }: OperationLue,
  exemplaires: Id[],
  details: string[],
  noms: Noms,
): string {
  switch (type) {
    case 'import':
      return `a importé ${exemplaires.length} BD`;
    case 'restauration':
      return `a restauré ${exemplaires.length} BD`;
    case 'lot':
      return `a modifié ${exemplaires.length} BD`;
    case 'simple': {
      const [premier] = evenements;
      const flux = new Set(evenements.map((evt) => evt.flux));
      const [exemplaire] = exemplaires;
      // plusieurs champs d'un même exemplaire
      if (evenements.length > 1 && flux.size === 1 && exemplaire) {
        return `a modifié ${noms.exemplaire(exemplaire)}`;
      }
      // le fondateur arrive juste après la création : c'est elle qui compte
      if (premier?.type === 'BibliothequeCreee') return decrire(premier, noms);
      // sinon, le dernier événement est l'aboutissement du geste
      return details.at(-1) ?? 'a ajouté une fiche';
    }
  }
}

/** Ce que les événements ne disent que par identifiant, au nom qu'il porte à la lecture. */
interface Noms {
  personne(id: Id): string;
  emplacement(id: Id): string;
  serie(id: Id): string;
  /** Un tome de la série, possédé ou non. */
  tome(serieId: Id, tome: Tome | undefined): string;
  manquant(serieId: Id, manquantId: Id): string;
  album(id: Id): string;
  exemplaire(id: Id): string;
  souhait(id: Id): string;
  /** Version des exemplaires actuellement retirés : celle de leur dernier retrait. */
  versionRetiree: Map<Id, number>;
}

async function lireNoms(vues: Vues, comptes: DepotComptes, b: Id): Promise<Noms> {
  const bibliotheque = await vues.bibliotheque(b);
  const personnes = await comptes.noms(bibliotheque.membres.map(({ compteId }) => compteId));
  const emplacements = new Map(bibliotheque.emplacements.map(({ id, nom }) => [id, nom]));
  const series = new Map((await vues.series(b)).map((serie) => [serie.id, serie]));
  const albums = new Map((await vues.albums(b)).map((album) => [album.id, album]));
  const exemplaires = await vues.exemplaires(b);
  const albumDe = new Map(
    [...exemplaires, ...(await vues.souhaits(b))].map(({ id, albumId }) => [id, albumId]),
  );

  const tome = (serieId: Id | null, lu: Tome | null | undefined) =>
    [serieId && series.get(serieId)?.nom, lu?.libelle].filter(Boolean).join(' ');
  const album = (id: Id | undefined) => {
    const fiche = id === undefined ? undefined : albums.get(id);
    return citer(
      [fiche && tome(fiche.serieId, fiche.tome), fiche?.titre].filter(Boolean).join(', '),
    );
  };

  return {
    personne: (id) => personnes.get(id) ?? 'un ancien membre',
    emplacement: (id) => citer(emplacements.get(id)),
    serie: (id) => citer(series.get(id)?.nom),
    tome: (serieId, lu) => citer(tome(serieId, lu)),
    manquant: (serieId, manquantId) => {
      const notes = series.get(serieId)?.manquants;
      return citer(tome(serieId, notes?.find((note) => note.manquantId === manquantId)?.tome));
    },
    album,
    exemplaire: (id) => album(albumDe.get(id)),
    souhait: (id) => album(albumDe.get(id)),
    versionRetiree: new Map(
      exemplaires.filter(({ retire }) => retire).map(({ id, version }) => [id, version]),
    ),
  };
}

/** Un événement, écrit pour suivre le nom de son auteur. */
function decrire(enregistre: EvenementEnregistre, noms: Noms): string {
  const id = objet(enregistre);
  const evt = enregistre as unknown as EvenementMetier;
  switch (evt.type) {
    case 'BibliothequeCreee':
      return `a créé la bibliothèque ${citer(evt.donnees.nom)}`;
    case 'MembreInvite':
      return `a créé une invitation au rôle ${citer(ROLES[evt.donnees.role])}`;
    case 'InvitationRevoquee':
      return 'a révoqué une invitation';
    case 'MembreArrive': {
      const { compteId } = evt.donnees;
      if (compteId === enregistre.auteurId) return 'a rejoint la bibliothèque';
      return `a ajouté ${noms.personne(compteId)} à la bibliothèque`;
    }
    case 'RoleChange': {
      const { compteId, role } = evt.donnees;
      return `a donné à ${noms.personne(compteId)} le rôle ${citer(ROLES[role])}`;
    }
    case 'MembreParti': {
      const { compteId } = evt.donnees;
      if (compteId === enregistre.auteurId) return 'a quitté la bibliothèque';
      return `a retiré ${noms.personne(compteId)} de la bibliothèque`;
    }
    case 'EmplacementAjoute':
      return `a ajouté l’emplacement ${citer(evt.donnees.nom)}`;
    case 'EmplacementRenomme':
      return `a renommé un emplacement en ${citer(evt.donnees.nom)}`;
    case 'EmplacementRetire':
      return `a retiré l’emplacement ${noms.emplacement(evt.donnees.emplacementId)}`;

    case 'SerieAjoutee':
      return `a ajouté la série ${citer(evt.donnees.nom)}`;
    case 'SerieRenommee':
      return `a renommé une série en ${citer(evt.donnees.nom)}`;
    case 'SuiviActive':
      return `a activé les tomes manquants de ${noms.serie(id)}`;
    case 'SuiviArrete':
      return `a masqué les tomes manquants de ${noms.serie(id)}`;
    case 'ManquantNote':
      return `a noté le tome manquant ${noms.tome(id, evt.donnees.tome)}`;
    case 'ManquantRetire':
      return `a retiré le tome manquant ${noms.manquant(id, evt.donnees.manquantId)}`;
    case 'TrouIgnore':
    case 'TrouRetabli': {
      const { numero } = evt.donnees;
      const verbe = evt.type === 'TrouIgnore' ? 'ignoré' : 'rétabli';
      return `a ${verbe} le tome manquant ${noms.tome(id, { libelle: String(numero), numero })}`;
    }

    case 'AlbumAjoute':
      return `a ajouté la fiche ${noms.album(id)}`;
    case 'AlbumCorrige':
      return `a corrigé la fiche ${noms.album(id)}`;
    case 'IsbnAssocie':
      return `a associé un ISBN à ${noms.album(id)}`;

    case 'ExemplaireAjoute':
      return `a ajouté ${noms.exemplaire(id)}`;
    case 'ProprietairesDefinis': {
      const { proprietaires } = evt.donnees;
      if (proprietaires.length === 0) return `a retiré le propriétaire de ${noms.exemplaire(id)}`;
      return `a attribué ${noms.exemplaire(id)} à ${enumerer(proprietaires.map(noms.personne))}`;
    }
    case 'ExemplaireDeplace': {
      const { emplacementId } = evt.donnees;
      if (emplacementId === null) return `a mis ${noms.exemplaire(id)} à ranger`;
      return `a rangé ${noms.exemplaire(id)} dans ${noms.emplacement(emplacementId)}`;
    }
    case 'DedicaceNotee':
      return `a noté la dédicace de ${noms.exemplaire(id)}`;
    case 'DedicaceRetiree':
      return `a retiré la dédicace de ${noms.exemplaire(id)}`;
    case 'RemarqueModifiee':
      return `a modifié la remarque de ${noms.exemplaire(id)}`;
    case 'ExemplaireRetire':
      return `a retiré ${noms.exemplaire(id)}`;
    case 'ExemplaireRetabli':
      return `a rétabli ${noms.exemplaire(id)}`;

    case 'SouhaitAjoute':
      return `a souhaité ${noms.souhait(id)}`;
    case 'SouhaitCommande':
      return `a commandé ${noms.souhait(id)}`;
    case 'SouhaitRecu':
      return `a reçu ${noms.souhait(id)}`;
    case 'SouhaitAbandonne':
      return `a abandonné le souhait ${noms.souhait(id)}`;
  }
}

const ROLES = { membre: 'Membre', invite: 'Invité' };

const enumeration = new Intl.ListFormat('fr');
const enumerer = (noms: string[]): string => enumeration.format(noms);

const citer = (nom: string | undefined): string => `« ${nom ?? ''} »`;

/** L'identifiant de ce que l'événement a changé. */
function objet({ flux }: { flux: string }): Id {
  return flux.slice(flux.indexOf('-') + 1);
}
