-- Study Buddy database (security plan, "Data access").
--
-- Deny by default: the app (role `authenticated`) can only SELECT its own rows
-- and the people it is matched with, and can only change things through the
-- few `security definer` functions at the end of this file. Everything that
-- affects someone else goes through the `api` Edge Function, which uses the
-- service role.

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

/** Deterministic id for a pair of users, the same as pairId() in the Edge Functions. */
create function public.pair_id(a uuid, b uuid) returns text
language sql immutable strict set search_path = ''
as $$ select least(a, b)::text || '_' || greatest(a, b)::text $$;

/** Known switches only, each true/false (Settings: notifications, pause, haptics). */
create function public.valid_settings(s jsonb) returns boolean
language sql immutable set search_path = ''
as $$
  select jsonb_typeof(s) = 'object'
    and (s - array['push', 'paused', 'haptics']) = '{}'::jsonb
    and coalesce(jsonb_typeof(s -> 'push'), 'boolean') = 'boolean'
    and coalesce(jsonb_typeof(s -> 'paused'), 'boolean') = 'boolean'
    and coalesce(jsonb_typeof(s -> 'haptics'), 'boolean') = 'boolean'
$$;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

-- Private: birthdate, settings, account status, daily counters.
-- Created by completeOnboarding. The owner can read it; settings change through set_push_setting().
create table public.accounts (
  id uuid primary key references auth.users (id) on delete cascade,
  birthdate date not null,
  status text not null default 'active' check (status in ('active', 'suspended', 'deleting')),
  settings jsonb not null default '{}'::jsonb check (public.valid_settings(settings)),
  request_day date,
  request_count integer not null default 0,
  last_reveal_day date,
  last_boost_at timestamptz,
  suspended_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Public card. Readable by its owner and by people they are actively matched with.
-- Every write goes through the api function, so it is validated first.
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  first_name text not null,
  age integer not null check (age between 18 and 100),
  school_type text not null,
  school text not null,
  programme text not null,
  level text not null,
  strong text[] not null default '{}',
  weak text[] not null default '{}',
  tags text[] not null default '{}',
  -- Lower-cased subject keys, so Discover can search with GIN indexes.
  strong_keys text[] not null default '{}',
  weak_keys text[] not null default '{}',
  bio text not null default '' check (char_length(bio) <= 300),
  photos text[] not null default '{}' check (cardinality(photos) <= 6),
  visible boolean not null default false,
  paused boolean not null default false,
  boost_until timestamptz,
  updated_at timestamptz not null default now()
);
create index profiles_strong_keys on public.profiles using gin (strong_keys) where visible;
create index profiles_weak_keys on public.profiles using gin (weak_keys) where visible;

-- Approximate location: a ~1 km geohash cell, never the exact reading. Server only.
create table public.locations (
  id uuid primary key references auth.users (id) on delete cascade,
  cell text not null check (cell ~ '^[0-9b-hjkmnp-z]{6}$'),
  updated_at timestamptz not null default now()
);

-- Blocking is instant and silent: the other person is never told.
create table public.blocks (
  blocker uuid not null references auth.users (id) on delete cascade,
  blocked uuid not null references auth.users (id) on delete cascade,
  at timestamptz not null default now(),
  primary key (blocker, blocked),
  check (blocker <> blocked)
);
create index blocks_blocked on public.blocks (blocked);

-- "Skip" on Discover hides someone for 30 days.
create table public.skips (
  skipper uuid not null references auth.users (id) on delete cascade,
  skipped uuid not null references auth.users (id) on delete cascade,
  at timestamptz not null default now(),
  primary key (skipper, skipped),
  check (skipper <> skipped)
);
create index skips_recent on public.skips (skipper, at desc);

-- Study requests: one per direction per pair (id = "<from>_<to>").
create table public.requests (
  id text primary key,
  from_uid uuid not null references auth.users (id) on delete cascade,
  to_uid uuid not null references auth.users (id) on delete cascade,
  status text not null check (status in ('pending', 'accepted', 'declined')),
  revealed boolean not null default false,
  -- What the receiver sees on a locked card: only subjects and school type.
  preview jsonb,
  created_at timestamptz not null default now(),
  answered_at timestamptz,
  check (id = from_uid::text || '_' || to_uid::text)
);
create index requests_incoming on public.requests (to_uid, status, created_at desc);
create index requests_outgoing on public.requests (from_uid);

