# Database

Postgres with versioned migrations in `supabase/migrations` and pgTAP tests in `supabase/tests`.
The web app talks to it only through the ports in `src/application` (`AuthGateway`,
`AccountGateway`, `CharacterRepository`, `CampaignAccess`, `DiceGateway`); the Supabase adapters live in `src/infrastructure/supabase`.

## What depends on Supabase

- `auth.users`: the identity table. `public.profiles.id` references it with `on delete cascade`,
  and the trigger `on_auth_user_created` creates the profile when a row is inserted.
- `auth.uid()`: returns the id of the caller from the request JWT. Every row level security
  policy and `public.delete_own_account()` use it.
- Roles `anon` and `authenticated`: the grants and the policies are written against them. Anonymous
  visitors have no access to `profiles` and cannot run `delete_own_account()`.
- Supabase Auth (GoTrue) for sign-up, sign-in, email confirmation and Google OAuth, and PostgREST
  for the table and function calls made from the browser.

## Campaigns

- `public.campaigns` and `public.campaign_members` (role `gm` or `player`). A trigger makes the
  creator the `gm` member in the same transaction. Clients have no insert, update or delete on
  `campaign_members` at all: nobody is added to a campaign without a flow that asks them first.
- Policies read membership through `public.my_campaign_ids()` (a set, so Postgres evaluates it once
  instead of once per row). `public.is_campaign_member(c)` and `public.is_campaign_gm(c)` are kept for
  the tables that will need a per-row check. All three are `security definer`, `stable`, with an empty
  `search_path`, and executable only by `authenticated`.
- `public.export_campaigns()` gives the caller their campaigns with their own role, the number of
  members and whether they own it: no ids of other people.
- Clients cannot set `owner_id` or `created_at` and can change only the title. At most 20 campaigns
  per person, enforced by a trigger that takes an advisory lock per owner.
- `public.ensure_sandbox(p_profile_id)` creates the person's one `sandbox` campaign, "Mesa de
  pruebas", or returns the one they have. It takes an advisory lock per person and a unique partial
  index on `(owner_id) where kind = 'sandbox'` backs it, so concurrent calls give one sandbox. Clients
  cannot insert `kind = 'sandbox'` by hand. Deleting an account deletes its campaigns and memberships.

## Rolls

- `public.rolls` holds every roll: who made it, the notation, the purpose (at most 80 characters),
  the outcome (`jsonb`), the total, the verdict, a 32 bit animation seed, the visibility and the
  request key. `unique (campaign_id, request_key)` makes a retry return the same row.
- Nobody writes to it from the browser: `authenticated` has `select` only. The `roll` Edge Function
  (see `docs/functions.md`) inserts with the service role. Members of the campaign read the rolls
  through `public.my_campaign_ids()`.
- The trigger `rolls_immutable` refuses every `update`, for every role, the service role included.
  A later task that must reveal a hidden roll adds an explicit whitelist to it.
- The trigger `rolls_check_insert` runs on every insert, service role included, under an advisory
  lock per person and per campaign: the author must be a member, at most 60 rolls a minute and 2 000 a day
  per person (error `53400`) and 50 000 per campaign (error `54000`). It also sets `created_at` to
  `now()`, so a client-supplied date is ignored.
- Rolls are deleted with their campaign or their author's account.
- `public.export_rolls()` returns the caller's own rolls as one `jsonb` array (no row limit of the API)
  for the export of their data.
- Known gap: there is no read port that lists a campaign's rolls (`listRecent(campaignId, limit)`).
  The table's log (`/mesa`) is local session state and holds only the rolls made in that session.
  A later task adds the port, backed by the `select` policy above, together with realtime.
- Known gap: a roll that is still animating when the person leaves `/mesa` is saved on the server
  but never reaches the log of that session; it appears again with the list above.
- Known gap: the roll cards do not show `visibility` or `source` yet; hidden rolls (C5) and the
  AI master (D) will need them.

## Running the tests

```sh
supabase db start
supabase test db
supabase stop --no-backup
```

## Replacing Supabase with plain Postgres

1. Create the roles the migrations grant to: `anon` and `authenticated` (`nologin`).
2. Create a minimal `auth` schema with a `users(id uuid primary key, email text)` table, owned by
   your own identity service, and an `auth.uid()` function that reads the user id from the
   transaction setting your API sets for each request, for example
   `nullif(current_setting('app.user_id', true), '')::uuid`.
3. Apply the migrations in order. Nothing else in them is specific to Supabase.
4. Write a new adapter for `AuthGateway` and `AccountGateway` in `src/infrastructure` and wire it in
   `src/bootstrap/container.ts`. The UI and the application layer do not change.
5. Run the pgTAP tests with `pg_prove` against that database. They simulate callers with
   `set local role` and `request.jwt.claims`; adapt that line if your `auth.uid()` reads another setting.
