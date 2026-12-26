import { z } from 'zod';

// Zod essaie sinon `new Function`, que la politique de sécurité du site (`default-src 'self'`)
// refuse et signale à chaque ouverture. À importer avant tout schéma.
z.config({ jitless: true });
