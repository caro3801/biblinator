create table comptes (
  id uuid primary key,
  nom text not null
);

create table operations (
  id uuid primary key,
  bibliotheque_id uuid not null,
  auteur_id uuid not null,
  type text not null check (type in ('simple', 'lot', 'import', 'restauration')),
  date timestamptz not null,
  resume jsonb,
  -- null : l'action n'a rien rendu
  resultat jsonb
);

create table evenements (
  position bigserial primary key,
  id uuid not null unique,
  flux text not null,
  version integer not null check (version > 0),
  bibliotheque_id uuid not null,
  type text not null,
  version_schema integer not null,
  date timestamptz not null,
  auteur_id uuid not null,
  operation_id uuid not null references operations (id),
  donnees jsonb not null,
  unique (flux, version)
);

create index on evenements (bibliotheque_id, position);

create function refuser_changement_du_journal() returns trigger language plpgsql as $$
begin
  raise exception 'un événement n''est jamais modifié ni supprimé';
end
$$;

create trigger journal_immuable
  before update or delete or truncate on evenements
  for each statement execute function refuser_changement_du_journal();
