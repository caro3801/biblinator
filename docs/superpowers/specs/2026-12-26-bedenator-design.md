# Bédénator : conception

Date : 2026-12-26. Statut : approuvé par la maîtrise d'ouvrage le 2026-12-26.

Ce document décrit l'ensemble du projet et détaille le lot 1 (le socle). Les lots 2 à 5 auront chacun leur propre conception courte.

Conventions : **[Décidé]** = demandé ou choisi par la maîtrise d'ouvrage. **[Proposé]** = proposé pendant la discussion, sans objection. **[Choix]** = décision prise à la rédaction, à vérifier à la relecture.

## 1. Intention

Deux personnes partagent une bibliothèque de BD, tenue aujourd'hui dans une feuille de calcul. Elles veulent un site, inspiré de BDGest Online, utilisable depuis un ordinateur ou un mobile, où l'on sait quelles BD on possède, où elles sont rangées, laquelle est dédicacée, laquelle est prêtée, et qui a fait quoi.

Ce qui distingue le projet : la bibliothèque est **commune à plusieurs personnes**, et chaque exemplaire peut avoir ses propriétaires.

## 2. Buts, non-buts, échecs

**Buts**
- Remplacer la feuille de calcul sans rien perdre de ce qu'elle contient.
- Distinguer les exemplaires de chacun, y compris quand un album est en double.
- Tracer toute action : qui, quoi, quand.
- Être utilisable debout dans une librairie, sur un téléphone.

**Non-buts**
- Synchroniser le site avec la feuille après la bascule.
- Construire dès maintenant les bibliothèques multiples ou le réseau d'échange (lots 4 et 5).
- Copier les données de BDGest ou Bédéthèque : leurs CGU interdisent la reproduction sans accord écrit.
- Suivre les BD empruntées à d'autres personnes.
- Vendre des albums, gérer le para-BD.
- Envoyer des relances de prêt par e-mail.

**Ce serait un échec si**
- le site faisait moins bien que la feuille (emplacements, manquants, remarques) ;
- on ne savait plus à qui est un exemplaire, ou si c'est le dédicacé qui a été prêté ;
- une panne du serveur faisait perdre l'historique.

## 3. Contraintes

- TypeScript partout, TDD strict, architecture hexagonale. **[Décidé]**
- Event sourcing et CQRS. **[Décidé]**
- Interface en Vue.js. **[Décidé]**
- Auto-hébergement. **[Décidé]** Livraison en Docker Compose. **[Proposé]**
- Connexion par identifiant et mot de passe ; Google peut-être plus tard. **[Décidé]**
- Collection illimitée : aucune limite codée. **[Décidé]** Cible de confort : 10 000 exemplaires. **[Choix]**
- HTTPS obligatoire : les navigateurs réservent la caméra aux pages sécurisées.
- Interface en français uniquement. **[Choix]**

## 4. Approches étudiées

| | Pour | Contre |
|---|---|---|
| **A. Application unique, PostgreSQL pour tout** | deux conteneurs, une sauvegarde, vues à jour immédiatement | couche d'event store à écrire |
| B. Framework tout-en-un (Next.js) | moins de plomberie au départ | mélange facilement interface et logique ; mises à jour majeures lourdes |
| C. KurrentDB et PostgreSQL | event sourcing le plus complet | deux bases, délai d'affichage, lourd pour environ 236 BD |

**Retenue : A**, avec Vue.js au lieu de React. **[Décidé]** L'event store étant derrière un port, passer à C reste possible.

## 5. Lots

