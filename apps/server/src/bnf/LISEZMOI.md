# Recherche à la BnF

SRU du catalogue général (`https://catalogue.bnf.fr/api/SRU`), `recordSchema=unimarcXchange`. Données sous Licence Ouverte : citer la source.

Les fichiers de `reponses/` sont des réponses réelles enregistrées le 2026-12-26 ; les tests ne touchent pas au réseau.

## Essais par titre (2026-12-26)

Dix albums très connus, critères `bib.title all` (et `bib.author all` quand un auteur est donné), 10 fiches demandées (20 pour le premier). « Gardées » : textes imprimés, les autres (films, disques, objets) sont écartés.

| Titre cherché (auteur) | Fiches au catalogue | Gardées | Album voulu | Série et tome lus |
|---|---|---|---|---|
| Astérix le Gaulois (Goscinny) | 86 | 9 sur 20 | oui, édition Hachette | « Astérix », sans tome |
| Les bijoux de la Castafiore | 72 | 1 sur 10 | seulement dans un recueil avec Tintin au Tibet | « Les aventures de Tintin », sans tome |
| La diligence Lucky Luke | 20 | 8 sur 10 | oui | « Lucky Luke », tome 1 sur deux fiches |
| Quelque part entre les ombres | 6 | 5 sur 6 | oui | « Blacksad », tome 1 |
| La magicienne trahie | 7 | 7 sur 7 | oui | « Thorgal », tome 1 |
| Le jour du soleil noir | 56 | 4 sur 10 | oui | « XIII », tome 1 |
| Persepolis (Satrapi) | 17 | 9 sur 10 | oui | « Persepolis », tomes 1 à 4 |
| Le chat du rabbin (Sfar) | 42 | 10 sur 10 | oui | « Le chat du rabbin », tomes 1 à 5 |
| La fièvre d'Urbicande | 5 | 5 sur 5 | oui | « Les cités obscures », tome absent de trois fiches |
| Le nid des Marsupilamis | 11 | 10 sur 10 | oui | « Spirou et Fantasio » sous plusieurs noms, tome souvent absent |

## Ce qu'on en retient

- Le tome manque souvent, et le nom d'une même série varie d'une fiche à l'autre : la saisie doit rester modifiable.
- Sans filtre, la recherche par titre rend surtout des films pour les séries adaptées. Il reste des rééditions en collection, parfois prise pour la série quand la fiche n'a ni 461 ni 410 (« Les indispensables »).
- Les zones 700 à 702 comprennent parfois des coloristes ou des traducteurs : ils figurent parmi les auteurs.
- Un ISBN inexistant comme `9780000000002` rend des fiches dont la zone 010 contient des zéros ; ils ne comptent pas pour un ISBN.
- Une réponse met le plus souvent de 2 à 5 secondes, mais 8 et 11 secondes ont été mesurées : le délai d'abandon est de 15 secondes.
