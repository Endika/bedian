# Database

Postgres with versioned migrations in `supabase/migrations` and pgTAP tests in `supabase/tests`.
`20270914000000_schema.sql` is the whole database as it stood that day, in place of the 134 migrations that
built it; what comes later is a migration of its own. A database that ran the old ones keeps the last version
and forgets the rest with `supabase migration repair --status reverted`, which only touches the list of versions.
The web app talks to it only through the ports in `src/application` (`AuthGateway`,
`AccountGateway`, `CharacterRepository`, `CampaignAccess`, `DiceGateway`, `BoardGateway`); the Supabase adapters live in `src/infrastructure/supabase`.

## What depends on Supabase

- `auth.users`: the identity table. `public.profiles.id` references it with `on delete cascade`,
  and the trigger `on_auth_user_created` creates the profile when a row is inserted.
- `auth.uid()`: returns the id of the caller from the request JWT. Every row level security
  policy uses it.
- Roles `anon` and `authenticated`: the grants and the policies are written against them. Anonymous
  visitors have no access to `profiles`.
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
- `public.campaigns.distance_unit` (`'m'` by default, or `'ft'`) is the unit a table is shown and types distances in; the rules and the board keep feet. Only a `gm` changes it, through `public.set_campaign_settings`, whose last argument leaves it as it is when omitted.
- `public.campaigns.reply_length` (`'breve'` by default, `'normal'` or `'detallado'`) is how much the game master and the AI companions write each time they speak. Only a `gm` changes it, through `public.set_campaign_settings`, whose last argument leaves it as it is when omitted.
- `public.list_my_campaigns()` gives the caller their campaigns (id, title, kind, role, member count,
  creation date), the sandbox first and then the newest. A campaign is created with a plain insert of
  `(title, profile_id, kind = 'campaign')`: the trigger makes the creator its gm.
- Clients cannot set `owner_id` or `created_at` and can change only the title. At most 20 campaigns
  per person, enforced by a trigger that takes an advisory lock per owner.
- `public.ensure_sandbox(p_profile_id)` creates the person's one `sandbox` campaign, "Mesa de
  pruebas", or returns the one they have. It takes an advisory lock per person and a unique partial
  index on `(owner_id) where kind = 'sandbox'` backs it, so concurrent calls give one sandbox. Clients
  cannot insert `kind = 'sandbox'` by hand. Deleting an account deletes its campaigns and memberships.

## Seats and invitations

- `public.campaign_seats (id, campaign_id, controller 'player'|'ai', user_id, character_id (legacy), position)`: at
  most 8 per campaign (trigger with an advisory lock, error `54000`), unique `(campaign_id, position)`,
  one seat per person per campaign, and an `ai` seat never has a person. A `player` seat without
  `user_id` is free. Members read the seats of their campaigns; nobody writes the table directly.
- `public.campaign_invites (token_hash, seat_id, created_by, expires_at, used_at)` keeps only the
  sha256 of the token. `authenticated` has no grant on it, so it cannot be read at all.
- Every change is a `security definer` function (empty `search_path`, executable only by
  `authenticated`). Role failures are `42501`; a wrong state (an `ai` seat, a taken seat) is `22023`.
  - `add_seat(p_campaign, p_controller) returns uuid` and `remove_seat(p_seat)`: gm only.
  - `add_ai_companion(p_campaign, p_character, p_schema_version, p_data) returns uuid`: gm only. Creates a
    character owned by the gm and puts it in a free `ai` seat (or a new one), at most 3 per campaign (`54000`).
  - `create_invite(p_seat) returns text`: gm only, on a free `player` seat. Deletes the seat's earlier
    open invitations and returns a 32 byte token, base64url without padding, valid for 7 days.
  - `accept_invite(p_token) returns uuid` (the campaign id) locks the seat and then the invitation, the
    same order as the gm's functions, and does everything in one transaction. Every failure (unknown, used or expired token, taken seat, a gm
    accepting into their own table, a person who already sits there) is the same error
    `22023 invalid invitation`, so nothing can be enumerated. A signed-out caller gets `42501`.
  - `leave_seat(p_seat)` (the person in it) and `release_seat(p_seat)` (gm): free a `player` seat and
    take the person out of `campaign_members` unless they are a gm. `release_seat` also drops the
    open invitations; `remove_seat` removes the person the same way.
  - `delete_campaign(p_campaign)` (only the person who made the table, `42501` otherwise) deletes it and
    everything that hangs from it by `on delete cascade`, for everyone. It leaves the images alone: a
    sweep of the unused ones takes them later.
  - `leave_campaign(p_campaign)` (a member who is a `player`, `42501` otherwise: the gm deletes instead)
    frees their seat through `leave_seat` and ends their membership. Their characters stay theirs. They
    come back only with a new invitation.
  - `drop_seat_member`, which every one of those paths ends in, also sets `owner_id` to null on the
    tokens the person had on the boards of that table: they stay there and the gm moves them.
- `list_seats(p_campaign) returns table (id, controller, position, user_id, display_name,
  characters, is_me)`, ordered by position, members only (`42501` otherwise). `characters` is a
  `jsonb` array of `{id, name, principal}`, the principal first. Members cannot read each other's
  `profiles` or `characters`, so this is the one place a table sees who sits where: the
  `display_name` (null for a free or `ai` seat), never an email, and only the `name` of each
  character (null when it is not text), not the rest of the sheet.
- A seat whose person deletes their account keeps its place (`user_id` set to null, cast cleared);
  the membership goes with the account as before.
- `public.export_seats()` returns the caller's own seats (campaign id, controller, position and the
  `{id, principal}` of the characters cast in them) for the export of their data, next to
  `export_campaigns()`.

## Casting

- `public.seat_characters (seat_id, character_id, principal, created_at)`: the characters that play
  each seat (the main one, a spare, a pet, a mount...). Primary key `(seat_id, character_id)`; a
  partial unique index allows one `principal` per seat. Members read the assignments of their
  campaigns; nobody writes the table directly. Deleting a seat or a sheet deletes the assignment, and
  a trigger deletes a seat's assignments when its person goes (they leave, are released, or delete
  their account): the sheet stays its owner's, only the assignment disappears.
- Only the gm of the table casts, through `security definer` functions (`42501` for anyone else):
  - `assign_seat_character(p_seat, p_character)`: a sheet of the person in the seat (the gm's own for an
    `ai` seat) of the campaign's profile (`22023` for another profile or a sheet already cast in
    another seat of the table). The first one cast is the principal; casting one again does nothing.
  - `unassign_seat_character(p_seat, p_character)`: if the principal goes, the one cast longest takes over.
  - `set_principal_character(p_seat, p_character)`: `22023` if the sheet is not cast in that seat.
  - `list_castable_characters(p_campaign) returns table (seat_id, character_id, character_name)`: the
    names of the sheets each seat may be cast with, for the gm only. It is how the gm learns the names of
    other people's sheets without any read policy on `characters`.
- The person in a seat no longer picks their character; `set_seat_character` is gone. The column
  `campaign_seats.character_id` is still there, unread and unwritten, until a later migration drops it
  (the web deployed before this one still selects it); the migration turned each existing choice into
  the principal of its seat. `list_seats` and `export_seats` keep answering `character_id` (and
  `character_name`) with the principal's for that older web. `add_ai_companion` casts its character as
  the principal of an AI seat, and a free AI seat is one with nobody cast.