| Lot | Contenu |
|---|---|
| **1. Socle** | comptes, bibliothèque, invitations et rôles, albums, séries, exemplaires (propriétaires, dédicace, emplacement), ajout à la main ou par ISBN tapé, import de la feuille, import/export CSV, attribution en lot, albums à acheter et commandés, séries à compléter et manquants, historique |
| **2. En magasin** | scan de code-barres, alerte « déjà possédé », wishlist partagée par lien et mot de passe, prêts et retours, consultation hors connexion |
| **3. Collection fine** | demandes d'emprunt par les invités, rééditions, statistiques, lu / non lu, état, prix d'achat |
| **4. Plusieurs bibliothèques** | un invité peut créer la sienne, y inviter des gens, et passer d'une bibliothèque à l'autre |
| **5. Plus tard** | réseau d'échange entre bibliothèques, revues, cotes saisies à la main avec leur historique, connexion Google |

« Lu / non lu », état, prix et hors connexion ont été cités comme oublis possibles, sans être confirmés. Ils sont placés ici comme proposition. **[Proposé]**

**Dans un futur lointain : des collections de jeux de société.** **[Décidé]** Rien n'est construit ni généralisé pour cela aujourd'hui. Le jour venu, bibliothèque, membres, emplacements, prêts, souhaits et historique devraient pouvoir resservir ; séries, tomes, ISBN et BnF sont propres aux BD. Les jeux auraient donc leurs propres agrégats, à côté de ceux des BD. **[Choix]**

## 6. Domaine

### Vocabulaire

- **Bibliothèque** : l'espace partagé. Au lot 1, il n'y en a qu'une, créée à l'installation, et les invités ne font que la consulter. Plus tard, ils pourront créer la leur, puis échanger entre bibliothèques. **[Décidé]**
- **Série** : nom, et option « Signaler les tomes manquants » (série suivie, dite aussi « à compléter ») **[Décidé]**.
- **Album** : une œuvre publiée. Titre, série facultative, libellé de tome, auteurs, éditeur, ISBN facultatif.
- **Exemplaire** : un objet physique. Album, propriétaires, emplacement, dédicace, remarque.
- **Souhait** : un album voulu, au statut « à acheter » ou « commandé ».
- **Membre** : compte rattaché à une bibliothèque, au rôle Membre ou Invité.

### Règles

1. Propriétaires, dédicace, emplacement et remarque appartiennent à l'**exemplaire**, jamais à l'album.
2. Un exemplaire a **zéro, un ou plusieurs** propriétaires. On ne peut désigner que des membres actuels, mais un ancien membre, ou un membre devenu invité, reste propriétaire tant que personne ne change ce champ. Zéro s'affiche « à attribuer » ; c'est l'état après l'import.
3. Le libellé de tome est un texte (« 3 », « Intégrale ») avec un numéro de tri facultatif. **Série et tome n'identifient pas un album** : *Les Passagers du vent* a deux tomes 6. L'identité est un identifiant interne.
4. À l'ajout, si un album ressemblant existe (même ISBN, ou même série, tome et titre normalisés), le site propose « ajouter un exemplaire » ou « créer un autre album ». Il ne fusionne jamais seul. Les ISBN valides sont convertis en ISBN-13 sans tirets avant enregistrement et comparaison.
5. La dédicace est un oui/non, avec auteur, date et lieu facultatifs. La photo de la dédicace est reportée au lot 3. **[Choix]**
6. Les emplacements sont une liste propre à la bibliothèque, modifiable. Renommer un emplacement s'applique à tous ses exemplaires. Un emplacement contenant des exemplaires actifs ne peut pas être retiré : le site propose de les déplacer d'abord. Un exemplaire rétabli dont l'emplacement n'existe plus revient « à ranger ».
7. Retirer un exemplaire l'archive : l'historique dit qui l'a retiré, et on peut le rétablir depuis cet historique.
8. « Reçu » sur un souhait commandé ou à acheter crée l'exemplaire et clôt le souhait, en une seule action. Si un exemplaire d'un album souhaité est ajouté par une autre voie, le site propose dans le même geste de marquer le souhait reçu.
9. Les manquants ne sont suivis que pour les séries « à compléter ». Pour les autres, ils sont masqués, y compris ceux saisis par les membres, mais pas effacés : ils reviennent si on réactive le suivi. Ils sont **saisis par les membres** (tome ou libellé ouvert, titre, fiabilité, vérifié ou non, remarque), car aucune source libre fiable ne donne la liste complète d'une série. Le site signale aussi les trous évidents : tomes 4 et 7 possédés, donc 5 et 6 manquants. **[Choix]**
10. Un manquant portant sur un tome précis peut être transformé en souhait en un geste. Il reste dans les manquants, marqué « souhaité » ou « commandé », et redevient simple manquant si le souhait est abandonné. Pour un libellé ouvert (« 2 et + », « Suite »), le site demande d'abord le tome : celui-ci devient un manquant à part, qui porte le statut du souhait, et le libellé ouvert reste inchangé. **[Choix]**
11. Un manquant disparaît de la liste dès qu'un exemplaire de ce tome entre dans la collection, quelle que soit la façon de l'ajouter. Si l'exemplaire est retiré, il réapparaît. Un manquant lié à un souhait est satisfait par un exemplaire de l'album souhaité ; sinon, par la série et le tome. Si les titres diffèrent, il reste affiché et un membre peut le retirer. Un trou détecté à tort peut être ignoré. **[Choix]**
12. Un souhait porte sur un album, créé au besoin sans exemplaire. La collection ne montre que les albums ayant au moins un exemplaire actif ; les autres n'apparaissent que dans les souhaits, et l'API ne les donne jamais à un invité. La détection de doublons les prend en compte. **[Choix]**

