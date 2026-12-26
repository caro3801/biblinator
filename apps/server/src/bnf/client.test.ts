import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { rechercheBnf } from './client.ts';

/** Réponse de la BnF enregistrée le 2026-12-26. */
const enregistree = (nom: string) =>
  readFileSync(join(import.meta.dirname, 'reponses', `${nom}.xml`), 'utf8');

const INDISPONIBLE = expect.objectContaining({
  code: 'NOTICES_INDISPONIBLES',
  details: { message: 'La BnF ne répond pas. Vous pouvez saisir la BD à la main.' },
});

function bnf(corps = enregistree('vide'), status = 200) {
  const requetes: { url: URL; options: RequestInit }[] = [];
  const recherche = rechercheBnf(async (url, options = {}) => {
    requetes.push({ url: new URL(String(url)), options });
    return new Response(corps, { status });
  });
  return { recherche, requetes };
}

async function critere(criteres: Parameters<ReturnType<typeof bnf>['recherche']['chercher']>[0]) {
  const { recherche, requetes } = bnf();
  await recherche.chercher(criteres);
  return requetes[0]?.url.searchParams.get('query');
}

describe('recherche à la BnF', () => {
  afterEach(() => vi.useRealTimers());

  it('cherche par ISBN, en n’envoyant que le critère et l’agent', async () => {
    const { recherche, requetes } = bnf(enregistree('blacksad'));

    const notices = await recherche.chercher({ isbn: '2-205-04965-8' });

    expect(notices).toMatchObject([{ correspondance: 'exacte', fiche: { serie: 'Blacksad' } }]);
    expect(requetes).toHaveLength(1);
    const { url, options } = requetes[0]!;
    expect(url.origin + url.pathname).toBe('https://catalogue.bnf.fr/api/SRU');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      version: '1.2',
      operation: 'searchRetrieve',
      query: 'bib.fuzzyISBN adj "9782205049657"',
      recordSchema: 'unimarcXchange',
      maximumRecords: '20',
    });
    expect(Object.keys(options).sort()).toEqual(['headers', 'signal']);
    expect(options.headers).toEqual({ 'user-agent': 'Bedenator' });
  });

  it('cherche par titre, avec ou sans auteur', async () => {
    expect(await critere({ titre: 'La diligence' })).toBe('bib.title all "La diligence"');
    expect(await critere({ titre: 'Persepolis', auteur: 'Satrapi' })).toBe(
      'bib.title all "Persepolis" and bib.author all "Satrapi"',
    );
    expect(await critere({ titre: 'Persepolis', auteur: '  ' })).toBe(
      'bib.title all "Persepolis"',
    );
  });

  it('ne laisse pas la saisie modifier la requête', async () => {
    expect(
      await critere({ titre: 'a" or bib.title all "b*', auteur: 'c\\" not ^d?' }),
    ).toBe('bib.title all "a or bib.title all b" and bib.author all "c not d"');
  });

  it('n’interroge pas la BnF pour un titre sans texte', async () => {
    const { recherche, requetes } = bnf();

    expect(await recherche.chercher({ titre: ' "* ' })).toEqual([]);
    expect(requetes).toEqual([]);
  });

  it('refuse un ISBN faux sans interroger la BnF', async () => {
    const { recherche, requetes } = bnf();

    await expect(recherche.chercher({ isbn: '9782205049650" or' })).rejects.toMatchObject({
      code: 'ISBN_INVALIDE',
    });
    expect(requetes).toEqual([]);
  });

  it.each([
    ['une erreur 500', enregistree('vide'), 500],
    ['un XML illisible', '<pas du xml', 200],
  ])('signale %s comme une indisponibilité', async (_cas, corps, status) => {
    const { recherche } = bnf(corps, status);

    await expect(recherche.chercher({ titre: 'Okko' })).rejects.toEqual(INDISPONIBLE);
  });

  it('signale une panne du réseau comme une indisponibilité', async () => {
    const recherche = rechercheBnf(async () => {
      throw new TypeError('fetch failed');
    });

    await expect(recherche.chercher({ titre: 'Okko' })).rejects.toEqual(INDISPONIBLE);
  });

  it('abandonne après 15 secondes sans réponse', async () => {
    vi.useFakeTimers();
    let abandonnee = false;
    const recherche = rechercheBnf(
      (_url, options) =>
        new Promise((_resoudre, rejeter) => {
          options?.signal?.addEventListener('abort', () => {
            abandonnee = true;
            rejeter(new DOMException('abandon', 'AbortError'));
          });
        }),
    );
    const attente = expect(recherche.chercher({ titre: 'Okko' })).rejects.toEqual(INDISPONIBLE);

    await vi.advanceTimersByTimeAsync(14_999);
    expect(abandonnee).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    await attente;
  });
});