-- Matches (id = pair_id), messages and study sessions. Written only by the api function.
create table public.matches (
  id text primary key,
  member_a uuid not null references auth.users (id) on delete cascade,
  member_b uuid not null references auth.users (id) on delete cascade,
  status text not null default 'active' check (status in ('active', 'blocked', 'closed')),
  created_at timestamptz not null default now(),
  last_activity_at timestamptz not null default now(),
  closed_at timestamptz,
  last_message jsonb,
  message_count integer not null default 0,
  -- Per member: { "<uid>": { "learns": [...], "teaches": [...] } }
  swap jsonb not null default '{}'::jsonb,
  -- Per member: { "<uid>": "<when they last read the chat>" }
  read jsonb not null default '{}'::jsonb,
  check (member_a < member_b),
  check (id = public.pair_id(member_a, member_b))
);
create index matches_member_a on public.matches (member_a, status, last_activity_at desc);
create index matches_member_b on public.matches (member_b, status, last_activity_at desc);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  match_id text not null references public.matches (id) on delete cascade,
  sender uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('text', 'session')),
  text text check (char_length(text) <= 2000),
  -- Contact details spotted early in a chat (phone, email, link, handle).
  flag text,
  -- { at, place, learn, teach, status, answeredAt } for kind = 'session'.
  session jsonb,
  created_at timestamptz not null default now()
);
create index messages_by_match on public.messages (match_id, created_at desc);

-- Pro status, written only from RevenueCat on the server.
create table public.entitlements (
  id uuid primary key references auth.users (id) on delete cascade,
  pro boolean not null default false,
  expires_at timestamptz,
  product_id text,
  store text,
  updated_at timestamptz not null default now()
);

-- Safety reports. Reports about someone are kept after they delete their account;
-- reports someone made no longer name them (reporter becomes null).
create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter uuid references auth.users (id) on delete set null,
  reported uuid not null,
  reason text not null check (char_length(reason) between 1 and 40),
  details text not null default '' check (char_length(details) <= 1000),
  status text not null default 'open' check (status in ('open', 'ignored', 'upheld', 'dismissed')),
  has_chat boolean not null default false,
  created_at timestamptz not null default now(),
  resolved_by uuid,
  resolved_at timestamptz,
  -- Resolved reports are removed 12 months later (privacy policy).
  expire_at timestamptz
);
create index reports_open on public.reports (status, created_at);
create index reports_by_reporter on public.reports (reporter, created_at);
create index reports_by_reported on public.reports (reported, status);

-- Copy of the recent chat for a reviewer, kept 30 days.
create table public.report_evidence (
  report_id uuid primary key references public.reports (id) on delete cascade,
  messages jsonb not null,
  expire_at timestamptz not null
);

-- Admins are added by hand in the dashboard. An admin may only see that they are one.
create table public.admins (
  id uuid primary key references auth.users (id) on delete cascade,
  added_at timestamptz not null default now()
);

-- Expo push tokens, at most 5 devices per person. Server only.
create table public.push_tokens (
  uid uuid not null references auth.users (id) on delete cascade,
  token text not null,
  platform text not null,
  at timestamptz not null default now(),
  primary key (uid, token)
);

-- Fixed-window rate limits. Keys are hashed, so raw ids are never stored. Server only.
create table public.rate_limits (
  key text primary key,
  window_start timestamptz not null,
  count integer not null,
  expire_at timestamptz not null
);

-- If a step of Delete account fails, the uid lands here to be finished by hand (GDPR: 30 days).
create table public.deletion_follow_ups (
  uid uuid primary key,
  failed text[] not null,
  at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------

alter table public.accounts enable row level security;
alter table public.profiles enable row level security;
alter table public.locations enable row level security;
alter table public.blocks enable row level security;
alter table public.skips enable row level security;
alter table public.requests enable row level security;
alter table public.matches enable row level security;
alter table public.messages enable row level security;
alter table public.entitlements enable row level security;
alter table public.reports enable row level security;
alter table public.report_evidence enable row level security;
alter table public.admins enable row level security;
alter table public.push_tokens enable row level security;
alter table public.rate_limits enable row level security;
alter table public.deletion_follow_ups enable row level security;

-- Supabase grants everything on new tables to anon and authenticated by default.
-- Take it all back and grant only reads; every write goes through a function.
revoke all on all tables in schema public from anon, authenticated;
grant select on public.accounts, public.profiles, public.matches, public.messages,
  public.entitlements, public.admins to authenticated;

/** True while the signed-in person has an active match with `other`. A block closes it at once. */
create function public.matched_with(other uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.matches m
    where m.id = public.pair_id((select auth.uid()), other) and m.status = 'active'
  )
$$;

/** True when the signed-in person is a member of the match (any status, so a closed chat still shows). */
create function public.member_of(match text) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.matches m
    where m.id = match and (select auth.uid()) in (m.member_a, m.member_b)
  )