### Préparer la suite sans la construire

Le lot 1 n'a ni écran pour créer une bibliothèque, ni sélecteur, ni notion d'échange. Il respecte seulement ceci : **[Choix]**

- chaque événement, vue et route porte l'identifiant de sa bibliothèque, et aucun code ne suppose qu'elle est unique ;
- le rôle appartient au couple (compte, bibliothèque), pas au compte ;
- séries, albums et emplacements sont propres à une bibliothèque. Un futur échange rapprochera les albums par ISBN ou par série, tome et titre, sans catalogue commun ;
- un test vérifie qu'un compte sans rôle dans une bibliothèque n'en lit rien.

### Rôles

| | Membre | Invité |
|---|---|---|
| Voir séries, albums, exemplaires | oui | oui |
| Voir l'historique (et les prix, lot 3) | oui | non |
| Voir souhaits et manquants | oui | non **[Choix]** |
| Ajouter, modifier, retirer, importer, exporter | oui | non |
| Être désigné propriétaire d'un exemplaire | oui | non |
| Inviter, changer un rôle, retirer quelqu'un | oui | non |

Tous les membres sont égaux. Une bibliothèque garde toujours au moins un membre.

### Invitations et départ

- Lien à usage unique, valable 7 jours, qui porte le rôle. Il permet de créer un compte ou de se connecter à un compte existant. Il peut être révoqué. Il s'affiche pour être copié ; aucun e-mail n'est envoyé.
- Un membre qui part perd l'accès, mais son compte existe toujours : ses exemplaires et ses actions restent visibles sous son nom.
- Supprimer un compte est différent : chacun peut supprimer le sien. Son nom et son e-mail sont effacés, et ses exemplaires affichent « ancien membre ». Avant de confirmer, le site propose de les réattribuer. La suppression fait d'abord partir le compte de ses bibliothèques (MembreParti), dans la même transaction ; elle est refusée au dernier membre, qui doit d'abord en nommer un autre. **[Choix]**
- L'inscription est fermée : le premier compte se crée par une commande sur le serveur, jamais par une page ouverte à tous ; les suivants par invitation. **[Choix]**

## 7. Architecture

### Organisation

Monorepo pnpm : **[Choix]**

```
packages/domain        agrégats, événements, règles ; aucune dépendance
packages/application   commandes, requêtes, ports
packages/contracts     schémas d'API partagés entre serveur et interface
apps/server            adaptateurs : HTTP (Fastify), PostgreSQL, BnF, CSV
apps/web               Vue 3, Vite, TypeScript, installable sur mobile (PWA)
```

