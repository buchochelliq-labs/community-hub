-- Catalog: people, namespaces (publishers, organizations, projects, groups),
-- tags, tiers, tools and their versions.
--
-- Nobody writes tools or tool_versions directly. Every change is a
-- submission (next migration) that a reviewer approves, and
-- publish_submission() applies it. Reads are public.

create extension if not exists pg_trgm;

-- People ---------------------------------------------------------------------

create type public.hub_role as enum ('member', 'moderator', 'admin');

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9][a-z0-9-]{1,38}$'),
  display_name text,
  avatar_url text,
  bio text,
  hub_role public.hub_role not null default 'member',
  created_at timestamptz not null default now()
);

-- A profile for every new account, named after the provider's user name.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  base text := lower(regexp_replace(coalesce(
    new.raw_user_meta_data ->> 'user_name',
    new.raw_user_meta_data ->> 'preferred_username',
    split_part(new.email, '@', 1),
    'user'), '[^a-zA-Z0-9-]+', '-', 'g'));
  candidate text;
  n int := 0;
begin
  base := trim(both '-' from left(base, 32));
  if length(base) < 2 then base := 'user'; end if;
  candidate := base;
  while exists (select 1 from public.profiles where username = candidate) loop
    n := n + 1;
    candidate := base || '-' || n;
  end loop;
  insert into public.profiles (id, username, display_name, avatar_url)
  values (new.id, candidate,
          coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'),
          new.raw_user_meta_data ->> 'avatar_url');
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create function public.is_moderator(uid uuid default auth.uid()) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = uid and hub_role in ('moderator', 'admin'))
$$;

-- Namespaces -----------------------------------------------------------------