## Rolls

- `public.rolls` holds every roll: who made it, the notation, the purpose (at most 80 characters),
  the outcome (`jsonb`), the total, the verdict, a 32 bit animation seed, the visibility and the
  request key. `unique (campaign_id, request_key)` makes a retry return the same row.
- Nobody writes to it from the browser: `authenticated` has `select` only. The `roll` Edge Function
  (see `docs/functions.md`) inserts with the service role. Members of the campaign read the rolls
  through `public.my_campaign_ids()`.
- The trigger `rolls_immutable` refuses every `update`, for every role, the service role included,
  with one exception (see Hidden rolls): the reveal of a sealed `gm` roll.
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
- Known gap: the roll cards do not show `source` yet; the AI master (D) will need it.

### Hidden rolls

- `visibility` is `public`, `gm` or `self`. A hidden roll is born sealed: `commitment` is a 64 hex
  character hash and `outcome`, `total`, `success` and `salt` are null. A check (`rolls_shape_check`)
  allows only two shapes for a hidden row (sealed, or revealed with result and salt together) and one
  for a public row (result, no commitment, no salt). The hash is defined in `docs/functions.md`.
- `public.roll_secrets (roll_id, outcome, outcome_text, total, success, salt, created_at)` holds the result and the
  32 byte salt of every hidden roll, deleted with its roll. RLS: `authenticated` has `select` only,
  and a row is readable by a gm of the campaign if the roll is a `gm` roll, and by the person who made
  it if it is a `self` roll. Nobody else reads it, anonymous least; nobody writes it from the client.
  A demoted gm stops reading gm secrets at once, because the policy asks for the role now.
- Writes go through two functions that only `service_role` can run: `insert_hidden_roll(roll, secret)`
  stores both rows or none, and `reveal_roll(roll_id, user_id)` copies the secret into the public row.
  Every check below holds for the service role too, which is what the AI gm will write with.
- A secret is accepted only for a sealed hidden roll and only if `sha256` of its canonical preimage,
  built in SQL (`roll_commitment`, length-prefixed fields) from the roll id, the notation, `outcome_text`
  and the salt, equals the roll's `commitment`. So the only result a roll can ever have is the one it
  committed to. Checks tie `outcome_text` to `outcome` and `total`/`success` to the outcome. A secret
  cannot be updated or deleted on its own (it goes with its roll), and `delete` and `truncate` on the
  table are revoked from every role; `truncate` of either table also fails in a trigger.
- `rolls_immutable` admits exactly one transition: a sealed `gm` row whose `outcome`, `total`,
  `success` and `salt` become what `roll_secrets` holds, with every other column equal. A hidden row that
  already has its result admits only the identical write (a no-op); a public row admits no update. A
  `self` row is never revealed. Anything else is `42501`.
- A roll cannot be deleted on its own, only as the cascade of its campaign or its author's account
  (the trigger checks that the parent is gone).
