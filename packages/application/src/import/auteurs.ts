/** Découpe aux virgules, sauf entre parenthèses. */
export function separerAuteurs(texte: string): string[] {
  const auteurs: string[] = [];
  let courant = '';
  let profondeur = 0;

  for (const caractere of texte) {
    if (caractere === '(') profondeur++;
    if (caractere === ')' && profondeur > 0) profondeur--;
    if (caractere === ',' && profondeur === 0) {
      auteurs.push(courant);
      courant = '';
    } else {
      courant += caractere;
    }
  }
  auteurs.push(courant);

  return auteurs.map((auteur) => auteur.trim()).filter(Boolean);
}
