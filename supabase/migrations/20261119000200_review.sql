-- Listing review: every change to the catalog is a submission.
--
--   author submits ──> pending ──approve──> published   (applied by publish_submission)
--                        │  ▲
--          request_changes  revise
--                        ▼  │
--                 changes_requested        reject ──> rejected
--                                          withdraw ─> withdrawn
--
-- Who may approve:
--   * Any change needs one approval from someone other than the author who
--     maintains the namespace (or a namespace above it), or a hub moderator.
--   * A namespace whose review_policy is 'maintainers' publishes its own
--     maintainers' changes on submit, unless the change is flagged.
--   * Flagged changes need a hub moderator: raising a tier, claiming
--     'official' in an unverified namespace, and (de)listing in someone
--     else's name.
--   * Nothing with validation errors is published, by anyone.
--
-- Submissions are written by the app server (service role) because it runs
-- the catalog validator (lib/catalog) and stores its findings in `issues`;
-- the rules above live here, so no client can skip them.

create type public.submission_action as enum ('create', 'update', 'remove');
create type public.submission_status as enum
  ('pending', 'changes_requested', 'approved', 'rejected', 'withdrawn', 'published');
create type public.review_action as enum
  ('submit', 'revise', 'comment', 'approve', 'request_changes', 'reject', 'withdraw', 'publish');

create table public.submissions (
  id uuid primary key default gen_random_uuid(),
  namespace_id text not null references public.namespaces (id) on delete cascade,
  slug text not null check (slug ~ '^[a-z0-9][a-z0-9._-]{0,63}$'),
  tool_id uuid references public.tools (id) on delete cascade,
  action public.submission_action not null,
  -- The whole proposed catalog Tool (lib/catalog/model.ts), newest version first.
  proposed jsonb,
  -- The tool as it was when this was submitted, to diff against and to
  -- notice when someone else's change was published in between.
  base jsonb,
  base_updated_at timestamptz,
  title text not null,
  message text,
  author_id uuid not null references public.profiles (id) on delete cascade,
  status public.submission_status not null default 'pending',
  -- Validator findings: [{level, where, message}]. Errors block publishing.
  issues jsonb not null default '[]',
  -- Why this needs a moderator (computed here, never by the client).
  flags text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  decided_at timestamptz,
  decided_by uuid references public.profiles (id) on delete set null,
  -- A create gets its tool_id once published.
  check (action = 'create' or tool_id is not null),
  check (action = 'remove' or proposed is not null)
);

create index submissions_queue on public.submissions (status, created_at);
create index submissions_namespace on public.submissions (namespace_id, status);

create table public.submission_events (
  id bigint generated always as identity primary key,
  submission_id uuid not null references public.submissions (id) on delete cascade,
  actor_id uuid references public.profiles (id) on delete set null,
  action public.review_action not null,
  body text,
  created_at timestamptz not null default now()
);

create index submission_events_by_submission on public.submission_events (submission_id, id);

-- Flags --------------------------------------------------------------------

create function public.submission_flags(s public.submissions) returns text[]
language plpgsql stable security definer set search_path = public as $$
declare
  flags text[] := '{}';
  new_rank int;
  old_rank int;
  ns public.namespaces;
begin
  select * into ns from public.namespaces where id = s.namespace_id;
  if s.action <> 'remove' then
    select rank into new_rank from public.tiers where id = s.proposed ->> 'tier';
    -- Compare with the tool as it is now, not with what the submission says it was.
    select rank into old_rank from public.tiers
    where id = coalesce((select tier from public.tools where id = s.tool_id), 'community');
    if new_rank > old_rank then flags := array_append(flags, 'tier-raise'); end if;
    if s.proposed ->> 'tier' = 'official' and not ns.verified then
      flags := array_append(flags, 'official-unverified-namespace');
    end if;
  end if;
  if not public.is_maintainer(s.namespace_id, s.author_id) then
    flags := array_append(flags, 'outside-contributor');
  end if;
  return flags;
end $$;

