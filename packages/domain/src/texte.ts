/** Forme de comparaison d'un texte : sans casse, accents, ligatures ni espaces superflus. */
export function normaliser(texte: string): string {
  return texte
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replaceAll('œ', 'oe')
    .replaceAll('æ', 'ae')
    .replace(/[’‘‛ʼ＇]/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}