$$;

create policy "own account" on public.accounts for select to authenticated
  using (id = (select auth.uid()));

create policy "own or matched profile" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or public.matched_with(id));

create policy "my matches" on public.matches for select to authenticated
  using ((select auth.uid()) in (member_a, member_b));

create policy "messages in my matches" on public.messages for select to authenticated
  using (public.member_of(match_id));

create policy "own entitlement" on public.entitlements for select to authenticated
  using (id = (select auth.uid()));

create policy "am I an admin" on public.admins for select to authenticated
  using (id = (select auth.uid()));

-- locations, blocks, skips, requests, reports, report_evidence, push_tokens,
-- rate_limits and deletion_follow_ups have no policies: server only.

-- Live updates for the chat list, the chat, your profile, settings and Pro.
-- Realtime applies the same row level security before sending a change.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.matches, public.messages,
      public.profiles, public.accounts, public.entitlements;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Functions the app may call (security definer, always for the signed-in person)
-- ---------------------------------------------------------------------------

/** The signed-in uid, or an error. */
create function public.require_uid() returns uuid
language plpgsql stable set search_path = ''
as $$
declare
  me uuid := auth.uid();
begin
  if me is null then
    raise exception 'unauthenticated' using detail = 'Sign in first.';
  end if;
  return me;
end $$;

