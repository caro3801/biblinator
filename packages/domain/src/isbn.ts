/** Somme pondérée des chiffres ; « X » vaut 10. */
function somme(chiffres: string, poids: (rang: number) => number): number {
  return [...chiffres].reduce(
    (total, chiffre, rang) => total + (chiffre === 'X' ? 10 : Number(chiffre)) * poids(rang),
    0,
  );
}

function cle13(douzeChiffres: string): string {
  const reste = somme(douzeChiffres, (rang) => (rang % 2 === 0 ? 1 : 3)) % 10;
  return String((10 - reste) % 10);
}

/** ISBN-13 sans tirets, ou `null` si la saisie n'est pas un ISBN à la clé juste. */
export function normaliserIsbn(saisie: string): string | null {
  const isbn = saisie.replace(/[\s\p{Pd}]/gu, '').toUpperCase();

  if (/^\d{9}[\dX]$/.test(isbn)) {
    if (somme(isbn, (rang) => 10 - rang) % 11 !== 0) return null;
    const debut = `978${isbn.slice(0, 9)}`;
    return debut + cle13(debut);
  }

  if (/^97[89]\d{10}$/.test(isbn)) {
    return cle13(isbn.slice(0, 12)) === isbn.slice(12) ? isbn : null;
  }

  return null;
}
