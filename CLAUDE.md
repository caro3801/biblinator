# Bédénator

Application web TypeScript auto-hébergée. Conception : `docs/superpowers/specs/2026-12-26-bedenator-design.md`. Plan : `docs/superpowers/plans/2026-12-26-lot-1-socle.md`.

## Suivi des tâches (beads)

- Toujours `scripts/bd`, jamais `bd` directement : beads ne doit rien envoyer sur internet.
- Avant tout commit qui inclut les tâches, lancer `scripts/bd export -o .beads/issues.jsonl`.
- Vérification de l'isolement : `bash scripts/bd.test.sh`.

## Contraintes globales

- TDD strict : aucun code de production sans un test vu en échec d'abord.
- `domain` n'importe aucune bibliothèque ni aucun autre paquet. `application` n'importe que `domain` et, en `import type` seulement (sauf dans ses tests), `contracts`. `contracts` n'importe que Zod et les types de `domain`.
- Vocabulaire métier en français sans accent dans le code (`Exemplaire`, `proprietaires`) ; interface en français avec accents.
- Identifiants : UUID v7, fournis par le port `GenerateurIdentifiants`. Dates fournies par le port `Horloge`.
- Un événement enregistré n'est jamais modifié ni supprimé. Il ne contient ni e-mail ni nom de personne ayant un compte.
- Chaque événement, vue et route porte `bibliothequeId` ; aucun code ne suppose une bibliothèque unique.
- Mot de passe : 12 caractères minimum, Argon2id. Session : 30 jours glissants. Invitation : 7 jours. Réinitialisation : 1 heure.
- Le lien de la feuille en ligne et l'inventaire réel ne vont jamais dans git. `data/` est ignoré.
- Aucun `git push` sans demande de la maîtrise d'ouvrage.
- Interface : appliquer le tableau « Principes d'interface » de la section 11 de la spec. Chaque écran couvre ses états vide, chargement, erreur, données partielles et succès. Action réversible : immédiate, avec « Annuler » ; irréversible : confirmation. Un bouton n'est désactivé que pendant l'envoi.
- Écran de référence : 360 px. Clavier, contrastes WCAG AA, cibles tactiles de 44 px.
- Le propriétaire n'est pas mis en avant dans le tableau : fiche et filtre seulement.
- Tests séparés en `test:unit` (sans conteneur) et `test:integration` (Testcontainers), lançables en parallèle. Attendre chaque processus par son numéro (`wait $u && wait $i`) : un `wait` seul masque les échecs.
- Versions figées par le fichier de verrouillage. Messages de commit terminés par `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`.

## Commandes de test

pnpm passe par corepack (le raccourci global demanderait sudo) : écrire `corepack pnpm`, pas `pnpm`.

- `corepack pnpm install`
- `corepack pnpm test:unit` (sans conteneur, contient le contrôle d'architecture `architecture.test.ts`)
- `corepack pnpm test:integration` (fichiers `*.integration.test.ts`)
- `corepack pnpm test:charge` (fichiers `*.charge.test.ts`, durées sur 10 000 exemplaires) : à lancer seul, jamais en parallèle
- `corepack pnpm typecheck`
- `corepack pnpm lint`

## Versions figées en arrière

- TypeScript 6.0 : `vue-tsc` 3.4 et `typescript-eslint` 8 refusent TypeScript 7.
- pnpm 10 : le corepack installé (0.24) ne sait pas lancer pnpm 11 ni 12.