- `rolls_check_insert` also refuses a `gm` roll from someone who is not a gm of the campaign.
- `public.export_roll_secrets()` returns the secrets of the rolls the caller made (never those of
  someone else's gm roll) for the export of their data, together with `export_rolls()`. A demoted gm
  still gets the secrets of their own rolls: it is their data.
- Known gap: on `/mesa` the person is always a gm (it is their sandbox); reading the role of a shared
  table, and the log of other people's rolls, come with the campaign screens and realtime.

## The record of the game

- `public.game_events` is the append-only record of a table (F1): `(campaign_id, seq)` is the key and
  `seq` grows by one per campaign with no gaps (`public.game_event_counters`, taken under an advisory lock).
  Each row has an `actor_kind` (`person`, `ai_gm` or `companion`, with `actor_user_id` or `actor_seat_id`),
  a `kind`, a `visibility` (`all`, `gm`, or `person` with an `audience_user_id`), a `body` and an optional
  `request_key` (`unique (campaign_id, request_key)`, so a retry gives back the first event, and only to
  the same actor and kind: anyone else gets `42501`). The key is the server's: `authenticated` cannot
  read that column. A reveal has no key; one `roll_revealed` per roll is kept by a unique index.
- The kinds today are `message` (`{style: action|speech|ooc, text, token_id?}`; the optional `token_id` names the token that speaks, and `append_game_event` accepts it only for a `party` token of the campaign's boards that the person owns, or any party token for the gm: otherwise `42501`), `narration`, `roll`,
  `roll_revealed` and `speech` (`{token_id, name 1..80, text 1..400}`, the block of speech of the AI
  game master, of a companion or of an approved proposal), the three of a combat (see "The combat of a table") `session` (`{step: start|end, number}`, see "The sessions of a campaign") `gm_mode` (`{mode: ia|copiloto|humano}`, see "Who runs the table") and `rest` (`{what: long|short|spent, day, who: [{name, hp?, exhaustion?: {from, to}, wakes?: true, die?}], interrupted?: true}`, see "The day of the game").
  `public.game_event_body_ok` checks the body of each kind in a table constraint; a new
  kind comes with its own migration.
- Nobody writes from the browser: `authenticated` has `select` on the columns but `request_key`. The Edge Function calls
  `public.append_game_event` with the service role, which checks the actor and the addressee are members,
  allows 30 messages a minute and 1 000 a day per person (`53400`, `BD002`) and 200 000 events per
  campaign (`54000`).
- The trigger `game_events_append_only` refuses every update, truncate and direct delete, the service
  role included; a row goes only once its campaign, its author's account or its addressee's account no longer exists.
- A member reads what is for everyone, what they wrote, what is addressed to them and, if they run the
  table, what is for the gms. `public.export_game_events()` gives the caller their own and the ones
  addressed to them for the export of their data.
- Each new event is a notice (`table_notices`, kind `events`, trigger `table_notice_events`): it says that
  the record grew and nothing of what it holds, so every screen reads the new lines at once and the
  speech bubbles over the tokens come with them.
- Rolls and the companions' chronicle are not migrated: they keep being read from their own tables, and
  only new events land here.

## The sessions of a campaign

A session is a stretch of play the game master opens and closes (F7). Playing outside one is as normal as
ever: events keep being written and belong to none.

- `public.game_sessions (id, campaign_id, number, started_at, ended_at, from_seq, to_seq, summary,
  summary_gm, summary_state)`. `number` counts from 1 in each campaign (`unique (campaign_id, number)`).
  `from_seq` is the number of the line of the record that starts the session and `to_seq` the one that ends
  it (both lines included), null while it is open. `summary_state` is `none` (open), `pending` (closed, no
  summary yet), `ready` or `failed`; a summary has at most 8 000 characters. A partial unique index on
  `(campaign_id) where ended_at is null` allows one open session per campaign, whatever calls at once.
  Deleting the campaign, or the account that owns it, deletes its sessions by `on delete cascade`.
- Two summaries, never one made from the other: `summary` is for the group, `summary_gm` for the game master
  (it may hold secrets). Members read the sessions and `summary`, through a column grant and the policy
  `game_sessions_select_member`. **`summary_gm` has no grant at all:** no `select`, `select *`, join, row
  conversion or API call from the browser returns it, not even for the game master or for an owner who plays at
  their own table (`select *` fails with `42501`: name the columns). Nobody writes the table from the browser;
  the server, with the service role, will write the summaries.
- `session_start(p_campaign)` and `session_end(p_campaign)` are for the signed-in game master of the table
  (`campaign_members.role = 'gm'`: the person who made it, also when the AI runs the table); anyone else, anonymous
  callers and the service role (which has no person) get `42501`. Both take the advisory lock of the record, the
  one `append_game_event` takes, so two calls at once give one result, and answer `{changed, session}` with the session as
  a `jsonb` that never has `summary_gm`.
  - `session_start` with one open answers it with `changed = false` and writes nothing. Otherwise it writes the
    line `session` `{step: 'start', number}` (for everyone, by the game master) and the row with the number
    after the highest one and `from_seq` that line's.
  - `session_end` with none open answers `{changed: false, session: null}` and changes nothing. Otherwise it writes
    the line `{step: 'end', number}`, sets `ended_at`, `to_seq` and `summary_state = 'pending'`. A combat that is on is
    left as it is.
  - Each change is a notice (`table_notices`, kind `sessions`, trigger `table_notice_sessions`). The table is not
    published.
- The summaries of a closed session. `summary_state` also has `empty`: nothing was
  said, so no model was asked and both texts stay null. The table gains `summary_error` (why the last try failed: `out_of_budget`,
  `unavailable`, `timeout`, `invalid_reply`, `not_configured` or `too_long`; only while `failed`), `summary_by_hand` (a person wrote
  it: the model never writes over it) and the lease of the work, `summary_lease_id` and `summary_lease_until`. The lease columns
  have no grant, like `summary_gm`; `summary_error` and `summary_by_hand` do, and `game_session_json` (so the export too) carries
  them, never the lease.
  - The server (service role only) works with four functions. `claim_session_summary(campaign, number, lease_seconds, retry)` locks
    the row and answers `{status}`: `claimed` (with `lease_id`, `from_seq`, `to_seq`; the state becomes `pending`), `busy` (a lease that
    has not run out is held, so two calls at once give one claim), `by_hand`, `settled` (written or empty, or failed and `retry`
    is false: a failed summary is tried again only when someone asks), `open` or `missing`. A `pending` one whose lease ran out is
    claimed again. `session_summary_lines(campaign, from, to, reader)` gives the lines of the stretch: for `group` only the lines with
    visibility `all`, for `gm` every one, each with `author` (the name of the principal character of the seat, never the name of an
    account, null when there is none) and `author_runs_table`. `finish_session_summary(…, lease, summary, summary_gm)` stores both
    texts (both null: `empty`, otherwise `ready`) and `fail_session_summary(…, lease, error)` records the reason; both answer the new
    state, or null when the lease is not the one held or the session is by hand.
  - `session_summary_edit(campaign, number, summary, summary_gm)` is for the signed-in game master: it writes both texts whole
    (trimmed; a blank one is none; at least one says something; 8 000 characters at most) in a closed session, at any time, and from
    then on the session is by hand: the lease is dropped, so what the server finishes later goes nowhere, and it is never claimed again.
    Players never write.
- At a table the AI runs, a session in which the record has not grown for four hours is over.
  It is closed when somebody comes back, as of its last line and by the AI: by `session_resume`, before it opens the next one for
  whoever writes, or by `session_close_idle(p_campaign)`, which the web calls when whoever runs the table opens it. The latter also
  answers the last closed session while nobody has asked for its summaries, and the web asks for them then. There is no scheduled job.
- `game_session_gm_summary(p_campaign, p_number)` gives `summary_gm` of one session to the game master, who must
  ask for it by name; anyone else gets `42501`.
- `export_game_sessions()` gives the sessions of the tables the caller runs, with both summaries, for the export of
  their data. A player gets `[]`: what a session says of them is in the lines of the record they already export
  (`export_game_events` carries the lines `session` the game master wrote). The export of the account calls it through `GameLogGateway.exportSessions` and puts the answer in `gameSessions`; if it fails, no file is downloaded.
- The web reads the sessions through `SessionGateway` (`list` by the granted columns, which include the summary of the group, its
  state, why it failed and whether it is by hand; `start` and `end` by the two functions; `summarise` through the `summarise-session`
  action of `gm`; `gmSummary` and `editSummary` by `game_session_gm_summary` and `session_summary_edit`) and reads them again on the
  notice `sessions`. A server that lacks the new columns reads as «not ready» and the control stays hidden. The header of the table says which session is on for everyone and
  gives the game master the button to start it or close it (closing asks first, and then asks the server once for the summaries).
  Below it the game master sees the summaries of the last closed session: that they are being written, why they failed with
  «Intentarlo de nuevo» (not offered when the session is `too_long`), that nothing was said, and «Leer y corregir» (both texts, the
  one for the game master loaded by name; saving writes them by hand). The chat shows the lines `session` as separators:
  «Sesión 3 · 19 de diciembre» and «Fin de la sesión 3», with the date in the zone of the reader.
- What the table says of the sessions before, for everyone (`sessionRecap.ts`, `SessionsPanel`, `useSessionRecap`). A button
  «Sesiones» in the row of the session control (only once a session has closed) opens a sheet over the table with
  the closed sessions, the newest first, each with its summary **for the group** when that is `ready` and «Sin resumen.»
  otherwise: the failure states, their reasons and the summary for the game master never reach a player, and the game master
  reads and corrects theirs in the control as before. On opening the table the sheet opens by itself once, as «En la última
  sesión…», with the summary of the session that closed last, when that one is ready and this browser has not dismissed it
  (`localStorage` key `bedian:session-recap:<campaign>` holds the number of the last recap dismissed; a browser that keeps nothing shows it
  again). It is decided on the first reading of the sessions: while the summary of the last one is still `pending` and none is open it waits for it, and a session that closes while the table is open never opens
  it. It is a fixed sheet, so it takes no room in the page when closed or open; it takes the focus on its heading, Escape
  or its buttons close it and the focus goes back to its button.
- The line `session` is a new kind: the reader of the web skips the kinds it does not know, and the model reads
  only message, narration, speech and roll lines, so nothing deployed changes.

## Who runs the table

Changing the mode of the game master (`ia`, `copiloto`, `humano`) leaves a line in the record: `public.set_campaign_settings` writes a
`gm_mode` line `{mode}` with `append_game_event`, in the same transaction as the update, for everyone and by the person who changed it, when the
mode that is saved is not the one the table had. Saving the other settings with the same mode writes nothing, and a table that never changes it has no line
(it is run by the AI from the start). The function takes the lock of the record first, the one `append_game_event` and the sessions take, so a change and
`session_start` at once cannot hold each other up (the row of the campaign is locked after the record, never before). The chat shows the line as a
separator («A partir de aquí dirige la IA», «A partir de aquí dirige quien hace de máster», with «, con la IA de copiloto» in that mode); the model and the summaries
do not read it.

## The day of the game

`public.campaign_days (campaign_id, day)` is the clock of a table: one number, from 1, with no hours, that the game master moves by
ending the day with a long rest. A campaign with no row is at day 1. `public.character_wear (character_id, spent_hit_dice)` holds what a
character has spent that its sheet does not (the reader of the sheet rejects keys it does not know, and its owner may write
`data`): for now the hit dice, by the number of sides of the die, which a short rest lets a character spend and a long rest gives back. Neither table has
a grant or a policy for the browser: the function `rest` reads them for each person (see there). Both go with their campaign or character.

- `rest_apply(campaign, request_key, day, boards, sheets, wear, event)` is for `service_role` alone and does a long rest all or
  nothing, under the locks of the record and of the turn first, then the boards and then the sheets, each by id. It answers
  `{applied, day}` or `{applied: false, reason}` and writes nothing for `replayed` (the key is in the record), `combat_running`,
  `day_moved` (the day is not `day`) or `stale` (the boards are not exactly those of the campaign at the versions given, or a
  sheet is gone or its `updated_at` is not the one given). `boards` is `[{id, version, tokens}]` with the changes of the tokens
  as `combat_write_tokens` takes them (it moves each board that changed by one); `sheets` is `[{character_id, updated_at, current?,
  temporary?}]` and only the numbers given are written, only for a character with a token on a board of the campaign (`P0002`
  otherwise); `wear` is `[{character_id, spent_hit_dice}]`; `event` is the line, kind `rest`, whose key is the key of the rest. Then the
  day moves to the next one.
- The line `rest` is for everyone and says only what the group is shown: the name it knows each character by, the hit points
  gained, the exhaustion before and after, and who woke from being stable. It is a new kind: the reader of the web skips the kinds it
  does not know. `game_event_rested_ok` checks each person.
- The notice `days` (trigger on `campaign_days`) says only that the day changed or that a short rest opened, closed or
  spent a die; whoever hears it asks `rest/view` and reads again the sheet it has open.

### Short rests and hit dice

A short rest does not move the day. `campaign_days.short_rest` (`uuid[]`, empty when closed) is the window: the characters that may
spend hit dice. It is closed by whatever ends the rest: a trigger when the day changes, a trigger when a combat is inserted, and
the next short rest (which sets it again, or to nothing when it was interrupted).

- `rest_short(campaign, request_key, day, window, event)` (`service_role` alone) opens the window with the characters in `window`
  (a JSON list of ids, each with a token on a board of the campaign) and writes the line, kind `rest`, whose key is the key of
  the rest. It answers `{applied, reason?}` and writes nothing for `replayed`, `combat_running` or `day_moved`.
- `rest_spend(campaign, request_key, character, sides, limit, heal, max, event)` (`service_role` alone) spends one hit die of
  `sides` sides for a character in the window, under the lock of the turn, so that two people spending at once both count: the
  hit points go up by `heal` without passing `max` (they are added to what the sheet holds when the lock is taken), the die is
  counted in `character_wear` and never past `limit`, and the line (kind `rest`, what `spent`) is written with the hit points that
  were really gained. It answers `{spent, healed?, reason?}`: `replayed` (the key is in the record), `closed` (the character is not
  in the window) or `unfit` (no die of that size left, or no hit points); it writes nothing then.
- The line `rest` is `long`, `short` or `spent` (one person, with the `die` it spent); `interrupted` marks a rest that was stopped.
- `export_character_wear()` gives a person what their characters have spent, `[{character_id, spent_hit_dice}]`, for the export
  of their data; the account export calls it through `GameLogGateway.exportWear` and puts the answer in `characterWear` (no file is downloaded if it fails). Deleting a character or an account takes `character_wear` with it.

### Nights without sleep

A table may ask a Constitution save for each night closed without a long rest (`campaign_days.sleep_saves`, off by default and independent
from `campaign_days.needs`). `character_wear.sleepless_nights` counts the nights in a row each character has gone without a long
rest; a long rest sets it back to 0. The server rolls the save and writes the count with the rest.

- `rest_sleep(campaign, on)` (`service_role` alone) turns the saves on, which starts every count of the characters at the table at 0, or off,
  which clears them; asking for what it is changes nothing. It answers `{on}`.
- `rest_apply` keeps its signature. The wear may also say `sleepless_nights`; one that does, for a table that does not ask the save, was read
  before the game master turned it off, and is `stale`.
- The line of a rest may say `sleep_save: {total, dc}` of each person.
- `export_character_wear()` also gives `sleepless_nights`.

## The turn of the table

Outside combat a round goes: the players say what they do, the game master answers, each AI
companion acts once in the order of its seat, and the table is back with the players. Its state is
`public.turn_states`, one row for each campaign made the first time it is used.

- Columns: `round`, `phase` (`players`, `gm`, `companions`), `gm_step` (`ai`, `review`, `person`; set
  exactly when the phase is `gm`), `proposal_id`, `opened_by`, `opened_seq`, `answering_upto` (the
  last event the game master's step covers, fixed when it is claimed), `answered_seq`,
  `companion_after` (the `campaign_seats.position` of the last companion that acted; null is none),
  `acting_seat_id`, `attempts`, `retry_at`, `last_error` (`unavailable`, `timeout`, `invalid_reply`,
  `out_of_budget`, `no_board`, `not_configured`), `busy_until` and `lease_id`.
- A member reads the row, minus `lease_id`, `proposal_id` and `answering_upto`. Nobody writes it from
  the browser. Each change is a notice (`table_notices`, kind `turn`, trigger `table_notice_turn`).
- The companions are the seats with `controller = 'ai'` that have a row in `seat_characters`, taken in
  `position` order.
- Every function is `security definer` with an empty search path and takes the advisory lock of the
  record (`game_events:campaign:<id>`) before the row of `turn_states`, always in that order
  (`turn_state_lock`). A step is done in its own request, so a long call of the AI never holds a lock.
- `turn_open(campaign, user, seq)` opens a round when the table is with the players and says whether
  it did. What is said once the step of the game master is claimed is picked up by `turn_settle`
  when the companions finish, which opens the next round or gives the table back to the players. Only
  an `action` or `speech` message starts a round, and the game master's own does only with the AI as game
  master (`turn_opens_round`). The first step is `ai` for the modes `ia` and `copiloto` and `person` for `humano`.
- `claim_turn_step(campaign, lease_seconds)` gives the server a lease on the next step, or null: a
  second claim, a step waiting for a retry, a person's step and a table with the players all give
  null. A lease that ran out counts as a failed `timeout` attempt.
- `finish_turn_step(campaign, lease, events, proposal)` appends the events through `append_game_event`
  (same numbering, same checks) and moves the round on in the same transaction. The events must be
  of the step: `ai_gm` events in the game master's step, only the acting seat's `companion` events
  in a companion's, and kinds `narration`, `speech` or `roll`. With a proposal (the copilot) it brings
  no events and the round waits in `review`. `fail_turn_step(campaign, lease, error, retryable)`
  records a failure. Both do nothing with a lease that is not the one held. Only the service role runs these three.
- Retries: three attempts for a step, 10 s and then 30 s apart. `out_of_budget`, `no_board` and
  `not_configured` are never retried. When the game master's attempts run out the table goes back to
  the players with `last_error` and `answered_seq` unmoved; a companion's are skipped and the round goes on.
- `doing`, `step` and `max_steps` say what the AI game master is busy with (a few fixed words that give nothing of the scene away),
  written by `turn_progress` under the lease before each step and forgotten when another lease is taken. When it gives up on an answer,
  `turn_tell_lost` leaves a `gm_lost` line for everybody, `{reason, doing?}`; the model never reads it.
- `end_gm_answer(campaign, round)` (a game master only) ends a `person` step of that round and
  `retry_turn(campaign)` (any member) reopens a round that failed.
- `approve_gm_proposal` and `discard_gm_proposal` take the lock of the record first and move the round
  when it waits for that very proposal (`proposal_id`, `gm`, `review`): an approval hands it to the
  companions, answered up to what the proposal covered, and a discard leaves the answer to the game master in
  person (`person`). With no row of turns, or a round on another proposal or step, no turn changes
  and no row is made. Approving also appends to the record, as the gm who approves (a `person` actor,
  visibility `all`), one `narration` event (`{text}`) for each narration block that stays and one `speech`
  event (`{token_id, name, text}`) for each speech block, in the order of the blocks. The name is the one
  the proposal keeps for the token (`gm_proposals.names`), or `alguien`, cut to 80 characters; a paragraph
  the gm removed is not among the blocks, so it is not recorded; a speech whose speaker is not a token id (a UUID) is kept in the proposal but left out of the record. The record is the
  only place the narrations go.
- The trigger `turn_open_on_action` (after insert on `game_events`) opens the round: for each line written by a
  `person` it asks `turn_opens_round` and, if the line starts a round, calls `turn_open` with the author and
  the `seq` of the line. It runs inside the transaction of `append_game_event`, under the lock that function
  already holds, and nobody runs it by hand. Lines of the AI game master and of a companion never open one,
  whatever they say. A table that is not with the players takes the line as part of the round under way
  (see `turn_open`).

## The combat of a table

A table has at most one combat, from the moment the game master starts it until it ends; then it and its order
are deleted. Nothing in it is read or written from the browser: `public.combats` and `public.combatants` have row level
security with no policy and no grant for `anon` or `authenticated`, and the server (the service role) reaches them
only through the functions below. They take the advisory lock of the record (`game_events:campaign:<id>`) and the row
of `turn_states` first, as the functions of the turn do, then the combat. What a person sees of a combat
comes later, through a function of its own. The rules (how far a turn lets a token go, what an attack does) are the
server's: the database keeps the order and counts what is spent.

- `combats`: one row for each campaign (unique index), on a `board_id` that must be the active board when it starts;
  `round` (from 1), `turn_position` (the slot whose turn it is; a group of identical creatures shares a slot),
  `turn_done` (the step of the AI for this turn is over and the turn only waits to be passed on), `version` (moves with
  every update, and with the explicit bump the functions do after changing the order or what is spent), `started_by`
  (null if the AI started it) and `created_at`. Each insert, update and delete is a notice (`table_notices`, kind
  `combat`, trigger `table_notice_combat`). Deleting the combat, whatever does it (`combat_finish`, or its board or
  campaign going), leaves `turn_states.combat_id` null and gives the table back to the players (trigger
  `combats_released`), unless a step holds the lease: that step's own finish does it.
- `combatants`: primary key `(combat_id, token_id)`, a token that leaves the board leaves the order. `position`,
  `initiative`, `initiative_bonus` (to break ties), `surprised`, `controller` (`gm`, `player` or `companion`, with a
  `seat_id` exactly when it is a companion; a seat that goes takes its combatant with it) and what it has spent of its
  turn: `moved_feet`, `dashes`, `action_used`, `bonus_used`, `attacks_made`, `disengaged`, `dodging`, `reaction_used`.
  Two more are not renewed with the turn: `hold_reaction` (the switch of whoever plays the creature, who keeps its reaction
  for something else and so makes no opportunity attack; it is changed at any time, `combat_hold_reaction(combat, token, hold)`)
  and `fell_round` (the round in which it fell in its own turn: its first death saving throw is at the start of its next turn,
  not at the end of this one).
- `turn_states.combat_id` says which combat the table is in. A member may read it (it says nothing secret). In a combat the
  three phases are reused: a slot of the game master is `gm` (`person` at a `humano` table, `ai` at the others), a companion's
  is `companions` with `acting_seat_id`, a player's is `players`. Every turn is a new `round` of `turn_states`.
- `combat_begin(campaign, board, combatants, events, started_by, id)` starts it, under `id` if the server gives one (the lines that open a combat name it) and under one of its own if not. `combatants` is the order:
  `[{token_id, position, initiative, initiative_bonus?, surprised?, controller, seat_id?}]`. Refused with `55000`
  `combat_running` if there is one, and `22023` `not_active_board` if the board is not the active one. If no step holds
  the lease the first turn begins at once (`combat_enter_turn`); if one does, it begins when that step is over.
- `combat_join(combat, round, position, combatants, events)` replaces the order with the whole new one; the slot whose turn it
  is keeps it wherever the new order puts it (or the next slot, if all of it is gone) and what the others spent is kept.
  The turn is entered again (`turn_done` false, the lease let go) only when none of the creatures that held it is left in the
  order: renumbering the slots, which is what a creature joining ahead of the turn does, changes nothing about the turn in hand.
- `combat_apply(combat, round, position, request_key, board, board_version, tokens, sheets, spent, events)` applies one
  action in one transaction: `tokens` `[{id, hp_current?, conditions?, exhaustion?, death_successes?, death_failures?,
  stable?}]`, `sheets` `[{character_id, current?, temporary?}]` (the hit points the sheet keeps, of characters on the board),
  `spent` (adds `moved_feet`, `dashes` and `attacks_made`, sets to true the five booleans) and `events`. The board
  version moves by one when `tokens` or `spent` is not empty, so what a turn spends is seen by the next request's version check. The key is the one
  of the first event; asking again with it changes nothing and says `replayed`. It also says `turn_moved` (the turn is not the
  one the caller saw) and `stale` (the board is not at `board_version`), applying nothing in either case. At least one
  event is required, since it carries the key. The writing of `tokens` and `sheets` is shared with `board_apply_effects`
  (`combat_write_tokens(board, tokens)` and `combat_write_sheets(board, sheets)`, internal: revoked from everyone).
  `hp_current` is ignored for the token of a character, whose hit points are only those of its sheet: what changes them
  goes in `sheets`.
- `board_move_attacked(board, token, x, y, version, explored, seen, combat, round, position, feet, request_key, tokens, sheets,
  spent, events, fell, marks, snapshot, secret, schema_version)` is a move in the turn of a combat together with the opportunity attacks it provokes, in one transaction:
  it takes the combat first (`combat_lock`: the record and the turn of the campaign, then the combat), then runs
  `board_apply_move` (the walk and its feet, which takes the board) and `combat_apply` (the damage, the reactions spent and the
  lines, under `request_key`, the key of the first line). It refuses, and writes nothing, with `40001` if the board is not at
  `version` or the key was used already, and `55000` if the turn has moved. `fell` sets `fell_round` of the walker to the round.
  With `marks` (default none) it keeps what the walk noticed through `board_keep_marks`, and with the three of `snapshot`, `secret` and
  `schema_version` it writes the map that holds the doors found through `board_apply_door`, after the attacks and in the same
  transaction, as `board_move_noticing` does; the server sends them for the cells really walked. `service_role` only. Says the
  version of the board.
- `board_apply_effects(campaign, board, board_version, request_key, tokens, sheets, events)` is the same write when there is no
  combat (the AI hurting, healing or putting a condition on a creature in a scene, or a creature rolling): tokens, sheets and lines in
  one transaction, `service_role` only. It says `{applied, reason?, board_version}` with `reason` `replayed` (the key of the
  first event is already in the record), `stale` (the board is not at `board_version`, or is not there any more) or `combat_running` (the caller must go
  through `combat_apply`, which checks the turn); it takes the table's `turn_state_lock`, so it cannot cross a `combat_begin`. The
  board version moves by one only when `tokens` is not empty. At least one event is required; `22023` for a board that is not the
  campaign's.
- `combat_advance(combat, round, position, next_round, next_position, events)` passes the turn, only from the turn the caller saw
  (`turn_moved` otherwise, so two calls in a row pass it once), to a later slot of this round or to any slot of the next one.
  What the new slot spent is renewed, `turn_done` goes back to false and the table goes to whoever owns the slot.
- `combat_finish(combat, events)` appends the last events and deletes the combat; it says whether there was one.
- `board_apply_move` has an overload with `(combat, round, position, feet)` that, in the same transaction as the move, checks
  the turn (`55000`, `the turn has moved`; `it is not the turn of that token`) and adds the feet to the combatant.
- `board_activate` and `board_apply_transfer` take the lock of the record and refuse with `55000` `combat_running` while
  a combat is on: a combat is the turn of the table, on its board.
- While a combat is on, `turn_opens_round` and `turn_open` open an answer of the game master only for what the owner of a token of the
  slot in turn says or does in character.
- The steps of the AI in a combat. `turn_states` keeps with the lease the combat it
  was claimed in and its kind (`step_combat_id`, `step_kind`: both null or both set; no foreign key, so they outlive the
  combat; the browser reads neither); `combat_enter_turn` lets them go with the lease. Outside a combat nothing changes: the
  claim has no `combat` key and the lease no combat.
  - `claim_turn_step` in a combat (`claim_combat_step`) says what it said plus `combat: {combat_id, round, position, kind}`.
    The kind comes from who owns the slot in turn (`combat_slot_controller`, in the order `combat_enter_turn` uses: player,
    companion, then the rest), never from how the round was opened: `close` if `turn_done` is set or nobody is left in the slot
    (any gm mode, any phase; the step is `gm`, it takes a lease and calls no model); `companion` in the phase `companions`
    (`step: companion`, `seat_id` the acting seat); in the phase `gm`, `foe` for a slot of the game master and `answer` for a
    slot of a player. Nothing is handed out for the phase `players`, a `review` or `person` step, or a retry still waiting
    (a `close` ignores them). A `humano` table gets none for a `foe` or an `answer`: it is a person's.
  - `finish_turn_step`: a `foe` or a `companion` sets `combats.turn_done` and keeps the phase (the server passes the turn
    in the same request, or the next claim is a `close`); an `answer` gives the table back to the owner of the turn
    (`combat_enter_turn`: the same turn, a new `round` of `turn_states`); a `close` takes no events or proposal and only lets go
    of its lease. A proposal (copilot) of a `foe` or an `answer` waits in `review`. A step claimed before the combat began, or
    in a combat that has since been replaced, enters the first turn of the combat that is on when it finishes (a proposal of it
    stays pending); one whose combat ended leaves the table with the players. `answered_seq` moves up to what the step covered.
  - `turn_record_failure`, which `fail_turn_step` and the timeout of a lease run: the tries are those of F3 (three, 10 s and
    30 s apart, never for `out_of_budget`, `no_board` or `not_configured`). With none left a `foe` or a `companion` loses the
    turn (`turn_done`, no error shown, the table does not hang), an `answer` goes back to the players of the same turn with
    `last_error`, and a `close` only lets go of its lease. A step claimed before the combat is not tried again (it would begin
    the combat again): the first turn begins. One whose combat ended leaves the table with the players.
  - An `answer` that finishes reopens the turn (`combat_reopen_if_asked`:
    a new round of `turn_states`, the answer asked for again; also when the gm approves the proposal of an answer) when the owner of the turn spoke or acted in character after the
    step was claimed and nobody answered it (`answered_seq` is what the step covered). The proposal that a `foe` or an `answer`
    leaves in `review` is kept in `gm_combat_proposals` (`proposal_id` only, no policy, no grant); `approve_gm_proposal` discards
    and publishes nothing for one that the round no longer waits for (its turn passed or its combat ended), and says `false`.
    It is a table of its own and not a column of `gm_proposals` because the server reads that table whole and refuses a key it
    does not know, so a new database still works with the server of today. A proposal of a table with no combat is as it was.
  - `end_gm_answer` in a combat only ends the answer to a player (`person` step of an `answer`) and gives the turn back to its
    owner; it is false for a `foe` or an empty slot, which are passed on. `approve_gm_proposal` of a `foe` sets `turn_done` and
    leaves the step `ai` with no proposal (the server runs the calls and passes the turn); of an `answer`, it gives the turn
    back to its owner. `discard_gm_proposal` is as it was: the step is left to the person.
  - An AI step never plays a turn that has moved: the lease is the guard, because every change of turn (`combat_advance`,
    `combat_join` when the creatures of the turn leave the order, `combat_enter_turn`) lets go of it, and `finish_turn_step` and `fail_turn_step` change nothing
    for a lease that is not the one held.
  - A server that does not know the `combat` key must not be given a combat: nobody can start one until the new server is out.
- Events: the kinds `combat` (`{combat_id, step: start|round|turn|end, round, who?, group?, reason?: gm|no_foes, twin?}`),
  `combat_roll` (`{roll_id, what: initiative|attack|save|death_save|check, who, spec, total, natural?, label?, target?,
  against?, outcome?, range?, damage?: {roll_id, spec, total, damage_type_id}, damage_type_id?, surprised?, group?, twin?}`) and `combat_effect`
  (`{what: damage|heal|down|dying|stable|dead|condition_on|condition_off|action, who, by?, amount?, damage_type_id?,
  condition_id?, action_id?: dash|disengage|dodge, twin?}`). A token is `{token_id, name 1..80}`, or null when the table does not
  know who it is. `twin` ties the two lines written when the game master and the group see different things. The key
  `damage_type_id` of an attack is the type of its damage also when it missed, and the kind `combat_area` (`{who, damage_type_id?,
  shape: sphere|cone|line|cube, cells: 1..1024 whole numbers from 0 to 99999999, twin?}`) says which cells an area covers
  (in the checks of `game_event_body_ok` and `game_events_kind_check`, and the list of
  `combat_append_events`). Nothing writes either yet: the reader of the web knows them first, because an open tab that does not
  know a key loses the line. The helpers
  of the combat (`combat_lock`, `combat_enter_turn`, `combat_set_combatants`, `combat_append_events`, `combat_turn_user_acts`) are not
  executable by anyone.

## Boards

- `public.campaigns.active_board_id` is the board the group plays on. A composite foreign key
  `(id, active_board_id)` to `boards (campaign_id, id)` keeps it to a board of that very campaign, and
  deleting the board sets only the column to null. Nobody writes it through the API: `board_activate`,
  executable by the service role alone, does, for the game master through the `board` function. Players
  read **only the active board** (policy `boards_select`), and the tokens and fog policies, which look
  boards up, follow: a board the game master is still preparing is not readable before the group is
  brought to it. The game master reads every board of the campaign. Tables that already had boards were
  given the oldest one as active, and `board_create` makes the new board the active one when the
  campaign has none (a table whose active board was deleted shows the game master a notice to pick another).
- `board_delete(p_board_id)` (`authenticated`) deletes a board for the game master of its campaign; anyone else, or a board that
  is not there, gets `P0002`. It takes the lock of the record and the row of `turn_states` first, as the functions of a combat do,
  then deletes: the tokens, fog, secrets, marks, walks, proposals and the combat on it go in cascade (the end of the combat gives the
  table back to the players, unless a step holds the lease: that step's own finish does it, and the `step_combat_id` it keeps
  makes it finish as a step of a combat that is gone), `active_board_id` becomes null, and the notices `boards` and `combat` tell
  every screen. The record, the sheets and the map it was copied from stay. A write that meets the board gone answers `not_found`
  (`P0002`), `combat_apply` says `turn_moved`, and `board_apply_effects` says `stale` (the server reads again and finds none).
- `public.boards` is one scene of a campaign: `map_snapshot` is the map as players may hold it, in the
  shape of `maps.data` and read with `schema_version`; `version` starts at 1 and moves with every
  change of the board or its tokens (the triggers `boards_touch_version` and
  `tokens_touch_board_version`), which is what the optimistic check of a move compares. At most 20 boards per
  campaign (error `54000`).
- A check constraint (`public.board_snapshot_is_public`) keeps the snapshot honest whoever writes it: no
  packed edge may hold a secret door, and there are no zones and no tokens in it.
- `public.board_secrets` holds the whole map (real secret doors and zones). Only the game master reads
  it, and only the `board` function, with the service role, writes it.
- `public.tokens` holds the pieces and their live position: side, owner, size and category (the check
  keeps them in agreement), label, the feet one move may cost, the feet it sees in the dark (`darkvision_feet`, from the sheet of its
  character), a light, `visible_to_party` and `hidden`. The game master reads all of them. A player reads the party, the scenery that is not
  hidden, and a foe or a neutral only when the party sees it and it is not hidden. Nobody who is signed
  in inserts, updates or deletes: the `board` function does, with the service role. At most 300 per board. A token outlives the account of its owner (`owner_id` goes to null).
- `tokens.hp_current` and `hp_max` are the hit points of a token, null for one with none to count: the
  maximum is 1 to 9999, what is left is -9999 up to the maximum, and both are null or neither is
  (`tokens_hp_max_range`, `tokens_hp_current_range`, `tokens_hp_together`). Players do not hold a grant
  on either column, so the numbers of a foe never reach them through PostgREST: the `board` function
  tells them the numbers of the party and only a state of anyone else (`hpStateOf`, in
  `src/domain/board/hitPoints.ts`). `board_create` and `board_apply_place_many` take them from the tokens
  they are given; `board_apply_patch` takes `p_hp_current` and `p_hp_max` and writes what it is told,
  so a caller that leaves them out takes them away.
- A token made from a character keeps no hit points of its own that anyone reads: the `board` function
  takes them off the sheet (`hitPoints.current` on the sheet, the most from the rules), and
  `character_set_hit_points(p_character_id, p_current)` (service role only, `security definer`) writes
  what is left there when the game master changes them from the token menu; it answers whether the
  sheet was there and leaves one that has no hit points alone. The game master reads the sheet of a
  character cast at its table through `party_character(p_character_id)` (`security definer`, signed-in
  callers, which answers nothing unless the caller is the `gm` of a campaign that casts the character).
  There is no policy on `characters` for the game master: the owner's lists and exports read the table whole.
- `tokens.bars` holds up to three bars of a token besides its hit points: an array of three places, each a
  null or `{name, current, max, extra, shown}` (a name of 1 to 20 characters with no spaces around it, `max` 1
  to 9999, `current` from 0 to `max`, `extra` 0 to 9999 on top of it, which damage spends first), checked by
  `token_bars_valid` (`tokens_bars_valid`). `shown` is whether the table sees the bar: the owner of the token and
  the game master always do. Players do not hold a grant on the column, so a bar nobody shows never reaches
  them through PostgREST: the `board` function tells them the bars they may read (`shownBars`, in
  `src/domain/board/tokenBars.ts`). `board_create` and `board_apply_place_many` take them from the tokens they
  are given (none when left out); `board_apply_bars(p_board_id, p_version, p_token_id, p_bars)` (service role
  only) replaces them after the `board` function has checked that the caller is the game master or carries the token.
- `tokens.border_color` is the colour of the border of a token, lowercase `#rrggbb` as a colour picker gives it, or
  null for the colour of its side (`tokens_border_color_check`). Players hold no grant on the column; the `board`
  function tells them. `board_create` and `board_apply_place_many` take it from the tokens they are given;
  `board_apply_border(p_board_id, p_version, p_token_id, p_color)` (service role only) replaces it after the
  `board` function has checked that the caller is the game master or carries the token.
- `tokens.notice_dc` (1 to 30, `tokens_notice_dc_check`) is how hard it is for the party to notice a token while it is
  hidden: `tokens.hidden` also means "not yet time for it", so a hidden token with none is never noticed. A character
  of the party that walks near it makes the passive check of a zone against it, and what it made is kept in
  `board_secret_marks` under the id of the token as the id of the zone, with the `cells` it covered then. Noticing a token
  never shows it: the player is told that something stirred there, in the place where it was noticed even if it has moved on
  since (noticing it again elsewhere moves the mark), and the game master reveals it from the panel of secrets. Players hold no grant on the
  column, and the `board` function tells them `null`. `board_apply_notice_dc(p_board_id, p_version, p_token_id, p_dc)`
  (service role only) sets it, or takes it away with null, and forgets what was noticed of the token; the `board/notice-dc`
  function checks first that the caller is the game master. A token that is
  pasted keeps it: `board_apply_place_many` takes it from the tokens it is given.
- `tokens.conditions` (`text[]`), `exhaustion` (0 to 6), `death_successes` and `death_failures` (0 to 3) and `stable`
  are what a token carries in a fight, apart from its hit points: ids of the rule profile's conditions (the server
  checks them against the profile; the database checks only that each is a slug of at most 40 characters and that
  there are at most 15, `token_conditions_valid`), the level of exhaustion and the death saving throws of the token
  of a character. They live on the token, not on the sheet, so they outlast a combat and go with the token from board
  to board. Players hold no grant on the columns; the `board` function tells them the conditions and exhaustion of
  every token they are shown and the death saves of the party's only. `board_create` and `board_apply_place_many`
  take them from the tokens they are given (none when left out; a copy is made from the token it copies, so it keeps
  its conditions). `board_apply_patch(…, p_hp_current, p_hp_max, p_conditions, p_exhaustion)` (service role only) is
  an overload that also replaces the conditions and the exhaustion; the one without them stays and leaves them as they
  are; the server calls the one with them, and the game master sets them from the menu of a token (`board/patch`).
- `characters.portrait_asset_id` is the portrait of a character: one `assets` row of kind `portrait` (`on delete set
  null`). The character is the only place it lives: a token reads it through `character_id`, and a token that is a
  disguise is told to players without it. `set_character_portrait(p_character, p_asset)` (signed-in callers) gives
  the portrait or, with null, takes it away; it is for the owner and for the `gm` of a table where the character
  sits, and the file must be a ready `portrait` of the caller (`42501` and `22023` otherwise).
  `character_portrait(p_character)` answers it to the same two people and null to anyone else. The grant of
  `update` on `characters` does not include the column, and changing only the portrait leaves `updated_at` as it
  was, so an open sheet is still saved. `runs_character_table` is the check both functions share, not callable.
- `public.campaigns.bar_colors` are the colours of the three bars, as three lowercase hex colours (red, green and
  blue at first). Only a `gm` changes them, through `public.set_campaign_settings`, whose last argument leaves them
  as they are when omitted; `export_campaigns` carries them.
- `public.token_secrets(token_id, copy_of)` keeps what only the server and the game master's tools know of a
  token. Row level security is on and no role of the web holds a grant: not even the game master reads it
  through PostgREST, only the `board` function (service role), which reads it with the token (`token_secrets!token_secrets_token_id_fkey`). `copy_of` names the token
  an illusory copy is of and cascades, so a copy never outlives its original; `real_label` and `real_side`
  hold the truth of a disguised token, whose row in `tokens` holds the cover (`board_apply_cover` swaps them
  in one write; a token is either a copy or disguised, never both). The copy row in `tokens` is
  indistinguishable from the original's. `board_apply_place_many` takes `copy_of` in the token it is given
  and writes the secret in the same transaction; `board_apply_remove_many` takes several tokens off at once.
- Players move only through `board_apply_move` and `board_apply_door`, executable by the service role
  alone. The game master places, removes and patches tokens through `board_apply_place_many`,
  `board_apply_remove` and `board_apply_patch`, on the same terms, and `board_create` inserts the tokens
  of a new board with the first row of fog. Each write locks the board (the token ones through
  `board_lock_at`), refuses a version other than the one the caller saw (error `40001`) and answers the
  new one; an unknown board or token is `P0002`; the 301st token is `54000`. The writes on an existing
  board also take what the party sees after the change (`p_explored`, a base64 bitset, and `p_seen`, the
  foes and neutrals in sight) and hand it to `board_apply_sight`, in the same transaction.
- `public.fog(board_id, group_key, explored, updated_at)` is what a group of the table has ever seen of a
  board: one bit per cell by `y * width + x`, in base64 (150 bytes for 40 by 30; at most 600 characters).
  The whole party shares one group, `'party'`; a table that splits its sight adds another key. Members of
  the campaign read the group `party`, the game master every group; **nobody writes the table**: the only
  writer is `board_apply_sight`, called by the two functions above, which merges with `fog_union` (the
  bitwise union, so a stale write cannot make the party forget; a memory of another length, from a map that
  changed size, gives way to the new one) and sets `visible_to_party` of the foes and neutrals the party
  sees and clears the rest. Scenery and party tokens are not touched. The memory goes with its board.
- Boards belong to the campaign and go with it, so they are not part of the export of a person's data:
  the only link to a person is `tokens.owner_id`, which is a campaign role, not a record about them.

## Assets

- `public.assets` has one row per file in R2: owner, key (`u/<owner>/<id>.webp` or `.jpg`, enforced by a
  check), kind (`image` at most 600 KB, `portrait` at most 60 KB), size, width, height, and a status
  that is `pending` until the `assets` function has checked the uploaded object, then `ready`.
- Nobody writes from the browser: `authenticated` can only select, and not the `key` column. The
  function writes with the service role. The only update a row accepts is `pending` to `ready`
  (trigger `assets_guard_update`).
- `assets_check_insert` runs on every insert under an advisory lock per person: at most 300 files and
  100 MB (error `54000`), the status starts `pending` and the date is the server's.
- `public.assets_visible(user, ids)` (service role only) lists the ready files a person may see: their own,
  and the background of a board of a campaign they are in when whoever uploaded it is a game master of
  that campaign, so naming someone else's file as a background shows nothing. It also lists the portrait of a
  character to its owner, to the `gm` of a table where it sits and to anyone in a campaign that has a token of
  that character on a board.
- `public.export_assets()` lists the caller's files without keys for the export of their data.
- Rows are deleted with their owner's account; the objects in R2 are deleted first, by the `delete-account`
  route of the `assets` function.
- `public.delete_account_of(user)` (service role only) deletes the audit log entries and the row of
  `auth.users` of that person; everything else goes by cascade. It is the only way to delete an
  account: there is no function a signed in person can call (`delete_own_account()` was dropped), so
  the objects in R2 cannot be left behind by a client that skips the route. The `assets` function calls it
  after it has deleted the objects under `u/<owner>/`; the person can only name themselves, because the
  user id comes from their verified JWT and never from the request.

## AI calls

- `public.ai_calls` has one row per call to an AI model: person, campaign (optional, `set null` when the
  campaign is deleted so the spend stays), role (`gm`, `companion` or `tool`), model id, input, output and
  cache read and write tokens, `cost_microusd` (Bedrock bills in USD) and the duration. The cost is an integer number of
  micro-USD (1 USD = 1 000 000), never a float.
- The prices live in `src/domain/ai/CostLedger.ts` (Bedrock EU profiles, USD, price list of eu-south-2
  read on 2026-12-13): input, output, cache read and the five-minute cache write.
- It stores numbers only: no prompt, no reply, no other text.
- A person reads their own rows and nothing else. Nobody writes from the browser: `authenticated` can only
  select; the `gm` function records each call with the service role.
- `public.ai_spent(user, from, to)` (service role only) adds up the cost of a person, or of everybody when
  the user is null, over `[from, to)`: the start is included and the end excluded, so midnight belongs to
  the new day. The daily cap uses the UTC day (index `ai_calls_user_day_idx`); the monthly cap uses the UTC
  month (index `ai_calls_created_idx`).
- Rows are deleted with their owner's account.

## Running the tests

```sh
supabase db start
supabase test db
supabase stop --no-backup
```

## The messages people send

`feedback` keeps what a person writes in the parchment of the web, with the moment they opened it (`moment`,
null for whoever takes the tick off; 400 kB at most). `send_feedback` is the only way in, twenty a day for each
person. A person reads and exports their own; the people of `feedback_readers` read them all and settle them
(`settle_feedback`). No role of the web can read or write `feedback_readers`: a reader is added by hand, by the
owner of the database. Both go with the account.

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

## Default display name (20261229)
- A new profile is named `Alma errante NNNN` (four random digits) until its person picks a name. The name used to default to the local part of the email, which the seats would have shown to the whole table; the migration renames the profiles that still carried that default.
