-- Crée des vues vides : sur un journal qui contient déjà des événements, `reconstruireVues` doit
-- suivre cette migration.
--
-- Vues de lecture : tout ici se recalcule depuis `evenements` (reconstruire.ts).
-- Elles ne contiennent que des identifiants, jamais un nom recopié d'une autre vue.
-- `retire` garde une ligne qui n'est plus affichée, mais que l'historique nomme encore.
-- Les colonnes `*_normalise` sont calculées par `normaliser`, du domaine.

create table v_membres (
  bibliotheque_id uuid not null,
  compte_id uuid not null,
  role text not null check (role in ('membre', 'invite', 'ancien')),
  primary key (bibliotheque_id, compte_id)
);

-- celles qui n'ont été ni révoquées ni acceptées
create table v_invitations (
  bibliotheque_id uuid not null,
  id uuid not null,
  role text not null check (role in ('membre', 'invite')),
  expire_le timestamptz not null,
  primary key (bibliotheque_id, id)
);

create table v_emplacements (
  bibliotheque_id uuid not null,
  id uuid not null,
  nom text not null,
  retire boolean not null default false,
  primary key (bibliotheque_id, id)
);

create table v_series (
  id uuid primary key,
  bibliotheque_id uuid not null,
  version integer not null,
  nom text not null,
  nom_normalise text not null,
  suivie boolean not null default false
);
create index on v_series (bibliotheque_id);
-- `hash` : un nom ou un titre très long dépasserait la taille admise par un index ordinaire
create index on v_series using hash (nom_normalise);

create table v_manquants (
  bibliotheque_id uuid not null,
  serie_id uuid not null,
  id uuid not null,
  tome jsonb not null,
  titre text,
  fiabilite text not null check (fiabilite in ('sur', 'probable', 'a_verifier')),
  verifie boolean not null,
  remarque text,
  retire boolean not null default false,
  primary key (serie_id, id)
);
create index on v_manquants (bibliotheque_id);

create table v_trous_ignores (
  bibliotheque_id uuid not null,
  serie_id uuid not null,
  numero bigint not null,
  primary key (serie_id, numero)
);
create index on v_trous_ignores (bibliotheque_id);

create table v_albums (
  id uuid primary key,
  bibliotheque_id uuid not null,
  version integer not null,
  serie_id uuid,
  tome jsonb,
  titre text,
  titre_normalise text not null,
  auteurs text[] not null,
  editeur text,
  isbn text
);
create index on v_albums (bibliotheque_id);
create index on v_albums using hash (titre_normalise);
create index on v_albums using hash (isbn);

create table v_exemplaires (
  id uuid primary key,
  bibliotheque_id uuid not null,
  version integer not null,
  album_id uuid not null,
  proprietaires uuid[] not null,
  emplacement_id uuid,
  dedicace jsonb,
  remarque text,
  retire boolean not null default false
);
create index on v_exemplaires (bibliotheque_id);
create index on v_exemplaires (emplacement_id);

create table v_souhaits (
  id uuid primary key,
  bibliotheque_id uuid not null,
  version integer not null,
  album_id uuid not null,
  manquant_id uuid,
  statut text not null check (statut in ('a_acheter', 'commande', 'recu', 'abandonne'))
);
create index on v_souhaits (bibliotheque_id);
create index on v_souhaits (album_id);

-- l'historique regroupe les événements par opération
create index on evenements (operation_id);