-- Flags that only a hub moderator can clear.
create function public.needs_moderator(flags text[]) returns boolean
language sql immutable as $$
  select flags && array['tier-raise', 'official-unverified-namespace']
$$;

create function public.has_errors(issues jsonb) returns boolean
language sql immutable as $$
  select exists (select 1 from jsonb_array_elements(issues) i where i ->> 'level' = 'error')
$$;

-- Applying a submission ----------------------------------------------------

create function public.publish_submission(sid uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  s public.submissions;
  t public.tools;
  p jsonb;
  v jsonb;
  n int;
  i int := 0;
  tid uuid;
begin
  select * into s from public.submissions where id = sid for update;
  if s.status not in ('pending', 'approved') then
    raise exception 'submission % is %, not publishable', sid, s.status;
  end if;
  if public.has_errors(s.issues) then
    raise exception 'submission % has validation errors', sid;
  end if;
  p := s.proposed;

  if s.action = 'create' then
    if exists (select 1 from public.tools where namespace_id = s.namespace_id and slug = s.slug) then
      raise exception '%/% already exists', s.namespace_id, s.slug;
    end if;
    insert into public.tools (namespace_id, slug, name, kind, summary) values
      (s.namespace_id, s.slug, p ->> 'name', p ->> 'kind', p ->> 'summary')
    returning id into tid;
  else
    select * into t from public.tools where id = s.tool_id for update;
    if s.base_updated_at is not null and t.updated_at > s.base_updated_at then
      raise exception 'the tool changed after this was submitted; revise it on top of the current version';
    end if;
    tid := t.id;
  end if;

  if s.action = 'remove' then
    update public.tools set status = 'removed', updated_at = now() where id = tid;
  else
    update public.tools set
      name = p ->> 'name',
      kind = p ->> 'kind',
      summary = p ->> 'summary',
      description = p ->> 'description',
      tags = coalesce(array(select jsonb_array_elements_text(p -> 'tags')), '{}'),
      tier = p ->> 'tier',
      license = p ->> 'license',
      authors = case when p ? 'authors' then array(select jsonb_array_elements_text(p -> 'authors')) end,
      repository = p ->> 'repository',
      homepage = p ->> 'homepage',
      documentation = p ->> 'documentation',
      install = p ->> 'install',
      extensions = coalesce(p -> 'extensions', '{}'),
      status = 'published',
      updated_at = now()
    where id = tid;

    -- A listed version is never deleted (installs that name it must still
    -- verify); it can only be yanked.
    if exists (
      select 1 from public.tool_versions tv where tv.tool_id = tid
      and not exists (select 1 from jsonb_array_elements(coalesce(p -> 'versions', '[]')) pv
                      where (pv ->> 'version') is not distinct from tv.version)) then
      raise exception 'a published version cannot be removed; yank it instead';
    end if;

    n := jsonb_array_length(coalesce(p -> 'versions', '[]'));
    for v in select * from jsonb_array_elements(coalesce(p -> 'versions', '[]')) loop
      insert into public.tool_versions as tv (tool_id, version, sort_key, published, data, yanked, yank_reason)
      values (tid, v ->> 'version', n - i, (v ->> 'published')::date,
              v - 'version' - 'published' - 'yanked' - 'yank_reason',
              coalesce((v ->> 'yanked')::boolean, false), v ->> 'yank_reason')
      on conflict (tool_id, version) do update set
        sort_key = excluded.sort_key,
        published = excluded.published,
        data = excluded.data,
        yanked = excluded.yanked,
        yank_reason = excluded.yank_reason;
      i := i + 1;
    end loop;
  end if;

  update public.submissions set status = 'published', tool_id = tid, decided_at = now(), updated_at = now()
  where id = sid;
  insert into public.submission_events (submission_id, actor_id, action)
  values (sid, coalesce(auth.uid(), s.author_id), 'publish');
  return tid;
end $$;

revoke execute on function public.publish_submission(uuid) from public, anon, authenticated;

-- On insert (and on revise): compute flags, log the event, and publish at
-- once when the namespace's policy allows it.
create function public.handle_submission_written() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  policy text;
begin
  select review_policy into policy from public.namespaces where id = new.namespace_id;
  if tg_op = 'INSERT' or new.proposed is distinct from old.proposed then
    insert into public.submission_events (submission_id, actor_id, action, body)
    values (new.id, new.author_id, case when tg_op = 'INSERT' then 'submit' else 'revise' end::public.review_action,
            new.message);
    if new.status = 'pending' and policy = 'maintainers'
       and not public.needs_moderator(new.flags)
       and not ('outside-contributor' = any (new.flags))
       and not public.has_errors(new.issues) then
      perform public.publish_submission(new.id);
    end if;
  end if;
  return null;
end $$;

create function public.compute_submission_flags() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.flags := public.submission_flags(new);
  new.updated_at := now();
  return new;
end $$;

create trigger submission_flags before insert or update of proposed, base on public.submissions
  for each row execute function public.compute_submission_flags();
create trigger submission_written after insert or update of proposed on public.submissions
  for each row execute function public.handle_submission_written();

-- Reviewing ----------------------------------------------------------------

create function public.can_review(s public.submissions, uid uuid default auth.uid()) returns boolean
language sql stable security definer set search_path = public as $$
  select uid is not null and uid <> s.author_id and (
    public.is_moderator(uid)
    or (not public.needs_moderator(s.flags) and public.is_maintainer(s.namespace_id, uid)))
$$;

-- The one entry point for reviewers and authors acting on a submission.
create function public.review_submission(sid uuid, act public.review_action, note text default null)
returns public.submission_status
language plpgsql security definer set search_path = public as $$
declare
  s public.submissions;
  uid uuid := auth.uid();
begin
  if uid is null then raise exception 'sign in to review'; end if;
  select * into s from public.submissions where id = sid for update;
  if not found then raise exception 'no submission %', sid; end if;
  if s.status in ('published', 'rejected', 'withdrawn') and act <> 'comment' then
    raise exception 'submission is already %', s.status;
  end if;

  if act = 'comment' then
    if not (uid = s.author_id or public.is_maintainer(s.namespace_id, uid) or public.is_moderator(uid)) then
      raise exception 'only the author, the namespace''s maintainers and moderators can comment';
    end if;
  elsif act = 'withdraw' then
    if uid <> s.author_id then raise exception 'only the author can withdraw'; end if;
    update public.submissions set status = 'withdrawn', decided_at = now(), updated_at = now() where id = sid;
  elsif act in ('approve', 'request_changes', 'reject') then
    if not public.can_review(s, uid) then
      raise exception '%', case when uid = s.author_id then 'you cannot review your own submission'
        when public.needs_moderator(s.flags) then 'this change needs a hub moderator (' || array_to_string(s.flags, ', ') || ')'
        else 'only the namespace''s maintainers and hub moderators can review' end;
    end if;
    if act = 'approve' and public.has_errors(s.issues) then
      raise exception 'fix the validation errors before approving';
    end if;
    update public.submissions set
      status = (case act when 'approve' then 'approved' when 'reject' then 'rejected' else 'changes_requested' end)::public.submission_status,
      decided_at = case when act = 'request_changes' then null else now() end,
      decided_by = uid,
      updated_at = now()
    where id = sid;
  else
    raise exception 'use the app to submit or revise';
  end if;

  insert into public.submission_events (submission_id, actor_id, action, body) values (sid, uid, act, note);
  if act = 'approve' then perform public.publish_submission(sid); end if;
  select status into s.status from public.submissions where id = sid;
  return s.status;
end $$;

grant execute on function public.review_submission(uuid, public.review_action, text) to authenticated;

-- RLS ----------------------------------------------------------------------

alter table public.submissions enable row level security;
alter table public.submission_events enable row level security;

-- Reviews happen in the open: anyone can read submissions and their history.
create policy "submissions are public" on public.submissions for select using (true);
create policy "submission events are public" on public.submission_events for select using (true);
-- No insert/update/delete policies: writes go through the app server
-- (service role) and review_submission().
