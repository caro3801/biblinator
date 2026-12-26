import { describe, expect, it } from 'vitest';
import { empreinte } from './empreinte.ts';

describe('empreinte', () => {
  it('donne le SHA-256 en hexadécimal du texte en UTF-8', () => {
    expect(empreinte.sha256('é')).toBe(
      '4a99557e4033c3539de2eb65472017cad5f9557f7a0625a09f1c3f6e2ba69c4c',
    );
  });
});