Les dépendances vont toujours vers le domaine. Un test d'architecture échoue si `domain` importe une bibliothèque ou un adaptateur, ou si `application` importe un adaptateur.

### Écriture

Une commande charge un agrégat depuis ses événements, vérifie les règles, puis ajoute de nouveaux événements.

| Agrégat | Événements principaux |
|---|---|
| Bibliothèque | BibliothequeCreee, MembreInvite, InvitationRevoquee, MembreArrive, RoleChange, MembreParti, EmplacementAjoute, EmplacementRenomme, EmplacementRetire |
| Série | SerieAjoutee, SerieRenommee, SuiviActive, SuiviArrete, ManquantNote, ManquantRetire, TrouIgnore, TrouRetabli |
| Album | AlbumAjoute, AlbumCorrige, IsbnAssocie |
| Exemplaire | ExemplaireAjoute, ProprietairesDefinis, ExemplaireDeplace, DedicaceNotee, DedicaceRetiree, RemarqueModifiee, ExemplaireRetire, ExemplaireRetabli |
| Souhait | SouhaitAjoute, SouhaitCommande, SouhaitRecu, SouhaitAbandonne |

Chaque événement porte : identifiant, position globale (séquence), flux et version, bibliothèque, type, version de schéma, date, identifiant de l'auteur, identifiant d'opération, données.

- **Conflits** : unicité sur (flux, version). Toute modification envoie aussi la version affichée à l'écran (une par exemplaire pour un lot) ; si elle a changé entre-temps, la commande est refusée, et la personne voit un message et l'état à jour.
- **Opération** : toutes les écritures d'un même geste partagent un identifiant d'opération, généré par l'interface. Le serveur n'exécute jamais deux fois la même opération. Un import ou une attribution en lot forme une seule ligne dans l'historique, que l'on peut déplier.
- **Plusieurs agrégats en un geste** (souhait reçu, import, lot) : une seule transaction. C'est un écart assumé à la règle « un agrégat par transaction », permis par la base unique. **[Choix]**
- **Évolution** : un événement enregistré n'est jamais modifié. Un changement de format passe par une conversion à la lecture.

### Lecture

Les vues (collection, fiche album, séries et manquants, souhaits, historique) sont des tables PostgreSQL mises à jour **dans la même transaction** que les événements. Une commande permet de toutes les reconstruire depuis le journal ; un test vérifie que le résultat est identique. La reconstruction et l'historique suivent la position globale ; les écritures sont bloquées pendant une reconstruction.

### Hors event sourcing

Comptes, mots de passe, sessions et jetons d'invitation sont dans des tables classiques. Les événements ne contiennent que des identifiants de compte, jamais d'e-mail ni de nom. À la suppression d'un compte, ses données sont effacées et l'historique affiche « ancien membre ».

### Ports

EventStore, vues de lecture, Comptes, HacheurDeMotDePasse, RechercheDeNotices, Horloge, GenerateurIdentifiants.

## 8. Comptes et sécurité

- Connexion par e-mail et mot de passe (12 caractères minimum), haché en Argon2id. **[Choix]**
- Session en cookie HttpOnly, Secure, SameSite=Lax, d'une durée de 30 jours glissants. Protection CSRF par vérification de l'origine.
- Limitation des essais de connexion, par compte et par adresse.
- **Mot de passe oublié** : pas de serveur d'e-mail à installer. L'administrateur du site (le premier compte) génère un lien de réinitialisation à usage unique, valable 1 heure ; une commande sur le serveur fait de même pour n'importe quel compte. L'opération est enregistrée avec le compte, montrée à la personne à sa connexion suivante, et ferme les sessions ouvertes du compte concerné, pour que personne n'agisse discrètement au nom d'un autre. **[Choix]**
- Chaque requête vérifie l'appartenance à la bibliothèque et le rôle, côté serveur.

