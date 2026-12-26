import type { RechercheDeNotices } from '@bedenator/application';
import { ErreurMetier, normaliserIsbn } from '@bedenator/domain';
import { lireNotices } from './unimarc.ts';

const ADRESSE = 'https://catalogue.bnf.fr/api/SRU';
const DELAI_MS = 15_000;
const FICHES_MAX = '20';

type Criteres = Parameters<RechercheDeNotices['chercher']>[0];

export function rechercheBnf(requeter: typeof fetch = fetch): RechercheDeNotices {
  async function interroger(requete: string, isbn: string | null) {
    const url = new URL(ADRESSE);
    url.search = new URLSearchParams({
      version: '1.2',
      operation: 'searchRetrieve',
      query: requete,
      recordSchema: 'unimarcXchange',
      maximumRecords: FICHES_MAX,
    }).toString();

    // le délai couvre aussi la lecture du corps
    const abandon = new AbortController();
    const minuterie = setTimeout(() => abandon.abort(), DELAI_MS);
    try {
      const reponse = await requeter(url, {
        headers: { 'user-agent': 'Bedenator' },
        signal: abandon.signal,
      });
      if (!reponse.ok) throw new Error(`HTTP ${reponse.status}`);
      return lireNotices(await reponse.text(), isbn);
    } catch {
      throw new ErreurMetier('NOTICES_INDISPONIBLES', {
        message: 'La BnF ne répond pas. Vous pouvez saisir la BD à la main.',
      });
    } finally {
      clearTimeout(minuterie);
    }
  }

  return {
    async chercher(criteres: Criteres) {
      if ('isbn' in criteres) {
        const isbn = normaliserIsbn(criteres.isbn);
        if (!isbn) throw new ErreurMetier('ISBN_INVALIDE');
        return interroger(`bib.fuzzyISBN adj "${isbn}"`, isbn);
      }

      const titre = termes(criteres.titre);
      if (!titre) return [];
      const auteur = termes(criteres.auteur ?? '');
      const requete = [`bib.title all "${titre}"`, auteur && `bib.author all "${auteur}"`];
      return interroger(requete.filter(Boolean).join(' and '), null);
    },
  };
}

/** Sans ce qui fermerait la chaîne entre guillemets ou y servirait de joker. */
function termes(saisie: string): string {
  return saisie.replace(/["\\*?^]/g, ' ').replace(/\s+/g, ' ').trim();
}
