import { createHash } from 'node:crypto';
import type { Empreinte } from '@bedenator/application';

export const empreinte: Empreinte = {
  sha256: (contenu) => createHash('sha256').update(contenu, 'utf8').digest('hex'),
};