## 9. Recherche de fiches

Le port RechercheDeNotices est réalisé par le service SRU du catalogue général de la BnF : recherche par ISBN, ou par titre et auteur. Les données sont sous Licence Ouverte, avec mention de la source affichée sur le site.

- La recherche par ISBN utilise le critère `bib.fuzzyISBN` : essayé sur l'API, `bib.isbn` ne rapproche pas ISBN-10 et ISBN-13 et rate des albums anciens. Si plusieurs fiches reviennent, l'utilisateur choisit.
- Une fiche trouvée **préremplit** le formulaire ; rien n'est enregistré sans validation.
- Si la BnF ne répond pas en 15 secondes (jusqu'à 11 mesurées) ou ne trouve rien, la saisie manuelle reste possible, avec un message clair.
- La BnF a annoncé un changement de catalogage en juin 2026. **Le format réel des réponses est à vérifier au tout début du lot 1**, sur une dizaine d'albums de la collection cherchés par titre, puis par l'ISBN relevé au dos de trois d'entre eux par la maîtrise d'ouvrage, dont si possible un album ancien à ISBN-10.
- Les couvertures ne sont pas incluses au lot 1, faute de source libre vérifiée. **[Choix]**

## 10. Import et export

### Import de la feuille

La référence est la feuille en ligne « Inventaire BD ». Le jour de la bascule, chaque onglet est téléchargé en CSV. **Son lien contient une clé de partage et ne doit figurer ni dans le code ni dans le dépôt.** L'inventaire lui-même n'est pas versionné ; les tests utilisent des exemples inventés qui couvrent chaque cas ci-dessous. L'import est aussi essayé en local sur un export récent de la feuille, dans `data/`, dossier exclu de git.

Colonnes de l'onglet Inventaire : Série / Titre, Tome, Titre du tome, Auteurs, Éditeur, Emplacement, Remarque. Colonnes facultatives, si elles sont ajoutées d'ici là : Propriétaire, Dédicace.

| Cas constaté | Traitement |
|---|---|
| 228 lignes pour 237 BD | « 1-10 » est développé en dix exemplaires |
| Ligne sans tome | album hors série ; « Série / Titre » devient le titre |
| Tome sans titre | titre laissé vide, affiché « Série, tome N » |
| Lignes identiques ou même album sur deux étagères | un album, deux exemplaires |
| Même série et même tome, titres différents | deux albums |
| « Intégrale » | libellé de tome, sans numéro de tri |
| 9 lignes sans emplacement | exemplaire « à ranger » |
| Auteurs séparés par des virgules | découpés ; une parenthèse reste entière |
| Remarque | conservée telle quelle |
| Propriétaire inconnu | ligne signalée dans l'aperçu |

Onglet Tomes manquants (14 lignes) : Vérifié, Série, Tome(s) manquant(s), Titre, Fiabilité, Remarque. Chaque série est marquée « à compléter ». Une plage fermée (« 5 à 8 », « 5-6 ») devient un manquant par tome, avec les mêmes fiabilité, vérification et remarque ; son titre commun (« Le Cycle de l'air I et II ») passe en remarque, sinon l'ajout d'un vrai tome ne retirerait pas le manquant (règle 11). Les libellés ouverts (« 2 et + », « Suite ») sont gardés tels quels. Une ligne « commandé, pas encore reçu » est à passer en souhait commandé depuis l'aperçu.

**Déroulé** : envoi des fichiers, aperçu (créations, doublons, lignes en erreur), correction, confirmation. Rien n'est écrit avant la confirmation, et tout est écrit ou rien. Réimporter un fichier déjà importé déclenche un avertissement.

### CSV du site

- **Export** : un fichier CSV des exemplaires et un des souhaits et manquants, en UTF-8, ouvrables dans un tableur. Les cellules commençant par `=`, `+`, `-` ou `@` sont neutralisées par une apostrophe en tête, ajoutée aussi aux textes qui commencent déjà par une apostrophe. La restauration en retire une. Un test vérifie que l'aller-retour redonne les mêmes textes.
- **Restauration** : l'import accepte les fichiers exportés, dans une bibliothèque vide. Il reprend albums, exemplaires, emplacements, dédicaces, remarques, souhaits, manquants et séries à compléter. Il ne reprend ni les exemplaires retirés ni les emplacements vides. **[Choix]**
- **Propriétaires** : exportés par nom affiché, jamais par e-mail. À l'import, l'aperçu demande à quel membre correspond chaque nom ; un nom sans correspondance donne « à attribuer », et l'aperçu liste les exemplaires concernés avec le nom d'origine, qui n'est pas enregistré.
- L'export CSV **ne contient pas l'historique**. La vraie sauvegarde est celle de PostgreSQL.

## 11. Écrans du lot 1

Connexion · Collection · Fiche album · Ajout · Séries et manquants · Souhaits · Historique · Import/export · Bibliothèque (membres, invitations, emplacements).

**Style retenu : le tableau des séries.** **[Décidé]** Une ligne par série, une case par tome : on voit d'un coup d'œil ce qu'on a et ce qui manque. Le propriétaire n'est **pas mis en avant** : c'est une information de la fiche, qui sert surtout à filtrer. **[Décidé]**

```
Collection            [Série, titre, auteur ou ISBN]          [Ajouter]
Filtres : Propriétaire ▾   Emplacement ▾   Éditeur ▾   Dédicacées ☐

Okko          Hub          [1][2][3][4•] 5  6 [7][8][9][10]   Étagère 2
Aâma          F. Peeters   [1][2][3] 4                        Étagère 2
L'Âge d'eau   B. Flao      (1) [2]                            À ranger

[n] possédé   • dédicacé   n manquant   (n) commandé
```

Détails : **[Choix]**

- Fond clair, bleu nuit dominant, police Schibsted Grotesk servie par le site lui-même. Menu à gauche sur ordinateur, en bas de l'écran sur téléphone.
- Toutes les cases possédées ont le même aspect, quel que soit le propriétaire. Possédé, manquant, commandé et dédicacé se distinguent par la forme autant que par la couleur.
- Le filtre Propriétaire propose chaque membre, « en commun » et « à attribuer ». Le propriétaire se lit et se modifie sur la fiche. Une BD sans propriétaire ne déclenche ni alerte ni rappel : l'attribution peut se faire petit à petit, ou jamais.
- Un album en double affiche « ×2 » ; toucher une case ouvre la fiche avec ses exemplaires.
- Les albums hors série, nombreux dans la collection, sont regroupés dans une liste compacte par titre, à la suite des séries.
- Une case à cocher par ligne sélectionne toute la série pour l'attribution en lot ; on peut aussi sélectionner des cases une à une.

- La recherche porte sur série, titre, auteurs et ISBN, sans tenir compte des accents ni des majuscules.
- La sélection peut couvrir toute une série ou tout un emplacement, pour attribuer en lot.
- Conçu d'abord pour un écran de 360 px. Utilisable au clavier, contrastes WCAG AA.
- Tous les écrans suivent le design system décrit dans `docs/design-system/README.md`, qui fixe aussi la fiche d'une BD et l'aperçu d'import. La maîtrise d'ouvrage a approuvé les trois le 2026-12-26. **[Décidé]**

### Principes d'interface

Les quatorze principes demandés par la maîtrise d'ouvrage **[Décidé]**, appliqués à Bédénator **[Choix]**. Tâches principales : vérifier d'un coup d'œil si on a un tome (souvent, au téléphone), ajouter une BD (chaque semaine), ranger ou attribuer en lot (rarement, sur ordinateur).

| Principe | Application |
|---|---|
| Clarté | Boutons nommés par leur action (« Ajouter la BD », « Importer 236 BD »), jamais « Valider » ni « OK ». Étiquette toujours visible au-dessus du champ, recherche comprise. Icône toujours accompagnée d'un mot. |
| Cohérence | Un seul mot par chose : BD, tome, série, emplacement, souhait, manquant. « Exemplaire » seulement quand un album est en double. Un seul jeu de composants. |
| Hiérarchie | Une seule action principale par écran. Les tomes possédés dominent, le propriétaire reste discret. |
| Retour | Réponse visible en 100 ms ; squelette du tableau pendant le chargement ; message après chaque enregistrement. |
| Accessibilité | Contraste mesuré de 4,5 pour le texte, 3 pour les bordures et le focus ; cibles de 44 px ; clavier complet ; forme et mot en plus de la couleur ; changements annoncés aux lecteurs d'écran ; focus replacé quand une ligne ou un dialogue disparaît. |
| Simplicité | Dense mais rangé. Rien dans le tableau qui ne serve à repérer un tome. |
| Souplesse | Chercher ou parcourir ; ISBN ou saisie à la main ; touche `/` pour la recherche. |
| Prévention | Listes pour emplacement, propriétaire et fiabilité ; vérification à la sortie du champ ; l'erreur dit quoi corriger : « Cet ISBN a un chiffre faux. Vérifiez-le au dos de la BD. » |
| Affordance | Une case de tome réagit au survol et au toucher, manquants compris. Ce qui ne se touche pas n'a pas l'air d'un bouton. |
| Contrôle | Annuler après chaque action réversible. Aucune fenêtre qui s'ouvre d'elle-même, sauf la reconnexion. |
| Efficacité | Après un ajout, « Ajouter une autre BD » garde série et emplacement et propose le tome suivant. |
| Familiarité | Menu, recherche et formulaires classiques. L'originalité est dans le tableau. |
| Clôture | Chaque parcours finit par ce qui a été fait et la suite : « 236 BD importées. Voir la collection · Indiquer les propriétaires ». |
| Dévoilement progressif | Ajout : titre, série et tome d'abord ; dédicace, remarque et propriétaire sous « Plus de détails », avec leur contenu résumé s'il y en a. |

**Quand deux principes s'opposent :**

- **Action réversible** (retirer une BD, attribuer en lot, retirer ou ignorer un manquant, abandonner un souhait) : faite tout de suite, avec « Annuler » pendant 10 secondes, sans confirmation. Le message reste tant qu'il a le focus ou le pointeur. L'historique permet encore de rétablir une BD ensuite. Annuler ajoute une action à l'historique ; rien n'est effacé.
- **Action irréversible** (supprimer son compte) ou qui coupe l'accès de quelqu'un : confirmation qui nomme la personne et la conséquence.
- **Lien montré une seule fois** (invitation, réinitialisation) : l'écran le dit avant de le créer, et prévient si on ferme sans l'avoir copié.
- **Rôle d'une invitation** : « Invité » par défaut, à chaque fois ; le dernier choix n'est pas retenu.
- **Formulaire incomplet** : le bouton reste actif et montre les champs à corriger. Il n'est désactivé que pendant l'envoi.

**États de chaque écran :** vide, en chargement, erreur, une partie des données absente, succès.

## 12. Exploitation

- Docker Compose : l'application (qui sert aussi l'interface) et PostgreSQL. Le HTTPS est géré par Caddy, fourni et actif par défaut, sauf si un autre proxy ou un tunnel s'en charge. L'adresse du visiteur n'est lue que depuis ce proxy déclaré. La documentation couvre aussi l'usage sur le réseau de la maison.
- Le même fichier convient à une machine à la maison ou à un serveur loué. L'accès depuis l'extérieur (nom de domaine, ouverture de port ou tunnel) est documenté, pas automatisé.
- Sauvegarde quotidienne par `pg_dump`, 30 jours conservés, avec une procédure de restauration testée. L'installation demande un second emplacement, hors de la machine, où chaque sauvegarde est copiée ; s'en passer est un choix explicite. La sauvegarde contient e-mails et mots de passe hachés : elle doit rester privée, et les comptes supprimés entre-temps sont à supprimer de nouveau après une restauration.
- Migrations de base appliquées au démarrage.

## 13. Tests

TDD strict : aucun code de production sans un test qui échoue d'abord.

- **Domaine** : « étant donné ces événements, quand cette commande, alors ces événements ou ce refus ».
- **Application** : ports remplacés par des versions en mémoire.
- **Adaptateurs** : PostgreSQL réel en conteneur ; une même suite de contrat pour l'event store en mémoire et le vrai ; BnF sur réponses enregistrées.
- **Bout en bout** (Playwright) : inviter quelqu'un, importer, attribuer en lot, recevoir un souhait, lire l'historique.

Outils : Vitest, Testcontainers, Playwright. **[Choix]**

## 14. Suivi des tâches

Les tâches sont gérées avec **beads** (`bd`), et **beads ne doit rien envoyer sur internet**. Les tâches peuvent être versionnées avec le projet. **[Décidé]** Mise en œuvre : **[Choix]**

- **Verrou principal** : `bd` est toujours lancé par un script du projet, `scripts/bd`, qui l'exécute sans aucun accès réseau (`unshare -rn`). Aucun réglage oublié ne peut donc laisser sortir une donnée. Personne n'appelle `bd` directement, agents compris ; la consigne figure dans `CLAUDE.md`.
- **Réglages en second rideau**, posés avant toute initialisation : `dolt.local-only: true`, `dolt.auto-push: false`, `backup.enabled: false`, `no-git-ops: true`, et `BD_DISABLE_METRICS=1` (les statistiques d'usage sont activées par défaut).
- **Initialisation** avec `--stealth`, qui n'installe pas de hooks git. Cette option seule ne coupe pas la synchronisation, et elle exclut tout `.beads/` par `.git/info/exclude`. Le `.gitignore` du projet rouvre donc, dans cet ordre : `!.beads/`, `.beads/*`, `!.beads/issues.jsonl`, `!.beads/config.yaml`.
- **Seuls l'export texte `.beads/issues.jsonl` et les réglages `.beads/config.yaml` sont versionnés**, pour que les tâches suivent le projet et soient sauvegardées avec lui. La base et les fichiers internes de beads restent exclus de git. L'export est produit par `scripts/bd`, puis ajouté par un commit ordinaire, jamais par beads. Pousser le dépôt vers un serveur distant y enverrait donc aussi les tâches : c'est git qui le ferait, sur décision de la maîtrise d'ouvrage.
- Aucune intégration (GitHub, Jira, Linear) ni clé d'API n'est configurée.
- **Contrôle** : un test vérifie que le script n'a pas de réseau et que git suit l'export et les réglages, et rien d'autre dans `.beads/`.
- Seul le téléchargement initial du programme utilise internet, en version fixée et avec somme de contrôle vérifiée.

## 15. Le lot 1 est réussi quand

1. L'import de la feuille donne 237 exemplaires, et les 4 albums en double ont chacun deux exemplaires.
2. Les 14 séries à compléter et leurs manquants sont repris, le tome déjà commandé étant marqué « commandé ».
3. Deux membres ont chacun leur compte, et l'historique distingue leurs actions.
4. Toute la collection peut être attribuée en lot, par série ou emplacement.
5. Un invité ne peut rien modifier, même en appelant l'API directement.
6. Une sauvegarde restaurée sur une machine vierge redonne la collection et l'historique.

Les chiffres 237 et 14 sont ceux de l'export du 2026-12-26 ; ils changeront si la feuille est modifiée.

## 16. Laissé au constructeur

Schéma SQL, routes de l'API, bibliothèque de composants Vue, gestion d'état, bibliothèque de validation, découpage des tâches.
