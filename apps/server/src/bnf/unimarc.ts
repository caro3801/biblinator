import type { Notice } from '@bedenator/application';
import { lireTome, normaliser, normaliserIsbn, type Tome } from '@bedenator/domain';
import { SaxesParser } from 'saxes';

const SRU = 'http://www.loc.gov/zing/srw/';
const MARCXCHANGE = 'info:lc/xmlns/marcxchange-v2';

interface Element {
  nom: string;
  uri: string;
  attributs: Record<string, string>;
  enfants: Element[];
  texte: string;
}

interface Zone {
  etiquette: string;
  valeurs(code: string): string[];
}

/**
 * Les fiches d'une réponse SRU de la BnF en unimarcXchange. Lève une erreur si le document est
 * illisible : il vient de l'extérieur, et une DTD est refusée.
 */
export function lireNotices(xml: string, isbnCherche: string | null): Notice[] {
  const racine = lireXml(xml);
  if (racine.nom !== 'searchRetrieveResponse' || racine.uri !== SRU) {
    throw new Error('Ce n’est pas une réponse SRU');
  }
  const fiches = descendants(racine).filter((e) => e.nom === 'record' && e.uri === MARCXCHANGE);
  if (!fiches.length && racine.enfants.some((e) => e.nom === 'diagnostics')) {
    throw new Error('La recherche a été refusée');
  }
  return fiches.flatMap((fiche) => lireNotice(fiche, isbnCherche) ?? []);
}

function lireXml(xml: string): Element {
  const document: Element = { nom: '', uri: '', attributs: {}, enfants: [], texte: '' };
  const ouverts = [document];
  const parseur = new SaxesParser({ xmlns: true });
  parseur.on('doctype', () => {
    throw new Error('DTD refusée');
  });
  parseur.on('opentag', ({ local, uri, attributes }) => {
    const element: Element = {
      nom: local,
      uri,
      attributs: Object.fromEntries(Object.values(attributes).map((a) => [a.local, a.value])),
      enfants: [],
      texte: '',
    };
    ouverts.at(-1)!.enfants.push(element);
    ouverts.push(element);
  });
  parseur.on('text', (texte) => {
    ouverts.at(-1)!.texte += texte;
  });
  parseur.on('closetag', () => {
    ouverts.pop();
  });
  // sans gestionnaire d'erreur, saxes lève à la première faute
  parseur.write(xml).close();
  return document.enfants[0]!;
}

function descendants(element: Element): Element[] {
  return element.enfants.flatMap((enfant) => [enfant, ...descendants(enfant)]);
}

/** `null` pour ce qui n'est pas un texte imprimé (film, disque) ou n'a pas d'adresse. */
function lireNotice(record: Element, isbnCherche: string | null): Notice | null {
  const id = record.attributs.id ?? '';
  const guide = record.enfants.find((e) => e.nom === 'leader')?.texte;
  if (guide?.[6] !== 'a' || !/^ark:\/12148\/\w+$/.test(id)) return null;

  const zones: Zone[] = record.enfants
    .filter((e) => e.nom === 'datafield')
    .map((champ) => ({
      etiquette: champ.attributs.tag ?? '',
      valeurs: (code) =>
        champ.enfants
          .filter((e) => e.attributs.code === code)
          .map((e) => e.texte.trim())
          .filter(Boolean),
    }));
  const lire = (etiquette: string, code: string) =>
    zones.filter((z) => z.etiquette === etiquette).flatMap((z) => z.valeurs(code));

  const isbns = [...lire('073', 'a'), ...lire('010', 'a')]
    // le catalogue met parfois des zéros faute d'ISBN
    .filter((saisie) => /[1-9]/.test(saisie))
    .flatMap((saisie) => normaliserIsbn(saisie) ?? []);
  const exacte = isbnCherche !== null && isbns.includes(isbnCherche);
  const titres = [...lire('200', 'a').slice(0, 1), ...lire('200', 'h')];
  const auteurs = zones
    .filter((z) => ['700', '701', '702'].includes(z.etiquette))
    .map((z) => [...z.valeurs('b'), ...z.valeurs('a')].join(' '))
    .filter(Boolean);

  return {
    fiche: {
      ...lireSerie(zones),
      titre: titres.join(', ') || null,
      auteurs: [...new Set(auteurs)],
      editeur: lire('210', 'c')[0] ?? lire('214', 'c')[0] ?? null,
      isbn: exacte ? isbnCherche : (isbns[0] ?? null),
    },
    correspondance: exacte ? 'exacte' : 'proche',
    lien: `https://catalogue.bnf.fr/${id}`,
  };
}

/** La 461, à défaut une 225 qui n'est pas une collection de l'éditeur (reprise en 410). */
function lireSerie(zones: Zone[]): { serie: string | null; tome: Tome | null } {
  const collections = zones
    .filter((z) => z.etiquette === '410')
    .flatMap((z) => z.valeurs('t'))
    .map((titre) => normaliser(titre.replace(/ \(.*\)$/, '')));
  const zone =
    zones.find((z) => z.etiquette === '461' && z.valeurs('t').length) ??
    zones.find(
      (z) =>
        z.etiquette === '225' &&
        z.valeurs('a').some((titre) => !collections.includes(normaliser(titre))),
    );
  if (!zone) return { serie: null, tome: null };

  const titre = zone.valeurs(zone.etiquette === '461' ? 't' : 'a')[0]!;
  // « volume 2 », « [4] »
  const volume = zone
    .valeurs('v')[0]
    ?.replace(/[[\]]/g, '')
    .replace(/^\s*(volume|vol\.|tome|t\.)\s*/i, '');
  return {
    // « Blacksad. » perd son point, « Et après... » garde les siens
    serie: titre.replace(/(?<!\.)\.$/, ''),
    tome: volume ? lireTome(volume) : null,
  };
}