create table public.namespaces (
  id text primary key check (id ~ '^[a-z0-9][a-z0-9._-]{0,63}$'),
  -- A free label: publisher, organization, project, group, user, ...
  kind text not null default 'publisher',
  name text not null,
  description text,
  parent_id text references public.namespaces (id) on delete set null check (parent_id <> id),
  homepage text check (homepage ~ '^https://'),
  repository text check (repository ~ '^https://'),
  avatar_url text,
  -- Shown on every tool page here; {id} {name} {namespace} {version} are filled in.
  install_template text,
  -- Who must approve changes here: 'maintainers' lets a namespace's own
  -- maintainers publish their changes on submit (still validated, still
  -- logged); 'review' needs another person's approval for every change.
  review_policy text not null default 'maintainers' check (review_policy in ('maintainers', 'review')),
  -- Set by hub moderators only: this namespace is who it says it is.
  verified boolean not null default false,
  -- Per-format settings (e.g. the IntentumDiff registry's name prefix).
  extensions jsonb not null default '{}',
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.namespace_kinds (
  namespace_id text not null references public.namespaces (id) on delete cascade,
  id text not null check (id ~ '^[a-z0-9][a-z0-9._-]{0,63}$'),
  label text not null,
  description text,
  install_template text,
  primary key (namespace_id, id)
);

create type public.namespace_role as enum ('member', 'maintainer', 'owner');

create table public.namespace_members (
  namespace_id text not null references public.namespaces (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role public.namespace_role not null default 'member',
  created_at timestamptz not null default now(),
  primary key (namespace_id, user_id)
);

create function public.namespace_role_of(ns text, uid uuid default auth.uid())
returns public.namespace_role
language sql stable security definer set search_path = public as $$
  select role from public.namespace_members where namespace_id = ns and user_id = uid
$$;

-- Maintainer of `ns` or of any namespace above it (an organization's
-- maintainers maintain its projects).
create function public.is_maintainer(ns text, uid uuid default auth.uid()) returns boolean
language sql stable security definer set search_path = public as $$
  with recursive up(id, parent_id) as (
    select id, parent_id from public.namespaces where id = ns
    union
    select n.id, n.parent_id from public.namespaces n join up on n.id = up.parent_id
  )
  select uid is not null and exists (
    select 1 from public.namespace_members m join up on m.namespace_id = up.id
    where m.user_id = uid and m.role in ('maintainer', 'owner'))
$$;

-- Whoever creates a namespace owns it.
create function public.handle_new_namespace() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.created_by is not null then
    insert into public.namespace_members (namespace_id, user_id, role)
    values (new.id, new.created_by, 'owner') on conflict do nothing;
  end if;
  return new;
end $$;

create trigger on_namespace_created after insert on public.namespaces
  for each row execute function public.handle_new_namespace();

-- Only moderators set `verified`; nobody renames an id.
create function public.guard_namespace_update() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.id <> old.id then raise exception 'a namespace id cannot change'; end if;
  if new.verified <> old.verified and not public.is_moderator() and auth.uid() is not null then
    raise exception 'only hub moderators can verify a namespace';
  end if;
  return new;
end $$;

create trigger guard_namespace_update before update on public.namespaces
  for each row execute function public.guard_namespace_update();

-- Tags and tiers -------------------------------------------------------------

create table public.tags (
  id text primary key check (id ~ '^[a-z0-9][a-z0-9._-]{0,63}$'),
  label text not null,
  description text,
  group_name text,
  aliases text[] not null default '{}'
);

create table public.tiers (
  id text primary key,
  label text not null,
  description text,
  -- Higher is more trusted. Raising a tool's tier needs a moderator.
  rank int not null unique
);

insert into public.tiers (id, label, description, rank) values
  ('community', 'Community', 'Listed after review; not rebuilt or audited by the hub.', 0),
  ('reviewed', 'Approved', 'A reviewer rebuilt it from source and got the same bytes.', 10),
  ('official', 'Official', 'Built and published by the namespace''s own organization.', 20);

-- Tools ----------------------------------------------------------------------

-- array_to_string is only STABLE; on text[] it is safe to call immutable,
-- which a generated column needs.
create function public.tags_text(tags text[]) returns text
language sql immutable parallel safe as $$ select array_to_string(tags, ' ') $$;

create type public.tool_status as enum ('published', 'deprecated', 'removed');

create table public.tools (
  id uuid primary key default gen_random_uuid(),
  namespace_id text not null references public.namespaces (id) on delete restrict,
  slug text not null check (slug ~ '^[a-z0-9][a-z0-9._-]{0,63}$'),
  name text not null,
  kind text not null,
  summary text not null,
  description text,
  tags text[] not null default '{}',
  tier text not null default 'community' references public.tiers (id),
  license text,
  authors text[],
  repository text check (repository ~ '^https://'),
  homepage text check (homepage ~ '^https://'),
  documentation text check (documentation ~ '^https://'),
  -- Overrides the namespace's and kind's install template.
  install text,
  status public.tool_status not null default 'published',
  extensions jsonb not null default '{}',
  -- Counters, kept by triggers in the community migration.
  upvotes int not null default 0,
  downvotes int not null default 0,
  stars int not null default 0,
  watchers int not null default 0,
  downloads bigint not null default 0,
  rating_count int not null default 0,
  rating_sum int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  search tsvector generated always as (
    setweight(to_tsvector('simple', coalesce(name, '') || ' ' || slug), 'A') ||
    setweight(to_tsvector('simple', coalesce(summary, '')), 'B') ||
    setweight(to_tsvector('simple', public.tags_text(tags)), 'B') ||
    setweight(to_tsvector('english', coalesce(description, '')), 'C')
  ) stored,
  unique (namespace_id, slug)
);

create index tools_tags on public.tools using gin (tags);
create index tools_search on public.tools using gin (search);
create index tools_name_trgm on public.tools using gin (name gin_trgm_ops);

create table public.tool_versions (
  id uuid primary key default gen_random_uuid(),
  tool_id uuid not null references public.tools (id) on delete cascade,
  -- Null for tools pinned by source ref alone (IntentumDiff's registry).
  version text,
  -- Newest first is `order by sort_key desc`.
  sort_key int not null,
  published date,
  -- The rest of the catalog Version: source, artifacts, requires,
  -- capabilities, permissions, extensions (lib/catalog/model.ts).
  data jsonb not null default '{}',
  yanked boolean not null default false,
  yank_reason text,
  downloads bigint not null default 0,
  -- Counts kept elsewhere (GitHub release assets, crates.io), synced in.
  external_downloads bigint not null default 0,
  created_at timestamptz not null default now(),
  unique nulls not distinct (tool_id, version),
  check (not yanked or yank_reason is not null)
);

-- Recommendations: a namespace (an organization, usually) vouches for a tool,
-- its own or anyone's. "Recommended by Buchochelliq Labs".
create table public.recommendations (
  tool_id uuid not null references public.tools (id) on delete cascade,
  by_namespace_id text not null references public.namespaces (id) on delete cascade,
  note text,
  since date not null default current_date,
  created_by uuid references public.profiles (id) on delete set null,
  primary key (tool_id, by_namespace_id)
);

-- Row-level security ---------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.namespaces enable row level security;
alter table public.namespace_kinds enable row level security;
alter table public.namespace_members enable row level security;
alter table public.tags enable row level security;
alter table public.tiers enable row level security;
alter table public.tools enable row level security;
alter table public.tool_versions enable row level security;
alter table public.recommendations enable row level security;

create policy "profiles are public" on public.profiles for select using (true);
create policy "edit own profile" on public.profiles for update using (id = auth.uid())
  with check (id = auth.uid() and hub_role = (select hub_role from public.profiles where id = auth.uid()));

create policy "namespaces are public" on public.namespaces for select using (true);
create policy "signed-in users create namespaces" on public.namespaces for insert to authenticated
  with check (created_by = auth.uid() and verified = false);
create policy "maintainers edit namespaces" on public.namespaces for update
  using (public.is_maintainer(id) or public.is_moderator());

create policy "kinds are public" on public.namespace_kinds for select using (true);
create policy "maintainers manage kinds" on public.namespace_kinds for all
  using (public.is_maintainer(namespace_id)) with check (public.is_maintainer(namespace_id));

create policy "members are public" on public.namespace_members for select using (true);
create policy "owners manage members" on public.namespace_members for all
  using (public.namespace_role_of(namespace_id) = 'owner' or public.is_moderator())
  with check (public.namespace_role_of(namespace_id) = 'owner' or public.is_moderator());
create policy "leave a namespace" on public.namespace_members for delete using (user_id = auth.uid());

create policy "tags are public" on public.tags for select using (true);
create policy "moderators curate tags" on public.tags for all using (public.is_moderator()) with check (public.is_moderator());
create policy "tiers are public" on public.tiers for select using (true);

create policy "tools are public" on public.tools for select using (status <> 'removed' or public.is_maintainer(namespace_id) or public.is_moderator());
create policy "versions are public" on public.tool_versions for select using (true);

create policy "recommendations are public" on public.recommendations for select using (true);
create policy "maintainers recommend" on public.recommendations for insert to authenticated
  with check (public.is_maintainer(by_namespace_id) and created_by = auth.uid());
create policy "maintainers withdraw recommendations" on public.recommendations for delete
  using (public.is_maintainer(by_namespace_id) or public.is_moderator());
