import type {
  AlbumVue,
  CaseVue,
  CollectionVue,
  ExemplaireVue,
  MembresVue,
  SouhaitVue,
} from '@bedenator/contracts';
import { calculerManquants, type AlbumPourManquants, type Id } from '@bedenator/domain';
import type {
  AlbumLu,
  DepotComptes,
  ExemplaireLu,
  Horloge,
  SerieLue,
  SouhaitLu,
} from '../ports.ts';
import {
  ouvrirBibliotheque,
  ouvrirEnMembre,
  type DependancesDeLecture,
  type Lecteur,
} from './acces.ts';

export async function lireCollection(
  { uow }: DependancesDeLecture,
  ctx: Lecteur,
): Promise<CollectionVue> {
  return uow.lire(async ({ vues, comptes }) => {
    const b = ctx.bibliothequeId;
    const { bibliotheque, role } = await ouvrirBibliotheque(vues, ctx);
    const enMembre = role === 'membre';

    const albums = assembler(await vues.albums(b), await vues.exemplaires(b));
    const possedes = albums.filter(({ exemplaires }) => exemplaires.length > 0);
    const parSerie = Map.groupBy(possedes, ({ serieId }) => serieId);
    const souhaits = enMembre ? await vues.souhaits(b) : [];
    const souhaitsLies = Map.groupBy(souhaits, ({ manquantId }) => manquantId);

    const series = (await vues.series(b)).flatMap((serie) => {
      const { id, version, nom, suivie } = serie;
      const siens = parSerie.get(id) ?? [];
      // vide, elle n'aurait rien à montrer à un invité
      if (siens.length === 0 && !(suivie && enMembre)) return [];

      const cases: CaseVue[] = siens.map((album) => ({ type: 'album', album }));
      if (enMembre) cases.push(...casesManquantes(serie, possedes, siens, souhaitsLies));
      return [{ id, version, nom, suivie, cases: cases.sort(parNumero) }];
    });

    const proprietaires = new Set(
      possedes.flatMap(({ exemplaires }) => exemplaires.flatMap((e) => e.proprietaires)),
    );
    const personnes = bibliotheque.membres
      .filter(({ compteId }) => enMembre || proprietaires.has(compteId))
      .map((personne) => ({ id: personne.compteId, role: personne.role }));

    return {
      version: bibliotheque.version,
      series: series.sort(parNom),
      horsSerie: parSerie.get(null) ?? [],
      emplacements: bibliotheque.emplacements
        .filter(({ retire }) => !retire)
        .map(({ id, nom }) => ({ id, nom }))
        .sort(parNom),
      personnes: await nommer(comptes, personnes),
    };
  });
}

export async function lireSouhaits(
  { uow }: DependancesDeLecture,
  ctx: Lecteur,
): Promise<SouhaitVue[]> {
  return uow.lire(async ({ vues }) => {
    const b = ctx.bibliothequeId;
    await ouvrirEnMembre(vues, ctx);

    const albums = new Map(
      assembler(await vues.albums(b), await vues.exemplaires(b)).map((album) => [album.id, album]),
    );
    const series = new Map((await vues.series(b)).map(({ id, nom }) => [id, nom]));

    return (await vues.souhaits(b)).flatMap(({ id, version, albumId, manquantId, statut }) => {
      const album = albums.get(albumId);
      if (!album || statut === 'recu' || statut === 'abandonne') return [];
      const serie = album.serieId === null ? null : (series.get(album.serieId) ?? null);
      return [{ id, version, album, serie, statut, manquantId }];
    });
  });
}

export async function lireMembres(
  { uow, horloge }: DependancesDeLecture & { horloge: Horloge },
  ctx: Lecteur,
): Promise<MembresVue> {
  return uow.lire(async ({ vues, comptes }) => {
    const { version, membres, invitations } = await ouvrirEnMembre(vues, ctx);
    const actuels = membres.flatMap(({ compteId, role }) =>
      role === 'ancien' ? [] : [{ id: compteId, role }],
    );
    const maintenant = horloge.maintenant().getTime();

    return {
      version,
      membres: (await nommer(comptes, actuels)).map(({ id, nom, role }) => ({
        compteId: id,
        nom,
        role,
      })),
      invitations: invitations.filter(({ expireLe }) => maintenant <= Date.parse(expireLe)),
    };
  });
}