/** Hides someone from Discover for 30 days. */
create function public.skip_person(other uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := public.require_uid();
begin
  if other is null or other = me then return; end if;
  if not exists (select 1 from auth.users where id = other) then return; end if;
  insert into public.skips (skipper, skipped, at) values (me, other, now())
  on conflict (skipper, skipped) do update set at = now();
end $$;

/**
 * Blocks someone: silent for them, closes the chat at once and drops pending
 * requests both ways.
 */
create function public.block_person(other uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := public.require_uid();
begin
  if other is null or other = me then
    raise exception 'invalid-argument' using detail = 'That person can’t be blocked.';
  end if;
  if not exists (select 1 from auth.users where id = other) then return; end if;
  insert into public.blocks (blocker, blocked) values (me, other) on conflict do nothing;
  update public.matches set status = 'blocked', closed_at = now()
    where id = public.pair_id(me, other) and status = 'active';
  update public.requests set status = 'declined', answered_at = now()
    where id in (me::text || '_' || other::text, other::text || '_' || me::text) and status = 'pending';
end $$;

/** Unblocks. The chat stays closed; they can find each other again on Discover. */
create function public.unblock_person(other uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := public.require_uid();
begin
  delete from public.blocks where blocker = me and blocked = other;
end $$;

/**
 * A report goes to the review queue with a copy of the recent chat (if the two
 * were matched), kept 30 days even if the chat is deleted. More than 10 reports
 * a day from one person are kept but not queued.
 */
create function public.report_person(reported uuid, reason text, details text default '', also_block boolean default false)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := public.require_uid();
  clean_details text := left(btrim(coalesce(details, '')), 1000);
  recent integer;
  report uuid;
  evidence jsonb;
begin
  if reported is null or reported = me then
    raise exception 'invalid-argument' using detail = 'That person can’t be reported.';
  end if;
  if reason is null or char_length(reason) not between 1 and 40 then
    raise exception 'invalid-argument' using detail = 'Pick a reason.';
  end if;

  select count(*) into recent from public.reports r
    where r.reporter = me and r.created_at > now() - interval '1 day';

  select coalesce(jsonb_agg(jsonb_build_object(
      'from', case when m.sender = me then 'reporter' else 'reported' end,
      'kind', m.kind,
      'text', m.text,
      'at', m.created_at
    ) order by m.created_at desc), '[]'::jsonb)
    into evidence
    from (
      select * from public.messages
      where match_id = public.pair_id(me, reported)
      order by created_at desc limit 50
    ) m;

  insert into public.reports (reporter, reported, reason, details, status, has_chat)
    values (me, reported, reason, clean_details,
      case when recent >= 10 then 'ignored' else 'open' end,
      jsonb_array_length(evidence) > 0)
    returning id into report;

  if jsonb_array_length(evidence) > 0 then
    insert into public.report_evidence (report_id, messages, expire_at)
      values (report, evidence, now() + interval '30 days');
  end if;

  if also_block then
    perform public.block_person(reported);
  end if;
end $$;

/** Marks a chat read for me only. */
create function public.mark_read(match text) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := public.require_uid();
begin
  update public.matches
    set read = read || jsonb_build_object(me::text, now())
    where id = match and me in (member_a, member_b);
end $$;

/** Push on/off for this account. The server checks it before every notification. */
create function public.set_push_setting(enabled boolean) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := public.require_uid();
begin
  update public.accounts
    set settings = settings || jsonb_build_object('push', coalesce(enabled, true)), updated_at = now()
    where id = me;
end $$;

/** How many people are waiting for an answer from me (the Requests tab badge). */
create function public.pending_request_count() returns integer
language sql stable security definer set search_path = ''
as $$
  select least(count(*), 99)::integer from public.requests
  where to_uid = (select auth.uid()) and status = 'pending'
$$;

-- ---------------------------------------------------------------------------
-- Functions for the api Edge Function only (service role)
-- ---------------------------------------------------------------------------

/** Fixed-window rate limit. Returns true when the call is allowed. */
create function public.rate_limit_allow(k text, max_count integer, window_seconds integer) returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  rl public.rate_limits;
begin
  insert into public.rate_limits as r (key, window_start, count, expire_at)
    values (k, now(), 1, now() + make_interval(secs => window_seconds * 2))
  on conflict (key) do update set
    window_start = case when r.window_start <= now() - make_interval(secs => window_seconds) then now() else r.window_start end,
    count = case when r.window_start <= now() - make_interval(secs => window_seconds) then 1 else r.count + 1 end,
    expire_at = case when r.window_start <= now() - make_interval(secs => window_seconds)
      then now() + make_interval(secs => window_seconds * 2) else r.expire_at end
  returning * into rl;
  return rl.count <= max_count;
end $$;

/**
 * Finishes onboarding. The profile has already been validated by the api
 * function; this writes it atomically and refuses suspended accounts and
 * birthday changes.
 */
create function public.complete_onboarding(uid uuid, p jsonb, birth date, years integer) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  existing public.accounts;
begin
  select * into existing from public.accounts where id = uid for update;
  if found then
    if existing.status = 'suspended' then
      raise exception 'permission-denied' using detail = 'This account is suspended.';
    end if;
    if existing.birthdate <> birth then
      raise exception 'failed-precondition' using detail = 'Birthday cannot be changed.', hint = 'invalid';
    end if;
    update public.accounts set status = 'active', updated_at = now() where id = uid;
  else
    insert into public.accounts (id, birthdate) values (uid, birth);
  end if;

  insert into public.profiles as pr (id, first_name, age, school_type, school, programme, level,
      strong, weak, tags, strong_keys, weak_keys, updated_at)
    values (uid, p ->> 'firstName', years, p ->> 'schoolType', p ->> 'school', p ->> 'programme', p ->> 'level',
      array(select jsonb_array_elements_text(p -> 'strong')),
      array(select jsonb_array_elements_text(p -> 'weak')),
      array(select jsonb_array_elements_text(p -> 'tags')),
      array(select jsonb_array_elements_text(p -> 'strongKeys')),
      array(select jsonb_array_elements_text(p -> 'weakKeys')),
      now())
  on conflict (id) do update set
    first_name = excluded.first_name, age = excluded.age, school_type = excluded.school_type,
    school = excluded.school, programme = excluded.programme, level = excluded.level,
    strong = excluded.strong, weak = excluded.weak, tags = excluded.tags,
    strong_keys = excluded.strong_keys, weak_keys = excluded.weak_keys,
    -- Photos arrive afterwards through the photo pipeline; keep any already there.
    visible = cardinality(pr.photos) > 0 and not pr.paused,
    updated_at = now();
end $$;

/** Adds a checked photo to the profile (at most `max_photos`). */
create function public.add_photo(uid uuid, photo text, max_photos integer) returns text
language plpgsql security definer set search_path = ''
as $$
declare
  cur text[];
  is_paused boolean;
begin
  select photos, paused into cur, is_paused from public.profiles where id = uid for update;
  if not found then return 'no-profile'; end if;
  if photo = any (cur) then return 'ok'; end if;
  if cardinality(cur) >= max_photos then return 'limit'; end if;
  update public.profiles
    set photos = array_append(cur, photo), visible = not is_paused, updated_at = now()
    where id = uid;
  return 'ok';
end $$;

/**
 * Reorders or removes photos: the new order may only drop or reorder photos
 * that are already on the profile, never add new ones. Returns the removed ids.
 */
create function public.set_photos(uid uuid, new_order text[]) returns text[]
language plpgsql security definer set search_path = ''
as $$
declare
  cur text[];
  is_paused boolean;
begin
  select photos, paused into cur, is_paused from public.profiles where id = uid for update;
  if not found then
    raise exception 'failed-precondition' using detail = 'Finish your profile first.';
  end if;
  if new_order is null or array_position(new_order, null) is not null then
    raise exception 'invalid-argument' using detail = 'order must be a list of photo ids';
  end if;
  if (select count(distinct x) from unnest(new_order) x) <> cardinality(new_order) then
    raise exception 'invalid-argument' using detail = 'order has duplicates';
  end if;
  if not (new_order <@ cur) then
    raise exception 'invalid-argument' using detail = 'order has an unknown photo';
  end if;
  if cardinality(new_order) < least(cardinality(cur), 1) then
    raise exception 'invalid-argument' using detail = 'keep at least one photo';
  end if;
  update public.profiles
    set photos = new_order, visible = cardinality(new_order) > 0 and not is_paused, updated_at = now()
    where id = uid;
  return array(select x from unnest(cur) x where not (x = any (new_order)));
end $$;

/** "Pause my profile": hidden from Discover; chats stay open. */
create function public.set_paused(uid uuid, pause boolean) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  update public.profiles
    set paused = pause, visible = cardinality(photos) > 0 and not pause, updated_at = now()
    where id = uid;
  if not found then
    raise exception 'failed-precondition' using detail = 'Finish your profile first.';
  end if;
  update public.accounts
    set settings = settings || jsonb_build_object('paused', pause), updated_at = now()
    where id = uid;
end $$;

/** Writes a new active match. `swap` holds, per member, what they learn and teach. */
create function public.create_match(a uuid, b uuid, swap jsonb) returns text
language plpgsql security definer set search_path = ''
as $$
declare
  match text := public.pair_id(a, b);
begin
  insert into public.matches (id, member_a, member_b, status, swap, read)
    values (match, least(a, b), greatest(a, b), 'active', swap,
      jsonb_build_object(a::text, now(), b::text, now()))
  on conflict (id) do update set status = 'active', closed_at = null, swap = excluded.swap,
    created_at = now(), last_activity_at = now(), read = excluded.read;
  return match;
end $$;

/**
 * "Study together". Free accounts get `free_per_day` a day. If the other
 * person already asked, it's an instant match. Returns
 * { status: 'sent' | 'matched', matchId?, isNew? }.
 * Blocks are checked by the caller (a block must look like a normal send).
 */
create function public.send_request(me uuid, other uuid, pro boolean, free_per_day integer, preview jsonb, swap jsonb)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  my_account public.accounts;
  mine text := me::text || '_' || other::text;
  theirs text := other::text || '_' || me::text;
  match text := public.pair_id(me, other);
  today date := (now() at time zone 'utc')::date;
  used integer;
begin
  -- One request at a time per pair, whichever direction.
  perform pg_advisory_xact_lock(hashtext(match));

  select * into my_account from public.accounts where id = me for update;
  if not found or my_account.status <> 'active' or not exists (select 1 from public.profiles where id = me) then
    raise exception 'failed-precondition' using detail = 'Finish your profile first.';
  end if;
  if not exists (
    select 1 from public.profiles p join public.accounts a on a.id = p.id
    where p.id = other and p.visible and a.status = 'active'
  ) then
    raise exception 'not-found' using detail = 'This profile isn’t available.';
  end if;

  if exists (select 1 from public.matches where id = match and status = 'active') then
    return jsonb_build_object('status', 'matched', 'matchId', match, 'isNew', false);
  end if;
  if exists (select 1 from public.requests where id = mine) then
    return jsonb_build_object('status', 'sent');
  end if;

  -- They already asked me: match straight away.
  if exists (select 1 from public.requests where id = theirs and status = 'pending') then
    perform public.create_match(me, other, swap);
    update public.requests set status = 'accepted', revealed = true, answered_at = now() where id = theirs;
    insert into public.requests (id, from_uid, to_uid, status, revealed, answered_at)
      values (mine, me, other, 'accepted', true, now());
    return jsonb_build_object('status', 'matched', 'matchId', match, 'isNew', true);
  end if;

  used := case when my_account.request_day = today then my_account.request_count else 0 end;
  if not pro and used >= free_per_day then
    raise exception 'resource-exhausted' using detail = 'You’ve used today’s study requests.', hint = 'quota';
  end if;
  update public.accounts set request_day = today, request_count = used + 1 where id = me;
  insert into public.requests (id, from_uid, to_uid, status, revealed, preview)
    values (mine, me, other, 'pending', false, preview);
  return jsonb_build_object('status', 'sent');
end $$;

/** Uses the free daily reveal on one locked request. Returns the sender. */
create function public.reveal_request(me uuid, request text, pro boolean) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  req public.requests;
  today date := (now() at time zone 'utc')::date;
begin
  select * into req from public.requests where id = request for update;
  if not found or req.to_uid <> me or req.status <> 'pending' then
    raise exception 'not-found' using detail = 'This request isn’t available any more.';
  end if;
  if req.revealed then return req.from_uid; end if;
  if not pro then
    if exists (select 1 from public.accounts where id = me and last_reveal_day = today) then
      raise exception 'resource-exhausted' using detail = 'You’ve used today’s free reveal.', hint = 'reveal-used';
    end if;
    update public.accounts set last_reveal_day = today where id = me;
  end if;
  update public.requests set revealed = true where id = request;
  return req.from_uid;
end $$;

/** Accept (creates the match) or decline (silent) a request. Returns { matchId, isNew }. */
create function public.respond_to_request(me uuid, sender uuid, accept boolean, pro boolean, swap jsonb)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  req public.requests;
  match text := public.pair_id(me, sender);
begin
  perform pg_advisory_xact_lock(hashtext(match));
  select * into req from public.requests where id = sender::text || '_' || me::text for update;
  if not found or req.status <> 'pending' then
    if exists (select 1 from public.matches where id = match and status = 'active') then
      return jsonb_build_object('matchId', match, 'isNew', false);
    end if;
    raise exception 'not-found' using detail = 'This request isn’t available any more.';
  end if;
  if not pro and not req.revealed then
    raise exception 'permission-denied' using detail = 'Reveal this request first.';
  end if;
  if not accept then
    update public.requests set status = 'declined', answered_at = now() where id = req.id;
    return jsonb_build_object('matchId', null, 'isNew', false);
  end if;
  if not exists (select 1 from public.profiles where id = sender)
     or not exists (select 1 from public.profiles where id = me) then
    raise exception 'not-found' using detail = 'This profile isn’t available.';
  end if;
  perform public.create_match(me, sender, swap);
  update public.requests set status = 'accepted', answered_at = now() where id = req.id;
  return jsonb_build_object('matchId', match, 'isNew', true);
end $$;

/** Adds a chat message (text or study session) and updates the chat list preview. */
create function public.post_message(me uuid, match text, kind text, body text, flag text, session jsonb, preview text)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  msg uuid;
begin
  if not exists (
    select 1 from public.matches where id = match and status = 'active' and me in (member_a, member_b)
  ) then
    raise exception 'failed-precondition' using detail = 'This chat is closed.';
  end if;
  insert into public.messages (match_id, sender, kind, text, flag, session)
    values (match, me, kind, body, flag, session)
    returning id into msg;
  update public.matches set
    last_message = jsonb_build_object('text', left(preview, 120), 'sender', me, 'kind', kind),
    last_activity_at = now(),
    message_count = message_count + 1,
    read = read || jsonb_build_object(me::text, now())
  where id = match;
  return msg;
end $$;

/** Accepts or declines a proposed session. Returns the proposer, or null if already answered. */
create function public.answer_session(me uuid, match text, message uuid, accept boolean) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  msg public.messages;
begin
  select * into msg from public.messages where id = message and match_id = match for update;
  if not found or msg.kind <> 'session' then
    raise exception 'not-found' using detail = 'This session isn’t available.';
  end if;
  if msg.sender = me then
    raise exception 'permission-denied' using detail = 'The other person answers this one.';
  end if;
  if msg.session ->> 'status' <> 'proposed' then return null; end if;
  update public.messages
    set session = session || jsonb_build_object(
      'status', case when accept then 'accepted' else 'declined' end, 'answeredAt', now())
    where id = message;
  return msg.sender;
end $$;

/** Exam boost (Pro): top of Discover for `hours`, once every `every_days`. */
create function public.start_boost(uid uuid, hours integer, every_days integer) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  last_at timestamptz;
  until_at timestamptz;
  next_at timestamptz;
begin
  select last_boost_at into last_at from public.accounts where id = uid for update;
  select boost_until into until_at from public.profiles where id = uid for update;
  if not found then
    raise exception 'failed-precondition' using detail = 'Finish your profile first.';
  end if;
  next_at := last_at + make_interval(days => every_days);
  if until_at > now() then
    return jsonb_build_object('boostUntil', until_at, 'nextAt', next_at);
  end if;
  if next_at > now() then
    raise exception 'failed-precondition' using detail = 'You can boost once a week.', hint = 'boost-used:' || (extract(epoch from next_at) * 1000)::bigint;
  end if;
  update public.profiles set boost_until = now() + make_interval(hours => hours) where id = uid;
  update public.accounts set last_boost_at = now() where id = uid;
  return jsonb_build_object('boostUntil', now() + make_interval(hours => hours), 'nextAt', now() + make_interval(days => every_days));
end $$;

/**
 * Discover candidates: visible people strong in what I want to learn (or in
 * `learn`), plus, without a learn filter, people who want to learn what I'm
 * strong in. Leaves out blocks both ways, people skipped in the last 30 days,
 * anyone I already asked and anyone I'm matched with. Ranking happens in the
 * api function.
 */
create function public.discover_candidates(me uuid, learn text, my_strong text[], my_weak text[], max_rows integer)
returns table (
  id uuid, first_name text, age integer, school_type text, school text, programme text, level text,
  bio text, strong text[], weak text[], tags text[], photos text[], paused boolean,
  boost_until timestamptz, cell text
)
language sql stable security definer set search_path = ''
as $$
  with pool as (
    (select p.id from public.profiles p
      where p.visible and p.strong_keys && (case when learn is null then my_weak else array[learn] end)
      limit max_rows)
    union
    (select p.id from public.profiles p
      where learn is null and p.visible and p.weak_keys && my_strong
      limit max_rows)
  )
  select p.id, p.first_name, p.age, p.school_type, p.school, p.programme, p.level, p.bio,
    p.strong, p.weak, p.tags, p.photos, p.paused, p.boost_until, l.cell
  from pool
  join public.profiles p on p.id = pool.id
  join public.accounts a on a.id = p.id and a.status = 'active'
  left join public.locations l on l.id = p.id
  where p.id <> me
    and not exists (select 1 from public.blocks b
      where (b.blocker = me and b.blocked = p.id) or (b.blocker = p.id and b.blocked = me))
    and not exists (select 1 from public.skips s
      where s.skipper = me and s.skipped = p.id and s.at > now() - interval '30 days')
    and not exists (select 1 from public.requests r where r.id = me::text || '_' || p.id::text)
    and not exists (select 1 from public.matches m where m.id = public.pair_id(me, p.id))
$$;

/**
 * Suspends an account (third upheld report): hidden, chats closed, pending
 * requests dropped. The api function also bans the sign-in account.
 */
create function public.suspend_account(uid uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  update public.accounts set status = 'suspended', suspended_at = now() where id = uid;
  update public.profiles set visible = false, paused = true where id = uid;
  update public.matches set status = 'closed', closed_at = now()
    where uid in (member_a, member_b) and status = 'active';
  update public.requests set status = 'declined', answered_at = now()
    where from_uid = uid and status = 'pending';
end $$;

-- Functions are executable by everyone by default. The app gets only its own;
-- the rest are for the service role (the api Edge Function).
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function
  public.pair_id(uuid, uuid),
  public.valid_settings(jsonb),
  public.matched_with(uuid),
  public.member_of(text),
  public.require_uid(),
  public.skip_person(uuid),
  public.block_person(uuid),
  public.unblock_person(uuid),
  public.report_person(uuid, text, text, boolean),
  public.mark_read(text),
  public.set_push_setting(boolean),
  public.pending_request_count()
to authenticated;
grant execute on all functions in schema public to service_role;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;
