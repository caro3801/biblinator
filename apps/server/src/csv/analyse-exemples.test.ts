import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { analyserInventaire, analyserManquants } from '@bedenator/application';
import { describe, expect, it } from 'vitest';
import { lireCsv } from './lire-csv.ts';

const exemples = join(
  import.meta.dirname,
  '../../../../packages/application/src/import/exemples',
);
const lire = (nom: string) => readFileSync(join(exemples, nom), 'utf8');
const octets = (texte: string) => new TextEncoder().encode(texte);
const inventaire = (texte: string) => analyserInventaire(lireCsv(octets(texte)));

describe('analyse des exemples', () => {
  it('lit l’inventaire', () => {
    expect(inventaire(lire('inventaire.csv')).map((ligne) => [ligne.cle, ligne.etat])).toEqual([
      ['inv:2', 'ok'],
      ['inv:3:1', 'ok'],
      ['inv:3:2', 'ok'],
      ['inv:3:3', 'ok'],
      ['inv:5', 'ok'],
    ]);
  });

  it('donne le même résultat avec un autre séparateur, un BOM, Windows, « 1.0 » et VRAI', () => {
    const texte =
      'Série / Titre,Tome,Titre du tome,Dédicace\nVarne,1,La Mine,TRUE\nVarne,2,,FALSE\n';
    const variante =
      '\uFEFFSérie / Titre;Tome;Titre du tome;Dédicace\r\nVarne;1.0;La Mine;VRAI\r\nVarne;2.0;;FAUX\r\n';

    expect(inventaire(variante)).toEqual(inventaire(texte));
    expect(inventaire(variante)[0]).toMatchObject({
      dedicace: true,
      album: { tome: { libelle: '1', numero: 1 } },
    });
  });

  it('lit les manquants', () => {
    const lignes = analyserManquants(lireCsv(octets(lire('manquants.csv'))));

    expect(
      lignes.map((ligne) => [
        ligne.cle,
        ligne.etat,
        ligne.manquants.map((manquant) => manquant.tome.libelle),
        ligne.semblecommande,
      ]),
    ).toEqual([
      ['manq:2', 'ok', ['2', '3'], false],
      ['manq:3', 'ok', ['4 et +'], true],
    ]);
  });
});