/** Les albums et leurs exemplaires actifs, triés : tomes numérotés, puis libellés, puis titres. */
function assembler(albums: AlbumLu[], exemplaires: ExemplaireLu[]): AlbumVue[] {
  const actifs = new Map<Id, ExemplaireVue[]>();
  for (const { albumId, retire, ...exemplaire } of exemplaires) {
    if (retire) continue;
    const siens = actifs.get(albumId);
    if (siens) siens.push(exemplaire);
    else actifs.set(albumId, [exemplaire]);
  }
  return albums
    .map((album) => ({ ...album, exemplaires: actifs.get(album.id) ?? [] }))
    .sort(
      (a, b) =>
        numeroDeTri(a.tome) - numeroDeTri(b.tome) ||
        alphabet.compare(a.tome?.libelle ?? '', b.tome?.libelle ?? '') ||
        alphabet.compare(a.titre ?? '', b.titre ?? ''),
    );
}

function casesManquantes(
  { suivie, manquants, ignores }: SerieLue,
  possedes: AlbumVue[],
  siens: AlbumVue[],
  souhaitsLies: Map<Id | null, SouhaitLu[]>,
): CaseVue[] {
  const notes = manquants.flatMap(({ retire, ...note }) => (retire ? [] : [note]));
  const souhaits = notes
    .flatMap(({ manquantId }) => souhaitsLies.get(manquantId) ?? [])
    .flatMap(({ albumId, manquantId, statut }) =>
      statut === 'abandonne' ? [] : [{ albumId, manquantId, statut }],
    );

  const albums: AlbumPourManquants[] = siens.map(({ id, tome, titre }) => ({
    albumId: id,
    tome,
    titre,
    possede: true,
  }));
  // règle 11 : reçu, l'album souhaité satisfait son manquant même s'il a changé de série ;
  // sans tome, il ne crée ni ne comble aucun trou dans celle-ci
  const souhaites = new Set(souhaits.map(({ albumId }) => albumId));
  for (const { id } of souhaites.size > 0 ? possedes : []) {
    if (souhaites.has(id)) albums.push({ albumId: id, tome: null, titre: null, possede: true });
  }

  return calculerManquants({
    suivie,
    albums,
    notes,
    ignores,
    souhaits,
  }).map((manquant) => ({ type: 'manquant', ...manquant }));
}

/** Les comptes supprimés, sans nom, vont à la fin. */
async function nommer<P extends { id: Id }>(
  comptes: DepotComptes,
  personnes: P[],
): Promise<(P & { nom: string | null })[]> {
  const noms = await comptes.noms(personnes.map(({ id }) => id));
  return personnes
    .map((personne) => ({ ...personne, nom: noms.get(personne.id) ?? null }))
    .sort((a, b) => Number(a.nom === null) - Number(b.nom === null) || parNom(a, b));
}

/** Ordre du français, sans casse ni accents, « Tome 9 » avant « Tome 10 ». */
const alphabet = new Intl.Collator('fr', { numeric: true });

// les tris sont stables : à égalité, la plus ancienne création reste devant

function parNom(a: { nom: string | null }, b: { nom: string | null }): number {
  return alphabet.compare(a.nom ?? '', b.nom ?? '');
}

function parNumero(a: CaseVue, b: CaseVue): number {
  const tome = (c: CaseVue) => (c.type === 'album' ? c.album.tome : c.tome);
  return numeroDeTri(tome(a)) - numeroDeTri(tome(b));
}

function numeroDeTri(tome: { numero: number | null } | null): number {
  return tome?.numero ?? Number.MAX_SAFE_INTEGER;
}
