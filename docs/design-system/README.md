# Design system de Bédénator

Approuvé par la maîtrise d'ouvrage le 2026-12-26, avec la fiche d'une BD et l'aperçu d'import. Il applique les principes d'interface de la section 11 de la spec. Valeurs exactes et rendu de référence : [`systeme.css`](systeme.css). En cas d'écart avec ce fichier, la spec fait foi pour le comportement, `systeme.css` pour l'apparence.

## Règles

- Un écran n'utilise que les jetons et les composants du design system. S'il manque un composant, on l'ajoute ici d'abord.
- Aucune couleur, taille de texte ou espace écrit en dur dans un écran : toujours un jeton.
- Contraste mesuré par un test : 4,5 pour le texte, 3 pour les bordures utiles et le focus.
- Toute cible tactile fait au moins 44 px. La couleur n'est jamais le seul signal.
- Mobile d'abord. Points de rupture : 640 px (deux colonnes) et 1024 px (menu à gauche ; en dessous, menu en bas). Aucun autre.
- `prefers-reduced-motion` coupe les animations.

## Jetons

| Rôle | Valeur |
|---|---|
| Fond, surface | `#f7f9fa`, `#ffffff` |
| Texte, texte secondaire | `#13202b`, `#4b5b68` |
| Bleu nuit, bleu clair | `#12355b`, `#e4ebf2` |
| Action, survol | `#b93f17`, `#983210` |
| Erreur, son fond | `#a1122b`, `#fcedef` |
| Réussite, son fond | `#17633f`, `#e7f4ed` |
| Commandé : texte, fond, bord | `#5c4500`, `#fff3c4`, `#8f6e00` |
| Dédicacé | `#ffc21a`, cerclé de `#13202b` |
| Bord de champ, manquant, filet décoratif | `#7c8d9b`, `#6c7d8a`, `#d3dce2` |
| Focus | double anneau `#f7f9fa` puis `#1f6feb` |
| Textes | 14, 16, 19 et 26 px, en `rem` ; 12 px seulement dans le menu du téléphone |
| Espaces | 4, 8, 12, 16, 24 et 32 px, en `rem` |
| Police | Schibsted Grotesk, servie par le site |

## Composants

| Composant | Règle |
|---|---|
| Case de tome | Possédé : pleine. Manquant : pointillés. Commandé : fond jaune, bord plein. Dédicacé : pastille. Double : « ×2 ». Affichée : anneau bleu nuit. Sans numéro : son libellé. |
| Bouton | Principal (orange, un seul par écran), secondaire (contour), discret (souligné), retrait (texte rouge). Il dit ce qu'il fait. Pendant l'envoi, son texte change (« Ajout en cours… »). |
| Champ | Étiquette visible au-dessus. Erreur en dessous, reliée au champ, commençant par « Erreur : » et disant quoi corriger. |
| Message | Information, réussite ou erreur : barre de couleur et texte qui se suffit. |
| Annulation | Bandeau sombre, 10 secondes, annoncé aux lecteurs d'écran. |
| Dialogue | Fenêtre au centre, voile derrière, titre et « Fermer ». Échap ferme, le focus revient à l'élément qui l'a ouvert. |
| Lien unique | Dialogue avec le lien et « Copier le lien ». Prévient si on ferme sans avoir copié. |
| Attente, vide | Squelette à la forme du contenu. Un écran vide propose l'action suivante. |

## Mots

On écrit BD, tome, série, emplacement, « Retirer la BD », et « exemplaire » seulement en cas de double. On évite item, volume, localisation, « Supprimer », copie. Le suivi d'une série s'intitule **« Signaler les tomes manquants »**.

## Fiche d'une BD

De haut en bas : retour à la collection ; série, case « Signaler les tomes manquants » et cases des tomes, le tome affiché étant cerclé ; titre, série et tome ; auteur, éditeur, ISBN ; « Corriger la fiche » et « Ajouter un exemplaire » ; puis les informations de l'exemplaire, une par ligne, avec « Changer » qui ouvre le champ sur place : emplacement, dédicace, propriétaire, remarque ; « Retirer la BD » ; date et auteur de l'ajout, avec un lien vers l'historique.

- **En double** : « Vous avez deux exemplaires », un bloc par exemplaire, « Retirer cet exemplaire ». BD sans série : la bande des tomes disparaît.
- **Invité** : ni bouton, ni manquant, ni historique.
- **Après le retrait du dernier exemplaire** : si la série est suivie et que le site compte ce tome comme manquant, sa case passe en pointillés. La fiche dit « Cette BD n'est plus dans votre collection. » et le bandeau propose « Annuler ».

## Aperçu d'import

De haut en bas : nombre de BD prêtes ; lignes en erreur, corrigeables sur place ou à ignorer une à une ; doubles, avec « Ce sont deux BD différentes » ; BD sans emplacement ; BD commandées, case déjà cochée ; ce que le site a compris, avec la liste complète repliée. Les boutons restent visibles en bas.

- **Sans erreur** : « Importer 236 BD ».
- **Avec des erreurs** : « Importer 234 BD sans ces 2 lignes ». Le bouton dit ce qui est laissé de côté et le fait.
- **Terminé** : « 236 BD importées. », puis « Voir la collection » et « Indiquer les propriétaires ».
