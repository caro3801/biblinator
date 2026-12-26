export interface Csv {
  colonnes: string[];
  /** Une entrée par ligne du tableur après l'en-tête, lignes vides comprises. */
  lignes: Record<string, string>[];
}

export interface FormatCsv {
  lire(contenu: Uint8Array): Csv;
  ecrire(colonnes: string[], lignes: string[][]): string;
}

export interface Empreinte {
  sha256(contenu: string): string;
}
