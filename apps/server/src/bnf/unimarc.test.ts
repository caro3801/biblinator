import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { lireNotices } from './unimarc.ts';

/** Réponse de la BnF enregistrée le 2026-12-26. */
const enregistree = (nom: string) =>
  readFileSync(join(import.meta.dirname, 'reponses', `${nom}.xml`), 'utf8');

type Zone = [etiquette: string, ...sousZones: [code: string, valeur: string][]];

/** Réponse inventée, pour les cas que les réponses enregistrées ne couvrent pas. */
function reponse(...zones: Zone[]): string {
  const champs = zones.map(([etiquette, ...sousZones]) => {
    const contenu = sousZones.map(
      ([code, valeur]) => `<m:subfield code="${code}">${valeur}</m:subfield>`,
    );
    return `<m:datafield tag="${etiquette}" ind1=" " ind2=" ">${contenu.join('')}</m:datafield>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>
    <s:searchRetrieveResponse xmlns:s="http://www.loc.gov/zing/srw/"><s:records><s:record><s:recordData>
      <m:record xmlns:m="info:lc/xmlns/marcxchange-v2" id="ark:/12148/cb00000000x">
        <m:leader>     cam  22        450 </m:leader>${champs.join('')}
      </m:record>
    </s:recordData></s:record></s:records></s:searchRetrieveResponse>`;
}

const BLACKSAD = '9782205049657';
const uneFiche = (...zones: Parameters<typeof reponse>) =>
  lireNotices(reponse(...zones), null)[0]?.fiche;

describe('lireNotices', () => {
  it('lit la fiche de Blacksad', () => {
    expect(lireNotices(enregistree('blacksad'), BLACKSAD)).toEqual([
      {
        fiche: {
          serie: 'Blacksad',
          tome: { libelle: '1', numero: 1 },
          titre: 'Quelque part entre les ombres',
          auteurs: ['Juan Díaz Canales', 'Juanjo Guarnido'],
          editeur: 'Dargaud',
          isbn: BLACKSAD,
        },
        correspondance: 'exacte',
        lien: 'https://catalogue.bnf.fr/ark:/12148/cb37198722j',
      },
    ]);
  });

  // relevés au dos de trois BD ; Lanfeust, de 1999, n'a qu'un ISBN à dix chiffres dans le catalogue
  it.each([
    [
      'nains',
      '9782302053694',
      {
        serie: 'Nains',
        tome: { libelle: '5', numero: 5 },
        titre: 'Tiss du bouclier',
        auteurs: ['Nicolas Jarry', 'Pierre-Denis Goux', 'Nicolas Demare'],
        editeur: 'Soleil',
      },
    ],
    [
      'lanfeust',
      '9782877649230',
      {
        serie: 'Lanfeust de Troy',
        tome: { libelle: '7', numero: 7 },
        titre: 'Les pétaures se cachent pour mourir',
        auteurs: ['Christophe Arleston', 'Didier Tarquin'],
        editeur: 'Soleil',
      },
    ],
    [
      'peau-d-homme',
      '9782344010648',
      {
        serie: null,
        tome: null,
        titre: "Peau d'homme",
        auteurs: ['Hubert', 'Zanzim'],
        editeur: 'Glénat',
      },
    ],
  ])('lit la fiche réelle « %s »', (nom, isbn, fiche) => {
    expect(lireNotices(enregistree(nom), isbn)).toMatchObject([
      { fiche: { ...fiche, isbn }, correspondance: 'exacte' },
    ]);
  });

  it('joint le titre de partie au titre', () => {
    const titres = lireNotices(enregistree('okko-cycle-terre'), null).map((n) => n.fiche.titre);

    expect(titres).toContain('Le cycle de la terre, Deuxième partie');
  });

  it('ne prend pas la collection de l’éditeur pour la série', () => {
    const notices = lireNotices(enregistree('okko-cycle-terre'), '9782756008677');
    const exacte = notices.find((n) => n.correspondance === 'exacte');

    expect(exacte?.fiche).toMatchObject({ serie: 'Okko', tome: { numero: 4 } });
    expect(
      uneFiche(
        ['200', ['a', 'Titre']],
        ['225', ['a', 'Terres de légendes']],
        ['410', ['t', 'Terres de légendes (Paris)']],
      ),
    ).toMatchObject({ serie: null, tome: null });
  });

  it('à défaut de 461, prend la série et le tome en 225, hors collection', () => {
    expect(
      uneFiche(
        ['225', ['a', 'Poisson pilote']],
        ['225', ['a', 'Okko'], ['v', 'volume 2']],
        ['410', ['t', 'Poisson pilote']],
      ),
    ).toMatchObject({ serie: 'Okko', tome: { libelle: '2', numero: 2 } });
  });

  it.each([
    ['volume 2', { libelle: '2', numero: 2 }],
    ['Vol. 3', { libelle: '3', numero: 3 }],
    ['tome 4', { libelle: '4', numero: 4 }],
    ['[5]', { libelle: '5', numero: 5 }],
    ['1-5', { libelle: '1-5', numero: null }],
  ])('lit le tome « %s »', (volume, tome) => {
    expect(uneFiche(['461', ['t', 'Okko'], ['v', volume]])?.tome).toEqual(tome);
  });

  it.each([
    ['Blacksad.', 'Blacksad'],
    ['Et après...', 'Et après...'],
  ])('lit la série « %s »', (titre, serie) => {
    expect(uneFiche(['461', ['t', titre]])?.serie).toBe(serie);
  });

  it('prend l’éditeur en 214 à défaut de 210', () => {
    expect(uneFiche(['214', ['a', 'Paris'], ['c', 'Delcourt']])?.editeur).toBe('Delcourt');
  });

  it('lit une fiche presque vide', () => {
    expect(uneFiche()).toEqual({
      serie: null,
      tome: null,
      titre: null,
      auteurs: [],
      editeur: null,
      isbn: null,
    });
  });

  it('dit « proche » quand l’ISBN n’est ni en 010 ni en 073', () => {
    const [notice] = lireNotices(enregistree('blacksad'), '9782756023861');

    expect(notice).toMatchObject({ correspondance: 'proche', fiche: { isbn: BLACKSAD } });
  });

  it('reconnaît un ISBN présent seulement en 073', () => {
    const [notice] = lireNotices(reponse(['073', ['a', BLACKSAD]]), BLACKSAD);

    expect(notice).toMatchObject({ correspondance: 'exacte', fiche: { isbn: BLACKSAD } });
  });

  it('ne tient pas un ISBN fait de zéros pour un ISBN', () => {
    const notices = lireNotices(enregistree('isbn-inexistant'), '9780000000002');

    expect(notices.map((n) => n.correspondance)).toEqual(['proche', 'proche']);
    expect(notices[0]?.fiche.isbn).toBeNull();
  });

  it('ne garde que les textes imprimés', () => {
    const video = reponse(['200', ['a', 'Astérix']]).replace('     cam', '     cgm');

    expect(lireNotices(video, null)).toEqual([]);
  });

  it('ne rend rien pour une réponse vide', () => {
    expect(lireNotices(enregistree('vide'), null)).toEqual([]);
  });

  it.each([
    ['tronqué', enregistree('blacksad').slice(0, 2000)],
    ['qui n’est pas du XML', 'Service indisponible'],
    ['d’une autre nature', '<html><body>Maintenance</body></html>'],
    [
      'avec une DTD',
      reponse(['200', ['a', 'x']]).replace('?>', '?><!DOCTYPE a [<!ENTITY x "y">]>'),
    ],
    [
      'de diagnostic',
      '<s:searchRetrieveResponse xmlns:s="http://www.loc.gov/zing/srw/"><s:diagnostics/></s:searchRetrieveResponse>',
    ],
  ])('refuse un document %s', (_nature, xml) => {
    expect(() => lireNotices(xml, null)).toThrow();
  });
});
