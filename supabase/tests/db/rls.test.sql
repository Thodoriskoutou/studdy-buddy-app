-- Row level security and server function tests (the Supabase version of the
-- old Firestore rules tests). Every block switches to the role the app or
-- the api function would use. Any failed check stops the run.

create schema test;
grant usage on schema test to public;

create function test.ok(cond boolean, what text) returns void language plpgsql as $$
begin
  if cond is distinct from true then raise exception 'FAILED: %', what; end if;
end $$;

/** Runs `sql` and expects it to fail with a message containing `expected`. */
create function test.fails(sql text, expected text, what text) returns void language plpgsql as $$
declare
  detail text;
begin
  begin
    execute sql;
  exception when others then
    get stacked diagnostics detail = pg_exception_detail;
    if position(expected in sqlerrm || ' ' || coalesce(detail, '')) = 0 then
      raise exception 'FAILED: % (wrong error: % %)', what, sqlerrm, detail;
    end if;
    return;
  end;
  raise exception 'FAILED: % (no error)', what;
end $$;

/** Acts as a signed-in user for the rest of the transaction. */
create function test.as_user(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end $$;

grant execute on all functions in schema test to public;

insert into auth.users (id) values
  ('aaaaaaaa-0000-4000-8000-000000000001'),
  ('bbbbbbbb-0000-4000-8000-000000000002'),
  ('cccccccc-0000-4000-8000-000000000003');

-- ---------------------------------------------------------------- onboarding
begin;
set local role service_role;
select public.complete_onboarding('aaaaaaaa-0000-4000-8000-000000000001',
  '{"firstName":"Anna","schoolType":"university","school":"UoA","programme":"Economics","level":"Bachelor''s",
    "strong":["Maths"],"weak":["Accounting"],"tags":[],"strongKeys":["maths"],"weakKeys":["accounting"]}', '2000-01-01', 26);
select public.complete_onboarding('bbbbbbbb-0000-4000-8000-000000000002',
  '{"firstName":"Bo","schoolType":"university","school":"UoA","programme":"Economics","level":"Bachelor''s",
    "strong":["Accounting"],"weak":["Maths"],"tags":[],"strongKeys":["accounting"],"weakKeys":["maths"]}', '2001-01-01', 25);
select public.complete_onboarding('cccccccc-0000-4000-8000-000000000003',
  '{"firstName":"Cy","schoolType":"college","school":"X","programme":"Law","level":"Other",
    "strong":["Accounting"],"weak":["Maths"],"tags":[],"strongKeys":["accounting"],"weakKeys":["maths"]}', '2002-01-01', 24);
select test.ok(public.add_photo('aaaaaaaa-0000-4000-8000-000000000001', 'photoA1aa', 6) = 'ok', 'photo added');
select test.ok(public.add_photo('bbbbbbbb-0000-4000-8000-000000000002', 'photoB1bb', 6) = 'ok', 'photo added');
select test.ok(public.add_photo('cccccccc-0000-4000-8000-000000000003', 'photoC1cc', 6) = 'ok', 'photo added');
select test.ok((select visible from public.profiles where id = 'aaaaaaaa-0000-4000-8000-000000000001'), 'a photo makes the profile visible');
select test.fails($$select public.complete_onboarding('aaaaaaaa-0000-4000-8000-000000000001',
  '{"firstName":"Anna","schoolType":"university","school":"UoA","programme":"Economics","level":"Bachelor''s",
    "strong":["Maths"],"weak":["Accounting"],"tags":[],"strongKeys":["maths"],"weakKeys":["accounting"]}', '1999-01-01', 27)$$,
  'failed-precondition', 'birthday cannot change');
commit;

-- ---------------------------------------------------------------- photos
begin;
set local role service_role;
select test.ok(public.add_photo('aaaaaaaa-0000-4000-8000-000000000001', 'photoA2aa', 6) = 'ok', 'second photo');
select test.ok(public.add_photo('dddddddd-0000-4000-8000-000000000009', 'photoX', 6) = 'no-profile', 'no profile');
select test.fails($$select public.set_photos('aaaaaaaa-0000-4000-8000-000000000001', array['photoA1aa', 'evil'])$$, 'unknown photo', 'cannot add photos by reordering');
select test.fails($$select public.set_photos('aaaaaaaa-0000-4000-8000-000000000001', array['photoA1aa', 'photoA1aa'])$$, 'duplicates', 'no duplicates');
select test.fails($$select public.set_photos('aaaaaaaa-0000-4000-8000-000000000001', array[]::text[])$$, 'at least one', 'keep one photo');
select test.ok(public.set_photos('aaaaaaaa-0000-4000-8000-000000000001', array['photoA1aa']) = array['photoA2aa'], 'removed ids returned');
commit;

-- ---------------------------------------------------------------- what the app can read and write
begin;
select test.as_user('aaaaaaaa-0000-4000-8000-000000000001');
select test.ok((select count(*) from public.accounts) = 1, 'sees only own account');
select test.ok((select count(*) from public.profiles) = 1, 'sees only own profile before a match');
select test.fails($$select * from public.requests$$, 'permission denied', 'requests are server only');
select test.fails($$select * from public.locations$$, 'permission denied', 'locations are server only');
select test.fails($$select * from public.reports$$, 'permission denied', 'reports are server only');
select test.fails($$select * from public.push_tokens$$, 'permission denied', 'push tokens are server only');
select test.fails($$update public.profiles set age = 30$$, 'permission denied', 'cannot edit own card directly');
select test.fails($$update public.accounts set status = 'active'$$, 'permission denied', 'cannot edit own account directly');
select test.fails($$insert into public.entitlements (id, pro) values ('aaaaaaaa-0000-4000-8000-000000000001', true)$$, 'permission denied', 'cannot grant self Pro');
select test.fails($$select public.send_request('aaaaaaaa-0000-4000-8000-000000000001', 'bbbbbbbb-0000-4000-8000-000000000002', true, 15, null, '{}')$$,
  'permission denied', 'server functions are not callable from the app');
select test.fails($$select public.rate_limit_allow('x', 1, 60)$$, 'permission denied', 'rate limits are server only');
select public.set_push_setting(false);
select test.ok((select settings ->> 'push' from public.accounts) = 'false', 'push setting saved');
select test.ok(public.pending_request_count() = 0, 'no requests yet');
commit;

begin;
set local role authenticated;
select test.fails($$select public.skip_person('bbbbbbbb-0000-4000-8000-000000000002')$$, 'unauthenticated', 'signed out cannot call');
commit;

-- ---------------------------------------------------------------- requests and matches
begin;
set local role service_role;
select test.ok(public.send_request('aaaaaaaa-0000-4000-8000-000000000001', 'bbbbbbbb-0000-4000-8000-000000000002', false, 1,
  '{"learn":["Accounting"],"teach":["Maths"],"schoolType":"university"}', '{}') ->> 'status' = 'sent', 'request sent');
select test.ok(public.send_request('aaaaaaaa-0000-4000-8000-000000000001', 'bbbbbbbb-0000-4000-8000-000000000002', false, 1, null, '{}') ->> 'status' = 'sent',
  'repeat is idempotent');
select test.fails($$select public.send_request('aaaaaaaa-0000-4000-8000-000000000001', 'cccccccc-0000-4000-8000-000000000003', false, 1, null, '{}')$$,
  'resource-exhausted', 'free daily quota');
select test.ok(public.send_request('aaaaaaaa-0000-4000-8000-000000000001', 'cccccccc-0000-4000-8000-000000000003', true, 1, null, '{}') ->> 'status' = 'sent',
  'Pro has no quota');
commit;

begin;
select test.as_user('bbbbbbbb-0000-4000-8000-000000000002');
select test.ok(public.pending_request_count() = 1, 'B has one request');
select test.ok((select count(*) from public.profiles) = 1, 'B still cannot see A before matching');
commit;

begin;
set local role service_role;
select test.fails($$select public.respond_to_request('bbbbbbbb-0000-4000-8000-000000000002', 'aaaaaaaa-0000-4000-8000-000000000001', true, false, '{}')$$,
  'permission-denied', 'free accounts reveal first');
select test.ok(public.reveal_request('bbbbbbbb-0000-4000-8000-000000000002',
  'aaaaaaaa-0000-4000-8000-000000000001_bbbbbbbb-0000-4000-8000-000000000002', false) = 'aaaaaaaa-0000-4000-8000-000000000001', 'reveal');
select test.ok(public.respond_to_request('bbbbbbbb-0000-4000-8000-000000000002', 'aaaaaaaa-0000-4000-8000-000000000001', true, false,
  '{"bbbbbbbb-0000-4000-8000-000000000002":{"learns":["Maths"],"teaches":["Accounting"]}}') ->> 'isNew' = 'true', 'accepted');
select public.post_message('aaaaaaaa-0000-4000-8000-000000000001',
  'aaaaaaaa-0000-4000-8000-000000000001_bbbbbbbb-0000-4000-8000-000000000002', 'text', 'Hi Bo', null, null, 'Hi Bo');
select test.fails($$select public.post_message('cccccccc-0000-4000-8000-000000000003',
  'aaaaaaaa-0000-4000-8000-000000000001_bbbbbbbb-0000-4000-8000-000000000002', 'text', 'Hi', null, null, 'Hi')$$,
  'failed-precondition', 'outsiders cannot post');
commit;

begin;
select test.as_user('aaaaaaaa-0000-4000-8000-000000000001');
select test.ok((select count(*) from public.profiles) = 2, 'A sees B after matching');
select test.ok((select count(*) from public.matches) = 1, 'A sees the match');
select test.ok((select count(*) from public.messages) = 1, 'A sees the message');
commit;

begin;
select test.as_user('cccccccc-0000-4000-8000-000000000003');
select test.ok((select count(*) from public.matches) = 0, 'C cannot see the match');
select test.ok((select count(*) from public.messages) = 0, 'C cannot see the messages');
select test.ok((select count(*) from public.profiles) = 1, 'C sees only own profile');
select public.mark_read('aaaaaaaa-0000-4000-8000-000000000001_bbbbbbbb-0000-4000-8000-000000000002');
commit;

begin;
set local role service_role;
select test.ok((select not (read ? 'cccccccc-0000-4000-8000-000000000003') from public.matches), 'outsiders cannot mark read');
commit;

-- ---------------------------------------------------------------- sessions
begin;
set local role service_role;
select public.post_message('aaaaaaaa-0000-4000-8000-000000000001',
  'aaaaaaaa-0000-4000-8000-000000000001_bbbbbbbb-0000-4000-8000-000000000002', 'session', null, null,
  '{"at":"2030-01-01T10:00:00Z","place":"Library","learn":"Accounting","teach":"Maths","status":"proposed"}', 'Proposed a study session');
select test.fails(format($$select public.answer_session('aaaaaaaa-0000-4000-8000-000000000001',
  'aaaaaaaa-0000-4000-8000-000000000001_bbbbbbbb-0000-4000-8000-000000000002', %L, true)$$,
  (select id from public.messages where kind = 'session')), 'permission-denied', 'proposer cannot answer');
select test.ok(public.answer_session('bbbbbbbb-0000-4000-8000-000000000002',
  'aaaaaaaa-0000-4000-8000-000000000001_bbbbbbbb-0000-4000-8000-000000000002',
  (select id from public.messages where kind = 'session'), true) = 'aaaaaaaa-0000-4000-8000-000000000001', 'session accepted');
select test.ok((select session ->> 'status' from public.messages where kind = 'session') = 'accepted', 'status stored');
commit;

-- ---------------------------------------------------------------- discover
begin;
set local role service_role;
select test.ok((select count(*) from public.discover_candidates('cccccccc-0000-4000-8000-000000000003', null, array['accounting'], array['maths'], 100)) = 1,
  'C sees A (a request to C does not hide A from C)');
commit;

-- ---------------------------------------------------------------- block and report
begin;
select test.as_user('bbbbbbbb-0000-4000-8000-000000000002');
select public.report_person('aaaaaaaa-0000-4000-8000-000000000001', 'Harassment or hate', '  rude  ', true);
select test.ok((select count(*) from public.profiles) = 1, 'block closes the profile at once');
select test.ok((select status from public.matches) = 'blocked', 'block closes the chat');
select test.fails($$select public.block_person('bbbbbbbb-0000-4000-8000-000000000002')$$, 'invalid-argument', 'cannot block self');
commit;

begin;
set local role service_role;
select test.ok((select details from public.reports) = 'rude', 'report stored and trimmed');
select test.ok((select has_chat from public.reports), 'report has the chat');
select test.ok((select jsonb_array_length(messages) from public.report_evidence) = 2, 'evidence copied');
select test.ok((select messages -> 1 ->> 'from' from public.report_evidence) = 'reported', 'evidence labelled by role');
select test.ok((select count(*) from public.discover_candidates('bbbbbbbb-0000-4000-8000-000000000002', null, array['accounting'], array['maths'], 100)) = 0,
  'blocked people never show on Discover');
select test.ok((select count(*) from public.discover_candidates('aaaaaaaa-0000-4000-8000-000000000001', null, array['maths'], array['accounting'], 100)) = 0,
  'people who blocked me never show either; C was already asked');
commit;

-- ---------------------------------------------------------------- rate limits and suspension
begin;
set local role service_role;
select test.ok(public.rate_limit_allow('k', 2, 60), 'first call');
select test.ok(public.rate_limit_allow('k', 2, 60), 'second call');
select test.ok(not public.rate_limit_allow('k', 2, 60), 'third call refused');
select public.suspend_account('aaaaaaaa-0000-4000-8000-000000000001');
select test.ok((select status from public.accounts where id = 'aaaaaaaa-0000-4000-8000-000000000001') = 'suspended', 'suspended');
select test.ok((select status from public.requests where id = 'aaaaaaaa-0000-4000-8000-000000000001_cccccccc-0000-4000-8000-000000000003') = 'declined',
  'pending requests dropped');
commit;

-- ---------------------------------------------------------------- account deletion cascades
begin;
delete from auth.users where id = 'bbbbbbbb-0000-4000-8000-000000000002';
select test.ok(not exists (select 1 from public.matches), 'matches go with the account');
select test.ok(not exists (select 1 from public.messages), 'messages go with the account');
select test.ok((select reporter is null from public.reports), 'reports they made no longer name them');
commit;

-- ---------------------------------------------------------------- photo uploads
begin;
select test.as_user('cccccccc-0000-4000-8000-000000000003');
insert into storage.objects (bucket_id, name) values ('uploads', 'cccccccc-0000-4000-8000-000000000003/AbCdEf123456.jpg');
select test.fails($$insert into storage.objects (bucket_id, name) values ('uploads', 'aaaaaaaa-0000-4000-8000-000000000001/AbCdEf123456.jpg')$$,
  'row-level security', 'cannot upload into someone else''s folder');
select test.fails($$insert into storage.objects (bucket_id, name) values ('photos', 'cccccccc-0000-4000-8000-000000000003/AbCdEf123456.jpg')$$,
  'row-level security', 'cannot publish photos directly');
select test.fails($$insert into storage.objects (bucket_id, name) values ('uploads', 'cccccccc-0000-4000-8000-000000000003/../x.jpg')$$,
  'row-level security', 'no odd paths');
select test.ok((select count(*) from storage.objects) = 0, 'cannot read uploads back');
commit;
