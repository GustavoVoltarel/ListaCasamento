-- A identidade de um grupo independe de quem preencheu o formulário.
-- O array evita ambiguidades entre nomes que contêm vírgulas.
create schema if not exists wedding_private;
revoke all on schema wedding_private from public;
grant usage on schema wedding_private to anon, authenticated;

create function wedding_private.rsvp_group_names(primary_name text, extras text[])
returns text[]
language sql immutable security invoker
set search_path = ''
as $$
  select array(
    select lower(normalize(btrim(regexp_replace(person, '[[:space:]]+', ' ', 'g'))))
    from unnest(array_prepend(primary_name, extras)) as people(person)
    order by 1
  );
$$;

create function wedding_private.rsvp_valid_names(names text[])
returns boolean
language sql immutable security invoker
set search_path = ''
as $$
  select count(*) between 1 and 11
    and count(distinct person) = count(*)
    and bool_and(char_length(person) between 2 and 120)
  from unnest(names) as people(person);
$$;

revoke execute on function wedding_private.rsvp_group_names(text, text[]),
  wedding_private.rsvp_valid_names(text[]) from public;
grant execute on function wedding_private.rsvp_group_names(text, text[]),
  wedding_private.rsvp_valid_names(text[]) to anon, authenticated;

alter table public.rsvp_confirmations add constraint rsvp_valid_group
  check (wedding_private.rsvp_valid_names(
    wedding_private.rsvp_group_names(primary_guest, additional_guests)
  ));

-- Também protege dois envios simultâneos, sem abrir a leitura para visitantes.
create unique index rsvp_unique_group on public.rsvp_confirmations
  (wedding_private.rsvp_group_names(primary_guest, additional_guests));
