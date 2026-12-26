import { describe, expect, it } from 'vitest';

const styles = import.meta.glob<string>('./*.css', { query: '?raw', import: 'default', eager: true });
const sources = import.meta.glob<string>(
  ['../**/*.{vue,ts,css}', '../../*.{ts,html}', '!../**/*.test.ts', '!./jetons.css'],
  { query: '?raw', import: 'default', eager: true },
);

const jetons = new Map(
  [...(styles['./jetons.css'] ?? '').matchAll(/--([\w-]+):\s*(#[0-9a-f]{3,8});/g)].map(
    ([, nom, valeur]) => [nom!, valeur!],
  ),
);

function luminance(couleur: string) {
  const hexa = couleur.length === 4 ? couleur.replace(/[0-9a-f]/g, '$&$&') : couleur;
  const [r, v, b] = [1, 3, 5]
    .map((debut) => Number.parseInt(hexa.slice(debut, debut + 2), 16) / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r! + 0.7152 * v! + 0.0722 * b!;
}

function contraste(a: string, b: string) {
  const [sombre, clair] = [a, b].map((nom) => luminance(jetons.get(nom)!)).sort((x, y) => x - y);
  return (clair! + 0.05) / (sombre! + 0.05);
}

/** Chaque texte et les fonds sur lesquels il est écrit. */
const TEXTES: Record<string, string[]> = {
  texte: ['fond', 'surface', 'nuit-clair', 'erreur-fond', 'reussite-fond'],
  'texte-2': ['fond', 'surface', 'nuit-clair'],
  nuit: ['fond', 'surface', 'nuit-clair', 'erreur-fond', 'reussite-fond'],
  'sur-fonce': ['nuit', 'nuit-survol', 'action', 'action-fort', 'texte'],
  erreur: ['fond', 'surface', 'erreur-fond'],
  reussite: ['fond', 'surface', 'reussite-fond'],
  commande: ['commande-fond'],
};

/** Chaque bordure ou anneau et les couleurs qu'il touche. */
const BORDURES: Record<string, string[]> = {
  bord: ['fond', 'surface'],
  manque: ['fond', 'surface'],
  nuit: ['fond', 'surface'],
  action: ['fond', 'surface'],
  erreur: ['fond', 'surface', 'erreur-fond'],
  reussite: ['fond', 'reussite-fond'],
  'commande-bord': ['fond', 'surface', 'commande-fond'],
  // le contour de la pastille « dédicacé »
  texte: ['fond', 'surface', 'dedicace'],
  // double anneau : le premier se voit sur le foncé, le second sur le clair et contre le premier
  focus: ['fond', 'surface'],
  fond: ['nuit', 'action', 'texte'],
};

/** Ni texte ni information : filet, attente, ombre portée, voile derrière un dialogue. */
const DECORATIFS = ['filet', 'squelette', 'ombre', 'voile'];

const paires = (table: Record<string, string[]>) =>
  Object.entries(table).flatMap(([dessus, fonds]) => fonds.map((fond) => [dessus, fond] as const));

describe('couleurs', () => {
  it('chaque couleur de jetons.css est mesurée, ou décorative', () => {
    const mesurees = [...paires(TEXTES), ...paires(BORDURES)].flat();
    expect([...jetons.keys()].sort()).toEqual([...new Set([...mesurees, ...DECORATIFS])].sort());
  });

  it.each(paires(TEXTES))('texte « %s » sur « %s » : au moins 4,5', (texte, fond) => {
    expect(contraste(texte, fond)).toBeGreaterThanOrEqual(4.5);
  });

  it.each(paires(BORDURES))('bordure « %s » contre « %s » : au moins 3', (bordure, fond) => {
    expect(contraste(bordure, fond)).toBeGreaterThanOrEqual(3);
  });

  it('aucune couleur n’est écrite en dur hors de jetons.css', () => {
    expect(Object.keys(sources)).toEqual(
      expect.arrayContaining(['./base.css', '../App.vue', '../../index.html']),
    );
    const enDur = Object.entries(sources).flatMap(([fichier, source]) =>
      [
        ...source.matchAll(
          /#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})\b|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\(|:\s*(?:white|black|red|green|blue|gray|grey|yellow|orange)\b/gi,
        ),
      ].map(([couleur]) => `${fichier} : ${couleur}`),
    );
    expect(enDur).toEqual([]);
  });
});
