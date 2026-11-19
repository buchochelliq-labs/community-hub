-- End-to-end checks of the review rules, RLS and counters, as real roles.
-- Run by scripts/test-db.sh against a fresh database.
\set QUIET on
\set ON_ERROR_STOP on
\o /dev/null

-- Act as a signed-in user, or as the app server.
create function pg_temp.uid(name text) returns uuid language sql security definer as $$
  select id from auth.users where email = name || '@test'
$$;
create function pg_temp.as_user(name text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', pg_temp.uid(name)::text, false);
  perform set_config('role', 'authenticated', false);
end $$;
create function pg_temp.as_server() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', '', false);
  perform set_config('role', 'service_role', false);
end $$;
-- Asserts that `stmt` fails with a message containing `expect`.
create function pg_temp.fails(stmt text, expect text) returns void language plpgsql as $$
begin
  execute stmt;
  raise exception 'expected failure (%), but it succeeded: %', expect, stmt;
exception when others then
  if sqlerrm like 'expected failure%' then raise; end if;
  if position(expect in sqlerrm) = 0 then raise exception 'expected "%", got "%" from %', expect, sqlerrm, stmt; end if;
end $$;
create function pg_temp.ok(cond boolean, what text) returns void language plpgsql as $$
begin
  if not coalesce(cond, false) then raise exception 'FAILED: %', what; end if;
end $$;
create function pg_temp.notified(who text, kind text) returns boolean language sql security definer as $$
  select exists (select 1 from public.notifications where user_id = pg_temp.uid(who) and type = kind)
$$;
grant execute on all functions in schema pg_temp to authenticated, service_role;

insert into auth.users (email, raw_user_meta_data) values
  ('alice@test', '{"user_name": "alice"}'),
  ('bob@test', '{"user_name": "bob"}'),
  ('mod@test', '{"user_name": "mod"}'),
  ('carol@test', '{"user_name": "alice"}');
update public.profiles set hub_role = 'moderator' where username = 'mod';
select pg_temp.ok((select username from public.profiles where id = pg_temp.uid('carol')) = 'alice-1', 'usernames are made unique');

-- Alice creates an organization and a project in it; she owns both.
select pg_temp.as_user('alice');
insert into public.namespaces (id, kind, name, created_by) values ('labs', 'organization', 'Labs', pg_temp.uid('alice'));
insert into public.namespaces (id, kind, name, parent_id, created_by) values ('proj', 'project', 'Proj', 'labs', pg_temp.uid('alice'));
select pg_temp.ok(public.namespace_role_of('labs') = 'owner', 'creator owns the namespace');
select pg_temp.fails($$update public.namespaces set verified = true where id = 'labs'$$, 'only hub moderators');

-- Bob cannot write the catalog directly, nor fake a submission.
select pg_temp.as_user('bob');
select pg_temp.fails($$insert into public.tools (namespace_id, slug, name, kind, summary) values ('proj', 'x', 'x', 'x', 'x')$$, 'row-level security');
select pg_temp.fails($$insert into public.submissions (namespace_id, slug, action, proposed, title, author_id) values ('proj', 'x', 'create', '{}', 't', auth.uid())$$, 'row-level security');
update public.namespaces set name = 'pwned' where id = 'labs';
reset role;
select pg_temp.ok((select name from public.namespaces where id = 'labs') = 'Labs', 'outsiders cannot edit a namespace');

-- Bob watches the project.
select pg_temp.as_user('bob');
insert into public.watches (namespace_id) values ('proj');

-- 1. A maintainer's own change publishes on submit (review_policy = maintainers).
select pg_temp.as_server();
insert into public.submissions (namespace_id, slug, action, proposed, title, author_id) values
  ('proj', 'widget', 'create', $${"id": "widget", "name": "Widget", "kind": "plugin", "summary": "Does widget things",
     "tags": ["ui"], "tier": "community",
     "versions": [{"version": "1.0.0", "published": "2026-11-01",
       "artifacts": [{"url": "https://example.com/w-1.0.0.wasm", "sha256": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", "size": 10}]}]}$$,
   'Add widget', pg_temp.uid('alice'));
select pg_temp.ok((select status from public.submissions where slug = 'widget') = 'published', 'maintainer change auto-publishes');
select pg_temp.ok((select count(*) from public.tool_versions) = 1, 'version written');
select pg_temp.ok(pg_temp.notified('bob', 'new_tool'), 'namespace watcher told of the new tool');

-- 2. An outsider's change waits for a maintainer, who is not the author.
insert into public.submissions (namespace_id, slug, tool_id, action, proposed, base, base_updated_at, title, author_id)
select 'proj', 'widget', id, 'update',
  $${"id": "widget", "name": "Widget", "kind": "plugin", "summary": "Does widget things, faster",
     "tags": ["ui"], "tier": "community",
     "versions": [{"version": "1.1.0", "artifacts": [{"url": "https://example.com/w-1.1.0.wasm", "sha256": "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb", "size": 11}]},
                  {"version": "1.0.0", "published": "2026-11-01", "artifacts": [{"url": "https://example.com/w-1.0.0.wasm", "sha256": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", "size": 10}]}]}$$,
  null, updated_at, 'Faster widget', pg_temp.uid('bob')
from public.tools where slug = 'widget';
select pg_temp.ok((select status from public.submissions where title = 'Faster widget') = 'pending', 'outsider change waits');
select pg_temp.ok((select 'outside-contributor' = any (flags) from public.submissions where title = 'Faster widget'), 'flagged as outside contribution');
select pg_temp.ok(pg_temp.notified('alice', 'submission_pending'), 'maintainer asked to review');

select pg_temp.as_user('bob');
select pg_temp.fails($$select public.review_submission((select id from public.submissions where title = 'Faster widget'), 'approve')$$, 'your own submission');
select pg_temp.as_user('carol');
select pg_temp.fails($$select public.review_submission((select id from public.submissions where title = 'Faster widget'), 'approve')$$, 'only the namespace''s maintainers');
select pg_temp.as_user('alice');
select public.review_submission((select id from public.submissions where title = 'Faster widget'), 'request_changes', 'Please add a changelog');
select pg_temp.ok(pg_temp.notified('bob', 'submission_update'), 'author told of the review');
select public.review_submission((select id from public.submissions where title = 'Faster widget'), 'approve', 'Thanks!');
reset role;
select pg_temp.ok((select status from public.submissions where title = 'Faster widget') = 'published', 'approved change is published');
select pg_temp.ok((select summary from public.tools where slug = 'widget') = 'Does widget things, faster', 'tool updated');
select pg_temp.ok((select array_agg(version order by sort_key desc) from public.tool_versions) = array['1.1.0', '1.0.0'], 'versions newest first');
select pg_temp.ok(pg_temp.notified('bob', 'new_version'), 'watcher told of the new version');

-- 3. Raising a tier needs a moderator, even for the namespace's owner.
select pg_temp.as_server();
insert into public.submissions (namespace_id, slug, tool_id, action, proposed, base_updated_at, base, title, author_id)
select 'proj', 'widget', id, 'update',
  jsonb_set((select proposed from public.submissions where title = 'Faster widget'), '{tier}', '"reviewed"'),
  updated_at, jsonb_build_object('tier', tier), 'Promote widget', pg_temp.uid('alice')
from public.tools where slug = 'widget';
select pg_temp.ok((select status from public.submissions where title = 'Promote widget') = 'pending', 'tier raise is not auto-published');
select pg_temp.as_user('alice');
select pg_temp.fails($$select public.review_submission((select id from public.submissions where title = 'Promote widget'), 'approve')$$, 'your own submission');
select pg_temp.as_user('mod');
select public.review_submission((select id from public.submissions where title = 'Promote widget'), 'approve');
reset role;
select pg_temp.ok((select tier from public.tools where slug = 'widget') = 'reviewed', 'moderator approved the tier');

-- 4. A listed version is never deleted, and nothing with errors publishes.
select pg_temp.as_server();
select pg_temp.fails($$insert into public.submissions (namespace_id, slug, tool_id, action, proposed, title, author_id)
  select 'proj', 'widget', id, 'update', '{"id": "widget", "name": "W", "kind": "plugin", "summary": "s", "tier": "reviewed", "versions": []}',
  'Drop versions', pg_temp.uid('alice') from public.tools where slug = 'widget'$$, 'cannot be removed');
insert into public.submissions (namespace_id, slug, action, proposed, issues, title, author_id) values
  ('proj', 'broken', 'create', '{"id": "broken", "name": "B", "kind": "plugin", "summary": "s", "tier": "community", "versions": []}',
   '[{"level": "error", "where": "x", "message": "bad"}]', 'Broken', pg_temp.uid('alice'));
select pg_temp.ok((select status from public.submissions where title = 'Broken') = 'pending', 'errors block auto-publish');
select pg_temp.as_user('mod');
select pg_temp.fails($$select public.review_submission((select id from public.submissions where title = 'Broken'), 'approve')$$, 'validation errors');

-- 5. Community signals and their counters.
select pg_temp.as_user('bob');
insert into public.tool_votes (tool_id, value) select id, 1 from public.tools where slug = 'widget';
insert into public.tool_stars (tool_id) select id from public.tools where slug = 'widget';
insert into public.watches (tool_id) select id from public.tools where slug = 'widget';
insert into public.reviews (tool_id, rating, title, body) select id, 4, 'Good', 'Works well' from public.tools where slug = 'widget';
select pg_temp.as_user('carol');
insert into public.tool_votes (tool_id, value) select id, -1 from public.tools where slug = 'widget';
insert into public.review_votes (review_id) select id from public.reviews;
update public.reviews set helpful = 100; -- not hers: RLS matches no rows
update public.reviews set reply = 'hi'; -- not a maintainer: no rows
select pg_temp.as_user('alice');
select pg_temp.fails($$insert into public.reviews (tool_id, rating) select id, 5 from public.tools where slug = 'widget'$$, 'row-level security');
update public.reviews set reply = 'Thanks for the review!';
select pg_temp.as_user('bob');
update public.reviews set helpful = 100;
reset role;
select pg_temp.ok((select (upvotes, downvotes, stars, watchers, rating_count, rating_sum) = (1, 1, 1, 1, 1, 4) from public.tools where slug = 'widget'), 'counters kept');
select pg_temp.ok((select helpful from public.reviews) = 1, 'helpful is counted, not set');
select pg_temp.ok((select reply from public.reviews) = 'Thanks for the review!', 'only the maintainer replied');
select pg_temp.ok(pg_temp.notified('alice', 'new_review'), 'maintainer told of the review');
select pg_temp.ok(pg_temp.notified('bob', 'review_reply'), 'reviewer told of the reply');

select pg_temp.as_server();
select public.record_download((select id from public.tool_versions where version = '1.1.0'));
select public.record_download((select id from public.tool_versions where version = '1.1.0'));
reset role;
select pg_temp.ok((select downloads from public.tools where slug = 'widget') = 2, 'downloads counted');
select pg_temp.as_user('bob');
select pg_temp.fails($$select public.record_download((select id from public.tool_versions limit 1))$$, 'permission denied');
select pg_temp.ok((select score from public.tool_cards where slug = 'widget') = 0 and (select latest_version from public.tool_cards where slug = 'widget') = '1.1.0', 'tool_cards view');
select pg_temp.ok((select count(*) from public.notifications) = (select count(*) from public.notifications where user_id = auth.uid()), 'only own notifications visible');

-- 6. Recommendations come from a namespace's maintainers.
select pg_temp.fails($$insert into public.recommendations (tool_id, by_namespace_id, created_by) select id, 'labs', auth.uid() from public.tools where slug = 'widget'$$, 'row-level security');
select pg_temp.as_user('alice');
insert into public.recommendations (tool_id, by_namespace_id, note, created_by) select id, 'labs', 'Our pick', auth.uid() from public.tools where slug = 'widget';
select pg_temp.ok((select recommended_by from public.tool_cards where slug = 'widget') = array['labs'], 'recommended by labs');

reset role;
\o
\echo review_flow: all checks passed
