# Edge Functions

Server-side code runs as Supabase Edge Functions (Deno). They are `roll`, `board`, `assets`, `gm`, `table`, `combat` and `rest`.

## Layout

- `supabase/functions/<name>/index.ts` only starts the function: it reads the environment, builds
  the real clients and calls `Deno.serve`. There is no logic in it.
- The logic lives in `src/server/<area>` as plain TypeScript with its ports injected (store,
  membership, random source), and is tested with Vitest and fakes like the rest of the code. The
  `gm` turn is wired in `src/composition/composeGm.ts`, which the function and the local bridge
  (see "Playing the game master locally") both call, so they differ only in the model.
- `src/infrastructure/supabase/serverRollStore.ts` and `serverBoardStore.ts` are the adapters that talk to the database with the
  service role. Each is imported only by its `supabase/functions/<name>/index.ts` (and the `gm` stores by
  `src/composition`); a test in `tests/architecture.test.ts` checks that nothing else in `src` imports it, that `ui`, `application` and
  `domain` never import `src/server`, and that a build of the web app contains neither `service_role`
  nor the names of the secrets.

## How the Edge Functions share code with the web app

The dice domain (`src/domain/dice`) must be the same implementation in the browser and on the
server, so the function imports it instead of keeping a second parser.

Deno needs a file extension in every relative import (`./a.ts`) and the web app's imports have none.
Instead of changing every import in `src` or enabling Deno's `sloppy-imports`, a small script copies
the shared files into `supabase/functions/_shared/src/` (same relative layout, so their relative
imports keep working) and adds the `.ts` extension:

```sh
npm run functions:sync   # rewrites supabase/functions/_shared
```

- The copies are committed and generated: do not edit them. They start with a header that says so.
  The list of shared files is `SHARED_SOURCES` in `scripts/sync-functions-shared.mjs`.
- `tests/scripts/sync-functions-shared.test.ts` fails if a copy differs from what the script would
  write, so a change in `src` that is not synced cannot be merged. The fix is `npm run functions:sync`.
- Why a copy and not an import of `../../../src/...`: `supabase functions deploy --use-api` bundles on
  the server what it can resolve from the function folder, and the Supabase documentation puts shared
  code in `supabase/functions/_shared` and warns that imports from outside the functions folder can
  fail. A copy inside `supabase/functions` works with every way of deploying, with no Docker, no extra
  config and no build step in the deploy workflow.
- Biome ignores `supabase/functions/_shared`; `tsc` does not include it; Deno checks it.

CI runs `deno check 'supabase/functions/**/index.ts'` in the `functions` job. To check it locally:
`deno check 'supabase/functions/**/index.ts'` (Deno 2).

## The `roll` function

`POST /functions/v1/roll` with the person's JWT and `{ campaignId, spec, purpose, requestKey,
visibility }`, where `visibility` is `public` (the default), `gm` or `self`; anything else in the body
(a `seed`, a result) is ignored. A roll made with real dice adds `source: 'physical'` and `faces`
(see Physical dice below). The body is at most 4 KiB (`413
payload_too_large`, checked on `Content-Length` and again while reading).

`actorTokenId` is refused for now (`invalid_request` if it is not null) and the column stays null.
When tokens exist (C11) the function must accept it only if it is a real token (foreign key), of the
same campaign, and controlled by the person who rolls.

1. The gateway checks the JWT (`verify_jwt` is on); the function asks Auth for the user of that token
   with an anon client and the caller's `Authorization` header (`src/server/auth.ts`). A 4xx from Auth
   is `401`; if Auth cannot answer it is `500 unavailable`.
2. It checks the body, then that the person is a member of the campaign (`not_member`), that a `gm`
   roll comes from a gm (`forbidden`), then the notation (C1).
3. If the `requestKey` was already used in that campaign it returns that roll and rolls nothing.
4. Otherwise it rolls with `crypto.getRandomValues`, draws the 32 bit `animSeed` separately (so the
   seed says nothing about the result) and inserts the row with the service role.
5. It answers with the row (`public.rolls`), which the client reads strictly (`rollMessageFromRow`).
   Every error is `{ "error": "<code>" }` with a short code and a status; nothing else leaves it.

### Physical dice

If the table has `campaigns.allow_physical_dice` on (off by default; only a gm turns it on, with the
`set_physical_dice` function, which re-checks `is_campaign_gm`), any member may write down real dice:
`{ ..., source: 'physical', faces: [4, 5] }`, one integer per die in the order of the notation
(`2d6+1d8` takes two d6 faces, then the d8's; `4d6kh3` takes four). The function:

- refuses `faces` without `source: 'physical'`, `source: 'physical'` without `faces`, more than 100 faces,
  any face that is not an integer, and a hidden physical roll, all as `invalid_request` (a value that
  was already typed cannot be committed to);
- answers `physical_disabled` (403) if the table has the option off, `wrong_dice_count` (400) if the
  number of faces is not the number of dice, and `face_out_of_range` (400) if a face is not in `1..sides`
  of its die (a d100 is 1..100);
- never trusts a total: it works the outcome out with `outcomeFromFaces`, which shares its evaluator
  with `rollDice` (keep rules, total, comparison, hit verdict);
- stores a public row with `source = 'physical'` and `anim_seed = 0`, and no random draw is made.

The database repeats the rules that do not depend on the function: `rolls_check_insert` refuses a
physical roll with the option off or a die that shows a face it does not have, and `rolls_physical_check`
refuses a hidden one or one with a seed. The option is read under a share lock, so a roll cannot slip in after a running `set_physical_dice` has turned it off, and at most 100 dice are accepted.

Today the gm's switch lives on `/mesa`, which is the person's own sandbox. When real tables exist (E) it moves to the campaign settings and becomes role-aware: only a gm sees it. Turning the option off never touches the rolls already made.

### Hidden rolls

A `gm` roll (only a gm may make one) and a `self` roll (any member) are stored sealed. The public row
has the notation, the purpose, the seed and a `commitment`, and no `outcome`, `total`, `success` or
`salt`. The result and a 32 byte salt go to `public.roll_secrets` in the same transaction
(`insert_hidden_roll`), so a sealed roll never exists without its secret. The salt is 32 draws of
`rng.nextInt(0, 255)` from the same CSPRNG as the dice, as 64 lowercase hex characters, drawn after the
dice and the seed. The id of the row is chosen by the function (`crypto.randomUUID()`) before hashing,
because the commitment covers it.

The animation seed stays public. It is drawn after the dice, as a separate 32 bit draw, so it is
independent of the result (a test checks that two rolls with different results and the same draw have
the same seed). The client never throws a sealed roll on the stage: the others see a sealed card with no
die, and the person who may read the secret sees the result on the card, not an animation of it.

**The commitment** is `sha256(preimage)`, in lowercase hex. The preimage is five fields in this order,
each a 4 byte big-endian length followed by its UTF-8 bytes:

1. the tag `bedian.roll.v1`;
2. the roll id (lowercase UUID text);
3. the notation, exactly as stored (`spec`);
4. the canonical outcome, below;
5. the salt (the 64 hex characters, as text).

The canonical outcome is this text, with no spaces, the keys in this order and the dice in order:
`{"dice":[{"term":T,"sides":S,"value":V,"discarded":B},...],"total":N,"success":X,"hit":H}` where the
numbers are decimal integers, `B` is `true` or `false`, `X` is `null`, `true` or `false` and `H` is `null`
or one of `"hits"`, `"hits-if-slow"`, `"miss"`. The lengths make the split between fields unambiguous.
The code is `src/domain/dice/commitment.ts` (shared with the function); the browser recomputes the hash
with `crypto.subtle.digest` (`verifyCommitment`), so the client does not need to trust the server once
the commitment was published.

### The log of the table

The table reads `rolls` directly (`DiceGateway.listTable`, the latest 50 of the campaign) every few
seconds while the page is on screen. Row level security lets a member read every row of their table:
public rolls with their result and sealed rolls with none, so a gm roll reaches the players as a sealed
card and as a full one once a gm reveals it. The client leaves out the sealed `self` rolls of others
(`mergeTableLog`). The list is not merged while a die is in the air, so a result never reaches the log
before the die lands. Names come from the seats of the table.

A roll made by someone else that this screen lists for the first time is thrown on the board too,
with the same seed, so every screen sees the same die (`unseenRolls`: new by id, not by clock). The
first listing is the history of the table, and a tab that was hidden only logs what it missed. The
throws wait in a queue, oldest first, and only a roll of the person locks the tray: starting one drops
the queue into the log. A roll is not in the log until its die lands.

A sealed roll is thrown only for whoever may read its secret: the roller (`self`, or `gm` by a gm) and,
for a `gm` roll, the gms of the table. They throw the face of the secret while the log keeps the sealed
card; nobody else sees a die. Realtime does not carry rolls yet, so another screen sees a throw up to
12 s after it was made.

### The colour of the dice

A person chooses the colour of their dice in their account (`profiles.die_color`, one of the ids of
`src/application/dice/dieColor.ts`, null for the default; a test keeps the check of the migration and
the palette equal). Nothing is added to `rolls`: web and functions deploy in parallel, and every reader
of a roll is strict. The table asks `table_die_colors(p_campaign)` with each listing: a security definer
call for the members of the campaign, the gm included even without a seat, that returns the colour of
every member who chose one and nothing to anyone else. A roll is drawn in the colour of its `actor_id`;
a roll of the table's AI, a person who chose none, an id the client does not know and a database
without the call all draw the default die.

### Revealing

`POST /functions/v1/roll` with `{ "action": "reveal", "rollId": "<uuid>" }` (`src/server/dice/revealHandler.ts`).
It calls `reveal_roll(roll, user)` with the service role, which checks again in the database that the
person is a gm of the campaign and the roll is a `gm` roll, then copies `outcome`, `total`, `success` and
`salt` from `roll_secrets` into the public row. The values are never taken from the request.

- Only a gm, and only `gm` rolls. A `self` roll is never revealed, not even by its own roller: it is
  private to them, so nobody but its roller can check it. (A strong reason to change this would be a
  table rule that wants every roll checked; then the roller would reveal it, and `rolls_immutable` and
  `reveal_roll` would admit `self`.) A roll that does not exist, a public roll, a `self` roll, a player
  and a gm of another campaign all answer `forbidden`, so the answer says nothing about which.
- Idempotent: revealing a revealed roll writes nothing and answers with the same row. Nothing can make
  the values differ, the service role included: a secret exists only if it hashes (in SQL) to the
  commitment, it cannot be deleted or replaced, the trigger refuses any reveal that is not exactly the
  secret, and a revealed row never changes.
- The commitment, the seed and every other column stay as they were.

Environment (`src/server/env.ts`): `SUPABASE_URL`, `SUPABASE_ANON_KEY` (or, if absent, the first entry
of the JSON in `SUPABASE_PUBLISHABLE_KEYS`) and `SUPABASE_SERVICE_ROLE_KEY` are provided to every
function by Supabase. If one is missing the function fails at startup with a generic log line and no
values. `ALLOWED_ORIGIN` (optional) is the one web origin allowed by CORS and defaults to
`https://endika.github.io`. supabase-js is pinned in `index.ts` to the version of `package.json`; there
is no `deno.lock`, since `deno check` does not create one without a `deno.json`.

Limits are in the database (`rolls_check_insert`): 60 rolls a minute and 2 000 a day per person, and
50 000 per campaign. The date of a row is always the server's, so it cannot be back-dated. They count
stored rolls only: invocations that fail (bad token, bad body, refused notation, not a member) store
nothing and are not counted, so they are limited only by the platform's own limits. Rolling is invocation-bound: about 1 000 invocations per evening against the 500 000 a month
of the free plan.

### Alternative if invocations ever run short

A SQL function using `extensions.gen_random_bytes` (pgcrypto) could roll inside Postgres with rejection
sampling, and no invocation. It would need a second implementation of the notation in SQL, so it is
not used; the function above is the single source of the rolls.

## The `table` function

`POST /functions/v1/table` with the person's JWT and `{ campaignId, requestKey, style, text, tokenId? }`: what a
member says at the table (F2). `style` is `action` (what their character does), `speech` (what it
says) or `ooc` (a comment from outside the story, which the AI must never take as an action). The text
is trimmed and is 1 to 2 000 characters with no control character other than a line break. The body
is at most 12 KiB (`413 payload_too_large`). The optional `tokenId` (a UUID, else `invalid_request`) is the
party token that speaks, and is written as `token_id` of the body for `action` and `speech` only; the
chat picker sends it when the person has more than one character to speak as.

1. Authentication is as in `roll`. The function checks the body (`invalid_request`) and that the
   person is a member of the campaign (`not_member`).
2. It calls `public.append_game_event` with the service role. The author is the person of the token,
   the event is for everyone (`visibility = 'all'`) and nothing else in the body is read.
3. The same `requestKey` in a campaign returns the first event and writes nothing.
4. It answers with the event as a row with only `seq`, `actor_kind`, `actor_user_id`,
   `actor_seat_id`, `kind`, `visibility`, `body` and `created_at`. Errors are `{ "error": "<code>" }`:
   `invalid_request` 400, `unauthorized` 401, `not_member` and `forbidden` 403, `campaign_full` 409
   (200 000 events), `rate_limited` 429 (30 messages a minute per person), `daily_limit` 429 (1 000 a day), `unavailable` 500.

The web app reads the record straight from `public.game_events` with its own session (row level
security decides what each person sees): the newest 50 events, `seq < before` for older pages and
`seq > after` for what is new. It never loads the whole record, and it selects explicit columns, so a
column added later does not reach an old client.

The `roll` function (and the game master's rolls in `gm`) also write into the record, after the roll
is stored and without ever failing it: a `roll` event (sealed for a hidden roll, with its result for
an open one) under the roll's own `requestKey`, and a `roll_revealed` event when a gm reveals one.
Rolls, `table_narrations` and the companions' chronicle are read from their own tables as before.

## The `board` function

`POST /functions/v1/board/move`, `board/door`, `board/edges`, `board/view-as`, `board/secrets`, `board/secret-act`, `board/create`, `board/place`, `board/place-many`, `board/remove`, `board/patch`, `board/copy`, `board/remove-copies`, `board/disguise`, `board/reveal`, `board/fog`, `board/activate`, `board/go-to-map` and `board/transfer`, with the person's JWT. The body is at
most 16 KiB. The server is the authority: it loads the whole map (`board_secrets`, real secret doors
included) and the tokens, and takes nothing from the client but the cells it wants to walk.

`move { boardId, tokenId, path: [{x, y}], version }`:

1. The person must be in the campaign of the board; if not, or if the board does not exist, the answer
   is the same `404 board_not_found`.
2. `version` must be the board's (`409 stale_version`). The write repeats the check atomically in
   `board_apply_move`, which locks the board, so two moves from the same version cannot both land.
3. A player moves only a token whose `owner_id` is theirs (`403 not_your_token`), and a token they are
   not shown (a hidden foe) answers as one that does not exist (`404 token_not_found`). The game master
   moves any token, by the same rules.
4. `validateMove` runs with the policy of the campaign's rule profile, the speed of the token as the
   movement left, and the sides of the tokens. For a player it runs **only with the tokens they are
   shown**, so none of its reasons (`out_of_bounds`, `not_adjacent`, `blocked_by_wall`, `corner_cut`,
   `impassable_terrain`, `blocked_by_creature`, `occupied`, `too_far`) can come from a token they cannot
   see; each is answered as `422 move_refused` with `reason` and `step`, never a text. If the path is
   free that way but not with every token on the board (a foe in the dark, a hidden one, a friend on
   the last cell), the answer is `422 move_blocked`: no reason, no step, no word about what is in the
   way or where, and nothing is written. The game master sees every token, so gets the real reason.
   What remains is what a table has too: a player who walks into the dark may find that something is in
   the way. The cost in the answer is the one of the visible board.
5. The party's sight is worked out for the board as it will be (`observe`): the party tokens look as one
   group, from their own cells and the lights of the map (`map.lights`, those a token carries move with
   it), over the **whole** map, real secret doors included, with the vision policy of the profile
   (`srd-5.2`: bright and dim light are seen, darkness is not, and each party token sees in the dark as far as
   its `darkvision_feet`, which a token made from a character takes from the sheet). Foes and neutrals in view get `visible_to_party`, the rest lose
   it; the party and the scenery keep their flag. The cells in view are added to the fog of the board
   (`fog`, group `party`); a sight only ever adds cells, and only the game master's brush (`board/fog`, below) takes cells away. A map without fog shows everything.
6. The move and the sight are written by one call, `board_apply_move`, which locks the board: the version
   check, the new place, the union of the fog (done in SQL, so two moves cannot lose each other's bits: no sight forgets a cell)
   and `visible_to_party` are one transaction, and a refused or stale move leaves the fog as it was.
7. The answer is `{ version, cost, tokens }`, the tokens cut down to what the person may see after the
   move (`tokensFor`): a foe that has left sight is no longer in it, in the same reply.

**In a combat.** When the token is in the order of the combat of its board, the movement left in step 4 is what
its turn has left: its speed (less exhaustion, none when grappled or restrained), as much again for each Dash,
less the feet it has walked, and none if it is not on its feet. The feet of the move are added to the turn in the
same call (`board_apply_move` with `p_combat`, `p_round`, `p_position`, `p_feet`). A player moves only in their own
turn: any other time, and also when their token is not in the order of a combat that is on, the answer is
`403 not_your_turn`, which says nothing of whose turn it is. The game master moves any token out of its turn (a
forced move: by its speed and spending nothing); `free` spends nothing either. A token that is prone is
refused with `409 must_stand` (it stands up with the `stand` action first). If the turn moves between the read and
the write, nothing is written: `409 turn_moved`. Without a combat the move is as before.

**Traps.** A zone of kind `trap` with a `trap { abilityId, dc, damage, damageTypeId, halfOnSuccess, conditionId, rearms }`
goes off when a token of the party walks into it with the whole of its footprint, and the walk is cut at the cell it
stepped on (the feet charged are those of the cells walked; a free move of the game master never springs one, and a walk
springs at most the first). When the walker is felled by an opportunity attack before the trap, the trap does not go off and
the attacks that would have come after the cut are never made: the trap is cut first and only the cells that are walked
are seen by the attacks. The move and the state of the trap (`board_secret_states`) and its line (a `narration` of everybody,
signed by the AI or by the owner of a campaign a person leads, never by the walker) are one write, `board_move_noticing`
or `board_move_attacked` with `p_trap`; no die is rolled before it. The effect, a saving throw (`save` of `board_apply_effects`,
with no creature causing it), is worked out afterwards under a key made from the board, the zone and how often it went
off, so repeating it writes nothing twice; the state keeps `pending_key` until it is settled, and the next move of the party
or a `finish` of the game master finishes what a server that fell left. A zone of kind `trigger` is written as stepped on
(`board_secret_marks`, `how = 'step'`) the first time somebody of the party goes into it, for the game master's panel only.
Players are told nothing of a trap before it goes off, and afterwards only what any line of the table says.

`door { boardId, edge: { axis, index }, action: 'open' | 'close' | 'reveal' | 'reveal_open' }`: a player needs a token of their own
beside the edge (`403 too_far_from_door`, checked before looking at what is there, so asking from afar
tells nothing). A secret door answers `422 not_a_door`, as a wall does; a locked door `422 door_locked`,
for everyone. A door already as asked is not written. A change saves the whole map and the projection for
players (`projectMapForPlayers`) in one call, `board_apply_door`, and answers `{ version, edge, state }`.
The same call records the sight of the party through the doors as they now are (fog and `visible_to_party`,
as in step 5 above); a door left as it was writes nothing.

`door` also takes `action: 'reveal' | 'reveal_open'`, for the game master only (`403 forbidden` for a player, beside the
edge or not, checked before looking at what is there): the secret door at the edge becomes a plain door that keeps its
state (closed stays closed, locked stays locked) in the whole map and in the projection for players, so everyone sees a
door from then on. `reveal_open` also opens it if it was closed; a locked one is found and stays locked and closed,
and the answer's `state` says `locked`. It works from anywhere, and it records the sight of the party as for an opened
door. An edge that holds no secret door answers `422 not_a_secret_door`. `board_apply_door` needs no change: it
replaces the snapshot and the secret copy as a whole. A function that predates these actions refuses them with
`400 invalid_request`, and the table says so instead of failing.

`edges { boardId, version, edges: [{ edge: { axis, index }, kind, state? }] }`: only the game master of the campaign (a
player and an outsider are told `404 board_not_found`, as for `reveal`), on any board of it, active or not. `kind` is
`none`, `wall`, `window`, `door` or `secretDoor`; the two doors need a `state` (`closed`, `open` or `locked`) and the
others must have none. From 1 to 200 edges, each named once (`400 invalid_request` otherwise, and for a body that is not
that); `version` must be the board's (`409 stale_version`). An edge that is not on the map refuses the whole batch
(`422 out_of_bounds`); the border of the map may hold an edge, as the editor allows. Nothing else of the map changes: this is
how the table edits walls, windows and doors in play. The edges are applied to the whole map, the projection for players is
made from it (`projectMapForPlayers`: a secret door stays a wall to them) and both are saved with the sight of the party
through the edges as they now are, in one call, `board_apply_door`, as for a door; the version moves once. The fog memory
never loses a cell, so a wall put back does not make the party forget what it saw. A batch that leaves every edge as it
was writes nothing and answers the version it found. The answer is `{ version, changed }`, `changed` being how many edges
were not already as asked. No migration is needed: `board_apply_door` replaces the snapshot and the secret copy as a whole
and the update of `boards` moves the version, which writes the notice of the board (`table_notices`) that every screen
listens to. Undoing a batch is another batch with the edges as they were. A web that asks an older function for `board/edges`
gets `404 not_found`, and the table says it cannot edit walls yet.

`view-as { boardId, as: 'party' | <member id> }`: the `gm` of the campaign of the board may ask as the party or as
any member; a player may ask only as `'party'`, which is what they are shown (this is how the table loads a
board). An outsider, a player asking as someone else and a board that is not there all answer the same
`404 board_not_found`. For the `gm`, `as` is the party or the id of a member whose role is `player`
(`404 player_not_found` for anyone else, a `gm` included). The
answer is what the server sends a player, from the very functions the move and the door answer with, with
no second copy: `map` (`projectMapForPlayers`, a secret door as a wall, packed as `packMap`), the
`backgroundAssetId`, `fog` (the stored memory of group `party`, as `encodeFog`; empty when nothing is stored or
it is for a map of another size), `tokens` (`tokensFor('player', ...)`, in order of id and not of when they were placed), `viewers` (the ids,
in order of id, of the party tokens that are no copy: the only ones whose sight clears the fog on the screen, as
in `observe`; a copy is left out whoever asks, so the screen shows no more map than the server does), the
board `version` and `viewer`.
Today every player is shown the same tokens, so the view of a player differs from the party's only in
`viewer`; a rule that tells players apart goes in `tokensFor`, and both views follow. It writes nothing.

`secrets { boardId, viewer: 'party' | 'gm' | <member id> }`: what the map hides to a viewer, asked with the rights of
`view-as` (a player only as `'party'` and of the active board). The answer is `{ version, viewer, view, zones }` and `view`
says which it is, whoever `viewer` is: `'gm'` (only for the `gm` asking as `'gm'`) lists every zone that is not an `area`
with `{ id, kind, name, dc, skillId, cells, marks: [{ tokenId, score, dc, found }] }` and its `clue: { text, sense, feet }` when it has
one, `trap: { armed, timesSprung, pending }` when it carries a `trap` (what became of it: `pending` is an effect that went
with a move and is still to be written) and `stepped: [tokenId]` for a `trigger` (the tokens that stepped on it); `'found'` lists
only the zones that a token of the viewer found, plus the traps that already went off (everybody saw them), as `{ id, kind, cells }`
and `clue: { text, sense }` when the zone has one and it was found (never `feet`), with no name, difficulty, score, state or count
of what is missing. A reader must take a zone without `clue`, `trap` or `stepped`, which is every zone of a map that has none. The table
asks for it when it opens a board, when the viewer changes and when the version of the board changes, never in the five second
refresh, and a request that fails changes nothing on screen. It writes nothing.

`secret-act { boardId, zoneId, action: 'rearm' | 'disarm' | 'found' | 'finish' }`: only the `gm` of the campaign (a player
is told `403 forbidden`, an outsider `404 board_not_found`; a zone that is not there or is an `area` is `404 zone_not_found`).
`rearm` and `disarm` need a zone with a `trap` (`400 invalid_request` otherwise) and change nothing a player can read, so they
do not change the version of the board; `found` marks the zone as found by every token of the party, with the zone's own
difficulty (`400 invalid_request` for one with none) and does change the version; `finish` works out the effect of a trap that
a move left to write (`400 invalid_request` when none is). The answer is `{}`.

`create { campaignId, mapId, name }`: only the `gm` of the campaign may ask; a player and an outsider are
told `404 campaign_not_found`. The map is read from the caller's own library, by its id and its owner
(`404 map_not_found` for anyone else's, or one that no longer reads as a map). The name loses the spaces
around it (only spaces, as `btrim` does) and must then have 1 to 60 characters and no control
characters (`400 invalid_request`), the same rule as the `boards.name` check. The board is a copy, made in
one call, `board_create` (service role only): the whole map goes to `board_secrets` and players get
`projectMapForPlayers` of it in `map_snapshot`. The tokens of the library map become the tokens of the
board, each under a new id, with its side, size, category, label and `hidden`; none has an owner (the game
master gives the party theirs at the table), none has a character, and all walk at 30 feet. The lights
they carry go with them, kept in the secrets under the new id (players never get them: they are not in the
snapshot). The party's sight from its tokens is worked out as for a move and written with the board, so a
board with party tokens starts with their fog. A token of the party is copied as not hidden, as players always see it. A map with more than 300
tokens answers `409 map_too_crowded` and nothing is made. The background is the map's, by its asset id; `assets_visible` only
shows it to the members if its uploader is a `gm` of the campaign. The answer is `{ boardId, version }`;
a campaign that already has 20 boards answers `409 too_many_boards`. The first board of a campaign with no active board becomes the active one, in the same transaction. The board's name is the place of the
scene the game master reads.

`place { boardId, version, token: { label, side, category, x, y, speedFeet, hidden, ownerId? } }`, `remove { boardId,
tokenId, version }` and `patch { boardId, tokenId, version, hidden?, side?, label?, ownerId? }`: only the `gm` of the
campaign (a player and an outsider are told `404 board_not_found`), and only on the `version` the board has
(`409 stale_version`). Each is written with the sight of the party worked out again (`observe`) by one call,
`board_apply_place_many` (a single `place` is a batch of one), `board_apply_remove` or `board_apply_patch`, which lock the board like a move, and answers
`{ version, tokens }` (all the tokens, hidden ones included; `place` adds `tokenId`).

- `place`: the server gives the token its id and its size (from `category`), and never marks it as seen.
  The square must lie wholly on the map (`422 out_of_bounds`) and on no other token, hidden or not
  (`422 cell_occupied`); the ground is not judged. `ownerId` is only for `side: 'party'` and must be a
  `player` of the campaign (`422 owner_not_player`). A token of the party cannot be hidden
  (`400 invalid_request`). A board with 300 tokens answers `409 board_full`.
  `token` may instead be `{ characterId, x, y }`, a token made from a character cast at the table (see below).
- **Hit points.** A token made from a creature of the bestiary (`monsterId`) that comes with no `hp` is placed with the
  average of its stat block (`withStartingHp`); an `hp: { current, max }` of the request wins. `patch` takes
  `hp: { current, max }` (`null` takes them away); for a token made from a character they are the sheet's: only
  `current` may change (`0` up to the sheet's maximum, which `max` must repeat), and it is written on the sheet by
  `character_set_hit_points` after the token is saved (`400 invalid_request` for anything else). Every `board/*`
  answer carries `hpCurrent`, `hpMax` and `hpState` on its tokens: the game master gets the numbers of all of them;
  players get the numbers of the party and only the state of anyone else. The tokens of a character read their hit
  points off the sheet whenever a board is loaded (`withSheetHitPoints`); a sheet that cannot be read leaves them with none.
- **Conditions.** `patch` takes `conditions` (the whole list of ids of the profile's conditions, each once, exhaustion
  not among them: a token counts it in levels) and `exhaustion` (0 to 6). The server keeps the ids in the order of the
  profile and answers `400 invalid_request` for one the profile does not have. Only the game master sets them; a token
  with copies, or a copy, answers `409 token_linked`. Every `board/*` answer carries `conditions`, `exhaustion` and
  `deathSaves` on its tokens, and players are told the conditions of every token they are shown, a disguised one too.
- `place-many { boardId, version, tokens: [...], ignoring?: [tokenId] }` (1 to 40 tokens of the shape of `place`): what a paste
  sends. `ignoring` names tokens of the board that a cut is taking away (up to 40): they are not in the way of the new ones. All are placed or none (`422 out_of_bounds`, `422 cell_occupied` also against the tokens of the
  same batch, `409 board_full` if the board would pass 300). The sight is worked out once with all of them
  there and the board moves **one** version, so the fog clears at once. It answers `{ version, tokenIds,
  tokens }`. No `p_schema_version` is passed: it never writes `board_secrets`, as the tokens carry no light.
- **Tokens from the cast.** A token of `place` or `place-many` may be `{ characterId, x, y }` and nothing else (the
  rest of what is sent is not read). The character must be cast in a seat of the campaign (`seat_characters`),
  or `422 character_not_cast`, and must not have a token on the board yet (a token of any side counts, except
  one that `ignoring` names), or `409 character_on_board`. The server reads the sheet with the service role, never
  opening the RLS of `characters`: the label is the name, the side is `party`, the category is medium (small for a
  species that can only be small), the speed is the derived one in feet (`srdTokenTraits`) and `darkvision_feet`
  comes from the species or lineage. The owner is the person of the seat (`seat_characters` →
  `campaign_seats.user_id`) and must still be a `player` of the campaign (`422 owner_not_player`); for a seat of
  the AI it is the game master of the campaign, so that the companion has the party token it
  needs. The player moves their own token like any other.
- `activate { boardId }`: only the `gm` (anyone else is told `404 board_not_found`). Makes it the board the
  group plays on and answers `{ boardId }`; it takes no version. While it is not the active one, `view-as`,
  `move` and `door` tell a player `404 board_not_found` for a board, as the database does for a read.
- `transfer { boardId, version, fromBoardId? }`: only the `gm` (anyone else is told `404 board_not_found`). Takes the party to
  the board named, which must be at `version` (`409 stale_version`), from `fromBoardId`, the board the group is
  on, if it is another board of the same campaign that holds a real party token (an owner or a character);
  otherwise from the board of the campaign that holds one and was touched last (the table has usually been
  moved to the new board by `go-to-map` first, so the web names the board it was playing on before). `409
  no_party` if no other board holds any. The party is
  every token with side `party` that is no copy, and the copies of them. They are moved, not remade: the tokens
  keep their ids, so size, owner, character, hidden flag, darkvision, light, cover and copies (`token_secrets`)
  go with them, and the lights of the map that they carry move to the new map. They are placed around the
  centre of the new map on the free cells nearest to where the formation puts them (`409 no_room` if there is
  none; the ground is not judged, as in a paste). Nothing of the new board is taken off, the
  ownerless party tokens a library map brought included (they cannot be told from others), and the party goes
  around them; the board of origin is never one that holds only those. A light that moves is put on the cell
  its carrier arrives at. A character that is already on the new board is `409 character_on_board`, and past 300 tokens it is
  `409 board_full`. The write is `board_apply_transfer`: both boards are locked (lower id first), each version
  is checked (`40001`) and moves once, the party's sight of both boards is recorded, all in one transaction.
  Answers `{ fromBoardId, moved, elsewhere, version }`: `elsewhere` is how many other boards still hold some
  of the party, and `version` that of the new board. A function that does not have the
  route answers `404 not_found` and the web shows a generic message; a web that does not call it changes nothing.
- `remove`: the light the token carried is taken out of the whole map in the same step, and so are its
  illusory copies if it has any.
- **Fog brush.** `fog { boardId, version, cells, mode }`, only the `gm` (a player of the campaign is `403 forbidden`;
  anyone else, or a player on a board that is not active, is `404 board_not_found`). `cells` are `[x, y]` pairs, 1 to
  1800 of them (a 60 by 60 map is two requests), all inside the map (`422 out_of_bounds`); `mode` is `cover` (the
  party forgets the cells) or `reveal` (they become explored). A map without fog is `400 invalid_request`, and so is
  any body that is not that. A reveal only sets the explored bit: the cells are never in sight, so they show no foe
  and no trap, and a secret door stays the wall that players are shown. What a token sees now is seen again
  whatever was covered, and the next sight written adds it back. The stroke is a change of cells, not of the
  version the screen saw, so `version` is only accepted for older callers: the handler judges it against the
  version it reads itself, and when the board moves between the read and the write it reads and writes once more
  (`409 stale_version` after the second try). A stored fog row that exists and cannot be read for the size of the
  map is `500 unavailable` and is left alone, never wiped. The write is `board_apply_fog`: under the lock of the
  board it **replaces** the memory of the party (it does not union, which is what lets it forget) and moves the
  version once. A stroke that changes nothing writes nothing and answers the current version. The answer is
  `{ version }`.
- **Illusory copies** (Mirror Image, a Simulacrum, a double). `copy { boardId, tokenId, version, count }`,
  `count` from 1 to 8, only the `gm`. Each copy is the token again in every column a player can read (label, side,
  owner, character, size, category, speed, darkvision, light, `hidden`) on the free cell nearest to it
  (`409 no_room_for_copies` if the board has not room for all of them, `409 board_full` past 300 tokens).
  Which token a copy is of lives only in `public.token_secrets` (`copy_of`), a table nobody signed in can read.
  Players are always answered with the tokens in order of id. The answer is `{ version, tokenIds, tokens }`; the tokens of the `gm` carry `copyOf` and those of every
  other answer carry `copyOf: null` (`tokensFor` strips it for a player and for `view-as party` or of a person).
  A copy cannot be copied, nor can scenery (`400 invalid_request`). A copy looks at nothing: the sight of the
  party is worked out from the originals alone (`viewers` on the screen too), so a copy neither clears the fog nor shows a foe. A player who
  moves a copy is told `not_your_token`, as for a token that is not theirs.
  `patch` of a token that has copies, or is one, is `409 token_linked` (a difference would tell them apart).
  `remove-copies { boardId, version, tokenId? }` takes the copies of that token (original or copy), or all
  the copies of the board without `tokenId`, in one write, one version (`board_apply_remove_many`); no copy
  is `404 token_not_found`. The scene of the game master's AI lists them apart, as data, under
  "Secrets of the game master"; a companion reads the scene as a player does.
- **Disguises.** `disguise { boardId, tokenId, version, label, side }`, only the `gm`: the group is shown
  the token as `label` (a clean name of 1 to 40 characters) and `side` (`foe` or `neutral`, never the party or
  scenery). Only a `foe` or a `neutral` with no character, no copies and not a copy wears one
  (`400 invalid_request`, `409 token_linked`); a cover equal to what the token is, is `400`, and the cover it has
  already writes nothing. `public.tokens` holds the cover (what players read, by RLS, by realtime and by every
  answer), and the truth lives in `public.token_secrets` (`real_label`, `real_side`). The answers to the `gm`
  carry the truth as `label`/`side` and the cover as `cover`; `tokensFor` replaces the face of the token by
  its cover for everyone else and answers `cover: null`. `reveal { boardId, tokenId, version }` writes the truth
  back and drops the secret. `patch` cannot change the name or the side of a disguised token (`409 token_linked`),
  and a disguised token is not copied. The sight of the party is worked out with the truth: a foe and a
  neutral are watched the same way. The scene of the game master's AI lists the token as the party sees it and,
  under "Secrets of the game master", the truth, quoted.
- `patch`: at least one of the four. `ownerId` (a `player` of the campaign, or `null` to take it away) only
  fits a token that is of the party once the change is made (`400 invalid_request` if not; `422
  owner_not_player` for someone who is not a player); a token that leaves the party loses its owner. A
  token cannot become, or be made, hidden while it is of the party. Asking for what already is writes
  nothing and answers the board's version.

Errors carry a short code and nothing else: no message, table or provider name. Failures are logged
nowhere with data in them. Rate limits are the platform's; a board has at most 300 tokens and a campaign
20 boards. A token that is hidden or unseen still blocks a cell, but a player is only ever told
`move_blocked` for it, whatever it is and wherever on the path it stands.

## The `assets` function

Files go to a private Cloudflare R2 bucket (EU jurisdiction), never through Supabase. The function
speaks to R2's S3 API with URLs it signs itself (`src/server/assets/s3Presign.ts`, AWS Signature
Version 4 with `crypto.subtle`, no SDK; region `auto`, service `s3`). The route is the last part of the
path and every route is a `POST` with the person's JWT:

- `upload-url { kind, type, bytes, width, height }` checks the type (WebP or JPEG only), the size
  (image at most 600 KB, portrait at most 60 KB) and the quota (300 files and 100 MB), forgets the
  person's uploads older than an hour that nobody confirmed, writes a `pending` row with the key
  `u/<owner>/<id>.webp` (or `.jpg`) and answers a `PUT` URL of five minutes. `Content-Type`,
  `Content-Length` and `Cache-Control` are signed, so R2 refuses a body that does not match. The key
  is never taken from the request.
- `confirm-upload { assetId }` does a `HEAD` and reads the first 16 bytes of the object. If the size,
  the type or the magic bytes do not match what was announced, it deletes the object and the row.
  Otherwise the row becomes `ready`.
- `sign { assetIds }` (at most 50) answers a read URL for each ready file the person may see and says
  nothing about the others. The URLs are signed at the start of the hour for two hours, so they are
  the same all that hour (the browser cache works) and always have at least an hour left.
- `delete-account {}` deletes every object under `u/<owner>/` and then the account itself, with the
  service role (`public.delete_account_of(uuid)`, executable by `service_role` only). Rows, profile,
  campaigns and audit log entries go with it. It is the only way to delete an account. If the storage
  fails the account stays; if the database fails the objects are already gone and the same request
  finishes the job. Both failures answer `unavailable` (500) with no detail, and nothing is logged.
  The account page calls it; the browser only signs out locally afterwards.

On each cold start the function makes one real request to the bucket (a list of one key), off the
request path, and logs one line with `console.error`: `R2 check: ok`, `R2 check: <VARIABLE_NAME>`
(`R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` or `R2_BUCKET`) or `R2 check: unknown`.
Nothing else is logged (no values, URLs or request data), nobody can trigger it, and it never changes
an answer. Read it in the function logs on every deploy.

Secrets (Edge Functions, Secrets): `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_ACCOUNT_ID` and
`R2_BUCKET`. The endpoint is `https://<R2_ACCOUNT_ID>.eu.r2.cloudflarestorage.com`. If one is missing
the function fails at startup and logs `missing <NAME>`; no value is ever logged or answered.

The size and the type the browser says are never trusted: the server decides the key, the limits and
the quota, the database repeats the quota in a trigger, and the object is checked after it is
uploaded. `width` and `height` are the browser's own figures (bounded to 1..2560) and are only used
to place the picture.

## The `gm` function

`POST /functions/v1/gm` with the person's JWT and `{ campaignId, boardId, input? }` (`input` is what
the person said, at most 500 characters; the body is at most 16 KiB, room for the corrected text of an approval). It plays one turn of the game
master, the AI, on a board. Only a `gm` of the campaign (the owner is one) may ask; anyone else, a
board of another campaign or a campaign without a scene gets `404 not_found`, so the answer says
nothing about which.

Each turn is a loop of at most **4 steps** (`DEFAULT_TURN_LIMITS`):

1. The spend caps are checked first (`checkBudget`, UTC day and month, with an estimate of 50 000
   micro-USD for the call). Over a cap: `429 out_of_budget` with `scope` `daily` or `monthly`, and
   the model is not called. A ledger that cannot be read is `500 unavailable`.
2. The model is asked (`GameMasterAI`, the scripted one until the Bedrock adapter lands) with the
   scene from the context source and the catalogue of 13 tools. The call is recorded in `ai_calls`:
   tokens, cost and duration, never text. A ledger that cannot record is logged with a fixed code
   and does not stop the turn.
3. The narration is validated (`validateNarration`) and each tool call too (`validateToolCall`), at
   most 8 calls per answer; the rest answer `too_many_calls` and are not run.
4. Valid calls run in order through the same use cases a person goes through, as the game master
   (`move_token` finds the route and calls the move handler; `request_roll` calls the roll
   handler). Everything that went wrong, with the code and for validation the reason, goes back to
   the model in the next step as a `turns` block, so it can correct itself. Tools with no use case
   yet (`roll_passive`, `update_sheet`, `remove_token`, `grant_xp`, `give_item`) answer
   `not_available_yet`. `spawn_token` puts somebody who shows up in the story on the board, through the handler that places
   tokens: near the cell it names, made from the creature it names (a foe always has one), and never with the name of a token of the board. The tools of a fight (`apply_damage`, `heal`, `set_condition`, `stabilize`, `creature_roll`, and
   in a combat `attack`, `force_save`, `take_action`, `start_combat` and `end_combat`) go through the same use cases as the
   `combat` function (see there), written as the AI (`ai_gm`, or `companion` with its seat), never as a person. The key of
   each call is derived from the key of the step, the step and the index of the call, so a retried step does not roll or spend
   twice. `apply_damage` takes the amount as it is (no resistance is applied again); out of a combat it and the others write
   their `combat_effect` line through `board_apply_effects`. `start_combat` begins the combat without settling its first
   turn (the step that began it still has the lease): whoever calls it must then settle the turn with `AiCombat.settle`.
5. The turn ends when an answer has valid narration and no tool calls (`done`), after 4 steps
   (`max_steps`), or when 60 s have passed since the turn began, checked before each new step
   (`time_budget`; a Edge Function may answer for 150 s, and one model call must give up within
   30 s). If a later step fails (`unavailable`, `out_of_budget`, `invalid_reply`, `timeout`), the
   turn ends with that as `stop` and keeps what was already done; only a failure in the first step
   is an error of the request (`500`, `429`, `502`, `504`).

The answer is `{ actor: 'ia', steps, stop, blocks, refused?, spoke, tools }`: the narration blocks, one
`Spoke` event per speech block, `refused: true` when the narration of any step was refused (so that a
turn with no blocks that was refused is told from one that chose to say nothing; it is left out
otherwise), and a report per tool call (`id`, `name`, `ok`, `data` and, on
failure, a short `code`). What only the model should read (the reason a call was invalid) never
leaves the server. Moves and rolls are saved as they happen, so each tool call is its own write;
a turn is not atomic. Two turns at once are not serialised: the board version protects the moves.

What the Bedrock adapter read from the text of the model is logged with a fixed code and never the
text: `narration_read: <code>`, and `narration_refused: <reason>` when the validation refuses it.
The text items of a reply are joined with a new line, and then:

- A companion's text is read as follows, the first rule that fits winning. A text with nothing but blanks
  is `empty`: no blocks. The whole text, or the whole of a fence that is all of it, is a JSON list:
  `json` or `fence`. The whole text is a lone block (an object with a `kind`): `object`, a list of
  one. The whole text is JSON of another kind (`null`, a number, a string, an object with no `kind`):
  `refused:unparsed`. Otherwise every list of blocks and every lone block that is found in the text,
  in order, is one narration: `slice` when only blanks are left of the text, and `slice+rest` when
  words or fence marks were left out, which are dropped and not narration. A bracket pair that is
  not blocks (`[1d20]`) is skipped. If a bracket never closes, nothing is taken, since a part of a
  list that was cut off must never be shown as the whole: it is `refused:unparsed` if the text
  looks like blocks (it has a `{` or a `"kind"`), and `prose` if it does not. Text that has no
  list of blocks and does not look like blocks is `prose`, and is one narration block of that text.
  The text is read in one pass.
- The game master's text is read strictly: a JSON value, `json`, which the validation judges, or
  `refused:not_json`. Prose of the model never reaches the table.

The reply carries `refused: true` only when the code refused the narration of some step; otherwise
it has no `refused` key. The current client reads a missing key as false. A client from before
the key existed reads an answer without it as it always did, but rejects one that carries
`refused: true` (as an unreadable answer), and that happens only on a turn that was refused.

The web app reads it with `GmGateway` (`src/infrastructure/supabase/supabaseGm.ts`), and
`gmErrorMessage` has the text for each error.

### The `draft-dossier` action

`POST /functions/v1/gm` with `{ action: 'draft-dossier', campaignId, request, players: { count, levels } }`
asks the AI for the dossier of a campaign (E6.1): `request` is the game master's wish in their own
words (at most 500 characters) and `levels` the level of each of the `count` characters (1 to 20, at
most 12 people). The rule profile and the table's settings (lines, veils, play mode and romance) are
never sent: the server reads them from the campaign, as it does for a turn. The body is under the same
16 KiB as a turn's. Only a `gm` of the campaign may ask, anyone else, and a campaign that is not there,
gets `404 not_found`, and a profile the compendium does not have is `400 invalid_request`. The answer
is `{ dossier }`, which fits the limits of `parseDossier`; the draft is not saved.

- The model (`TextModel`: Sonnet 4.6 through Bedrock, or Claude Code or Ollama in the bridge) gets
  the table's settings (`renderTableSettings`, with the lines and the veils quoted), the party, the
  creatures of the profile up to one challenge rating above the best level, and the request quoted as
  data. It answers JSON only, with Spanish texts in inclusive language, and is asked for a short
  dossier (4 to 5 scenes, 3 to 4 items elsewhere, texts of 60 to 120 characters: about 5 000
  characters, 2 000 tokens).
- The answer is read as JSON or else cut to the object between its first `{` and its last `}`, the
  ids that are not UUIDs (or repeat) are made on the server, and it goes through `parseDossier`.
  Every `foes` must be `N × Name`, separated by `; `, with a Spanish name of the creatures offered
  (those up to that challenge rating, not the whole index). A draft that fails is asked for **once**
  more with the problems and the previous answer; if that one fails too the answer is `502
  invalid_draft`. An answer cut off by the token limit is `502 invalid_reply` and is not asked again.
- The spend is **reserved**, not only checked. Before each call the function books its estimate
  (100 000 micro-USD) with `ai_reserve`, which checks the daily cap of the person and the monthly cap
  of everybody and inserts the row, marked `estimated`, in one transaction under an advisory lock, so
  50 requests at once cannot all pass a cap that together they would break. After the call
  `ai_settle` puts the real usage in that row (`role = 'tool'`). A call that fails or times out keeps
  its estimate: the money may well have been spent. The turns of the game master and of the
  companions reserve the same way before each model call and settle it with `ai_settle`, under the
  role `gm` or `companion` (the dossier and the companions' drafts settle as `tool`).
- A call gives up after 70 s and writes at most 3 000 tokens, so the two of them fit in the 150 s of
  the function. The errors are `out_of_budget` (with `scope`, `daily` or `monthly`), `unavailable`,
  `invalid_reply` and `timeout` as for a turn.

How the web app words a failure of the AI (`src/application/ai/aiFailure.ts`, one classifier for
the turn, the copilot, the companions, the dossier and the maps): `out_of_budget` is a spent budget.
It says when it comes back if the answer has a `scope`, which every reply of the AI carries (the
turn, the proposal, the companions' turns, the drafts); a client that reads none says «más tarde».
`unavailable` is an AI that cannot answer now, `network` a request that never arrived, and the rest
(`timeout`, `invalid_reply`, `invalid_draft`...) a failure of the moment, worth asking again. The
server has no code of its own for an AI that is not configured: it answers `unavailable`. Two codes
exist only in the client: `not_configured` (no Supabase here, so no AI) and `bridge_down`
(`VITE_GM=bridge` and nothing listens, or the dev server has no token yet: the AI is set up but the
bridge does not answer; its message adds the hint to run `npm run gm:bridge` only in `npm run dev`).
A `502`, `503` or `504` without a code (a gateway with no function behind it) is also read as
`unavailable`.

The web app reads it with `CampaignWriter` (`src/infrastructure/supabase/supabaseCampaignWriter.ts`;
`createBridgeCampaignWriter` when `VITE_GM=bridge`), and `Services.writer` holds it.

### The `draft-map` action

`POST /functions/v1/gm` with `{ action: 'draft-map', campaignId, request }` asks the AI for a simple map
of a place (E6.3): `request` is the place in the game master's own words (at most 400 characters, so that even with 4-byte characters it fits the 2 KiB of the body; the
dossier screen sends the name and the description of a place, never its secret). As with the dossier,
only a `gm` of the campaign may ask (anyone else gets `404 not_found`), the table's settings are read
from the campaign, and each call is **reserved** and settled with `ai_reserve` and `ai_settle`
(`role = 'tool'`, estimate 50 000 micro-USD). The answer is `{ map: { name, schemaVersion, data } }`,
the columns of a stored map without its background, and nothing is saved.

- The model never writes cells. It describes the place as a `RoomPlan` (`src/domain/board/plan`):
  `name`; `ambientLight` (`dark`, `dim` or `bright`, `dim` by default); `rooms`, 1 to 12 rectangles
  `{ id, name, x, y, width, height, material? }` (corridors are rooms 1 or 2 cells wide; `x` and `y` from 0 to 60,
  sides from 1 to 30, one line of up to 40 characters for the name); `doors`, up to 24
  `{ from, to, state }` with `state` `closed`, `open` or `locked` (`closed` by default); and `lights`, up
  to 16 `{ room, kind, x?, y? }` with `kind` `torch`, `lantern`, `candle` or `light-spell` (the middle of the
  room when there is no cell).
- `material` is what the floor of a room is made of: `stone`, `cobble`, `dirt`, `grass`, `sand`, `wood`,
  `carpet`, `cave`, `mud`, `ice`, `snow` or `shallow` (never deep water or lava). It is never a reason to
  refuse a plan: a missing or unknown one is guessed from the name of the room (`materialForRoomName`), or
  left as plain floor.
- `parseRoomPlan` reports every problem at once: figures out of range, repeated ids, rooms that cover
  each other, a plan more than 58 cells across, a door between rooms that share no wall, a repeated door,
  a light outside its room, and rooms that cannot be reached from the first one through the doors.
- `buildMapFromPlan` then works the map out, with no model: the plan is moved to leave a cell of margin,
  the floor of each room is its material, with the rule that comes with it, or normal terrain, and the rest is impassable, every border between a room and
  anything else is a wall, each door takes the middle of the wall its two rooms share, each room is an
  `area` zone with its name and each light takes the preset of its kind. `assertGridMap` checks the
  result, so the map is one the editor opens. There are no tokens.
- A plan that fails is asked for **once** more with the problems and the previous answer; the second
  failure is `502 invalid_draft`. The errors are those of the dossier.
- `secrets: true` in the body (off when it is left out) asks for traps and secrets. Without it the prompt is
  the one of every map and whatever the model writes of them is ignored. With it the plan may also have
  `secrets`, up to 6 `{ room, kind, trap?, text, dc }`: `kind` is `trap` (with the id of a trap of the SRD
  catalogue, `srdTraps.ts`; an unknown one drops the entry with a warning) or `secret`, `text` is what whoever
  finds it is told (up to 160 characters) and `dc` goes from 1 to 30. The program chooses the cell (never a door,
  a prop or another secret, seeded by the name of the plan) and a trap gets its saving throw and damage from the
  catalogue. Doors may carry `secret: true`: they become `secretDoor` edges with a `secret` zone of DC 15 on
  their two cells, and never count for «every room is reachable». Nothing of this reaches players: zones and
  secret doors are cut by `projectMapForPlayers`.

The web app reads it with `CampaignWriter.draftMap`, as it reads the dossier. On the dossier screen each
place has a «Generar mapa» button: while the AI works the screen says so, and when the map arrives it is
kept as the local draft of a map that was never stored (`NEVER_SAVED`) and the editor opens it,
unsaved. Saving creates the map in the game master's library.

### The `draft-companion` action

`POST /functions/v1/gm` with `{ action: 'draft-companion', campaignId, concept, level }` asks the AI
for a companion that it will play beside the people (E7.1): `concept` is the game master's idea in
their own words (at most 300 characters) and `level` goes from 1 to 20. As with the dossier, only a
`gm` of the campaign may ask (anyone else gets `404 not_found`), the profile, the lines, the veils and
the play mode are read from the campaign, and the call is **reserved** and settled with
`ai_reserve` and `ai_settle` (`role = 'tool'`, estimate 50 000 micro-USD). The answer is
`{ companion: { character, personality } }` and nothing is saved.

- The model only chooses the identity and the build: name, gender, species, class, subclass,
  background, alignment, order of the abilities, the two increases, the class skills and the
  personality (traits, ideals, bonds, flaws, fears and a line about the group, up to 280 characters
  each, cleaned with `removeUncleanText`). The ids must be among those the prompt lists.
- The rest is derived by the same engine as the wizard (`createWizardReducer`, `validateDraft`,
  `buildCharacter`): `fillDraft` takes the first valid option for every other choice, and for a level
  above 1 `levelUpTo` applies one level at a time with the level-up engine (fixed hit points, the
  subclass the model chose or the first one, the first valid options). A draft that fails is asked for
  **once** more with the problems; the second failure is `502 invalid_draft`.
- Saving is `add_ai_companion(p_campaign, p_character, p_schema_version, p_data) returns uuid` (gm
  only, `42501`; data that is not a sheet of schema 1 with a name, `22023`; at most 3 companions per table, `54000`). It creates the
  character, owned by the gm, with the profile of the campaign, and fills a free `ai` seat or adds
  one (the 8 seats limit still applies). The personality is kept in `characters.data.personality` with
  the sheet, so it is exported and deleted with the character; the fears go after the flaws and the
  line about the group in the relationships.

### The turn of a companion

A companion plays only inside the round (see «The `advance` action»); there is no action to ask for one
by hand. The turn is `playCompanionTurn` and it is billed under the role `companion`. The companion reads
`buildCompanionContext`: its own instructions, the table's settings and rules, its sheet and its stored
personality (quoted as data), the rest of the party (the other companions marked `AI companion`), the
scene as the party sees it and what the person said, but never the dossier. It is offered only
`move_token` and `request_roll`, and only for its own token and character.

The web app reads it with `CompanionWriter` (`src/infrastructure/supabase/supabaseCompanionWriter.ts`),
and `Services.companions` holds it. The stored personality and the rules of play of a companion are
put in front of its turns by `buildCompanionContext`.

Two screens use them (E7.2), only for the game master of a table the AI runs or helps to run:

- On the campaign page, «Compañeros IA» asks how many companions (up to the room left of the three)
  and an idea for each, drafts them one at a time at the level of the party, and shows the sheet and
  the personality. Nothing is saved until the game master presses «Aceptar» (`add_ai_companion`);
  «Otra idea» drafts the same idea again.
- At the table the companions play with the round (see «The `advance` action»), one each after the game
  master's answer. What they say and do goes to the record of the table.

### The `advance` action

`POST /functions/v1/gm` with `{ action: 'advance', campaignId }` goes the round of a table one step on
(F3). Any member of the campaign may ask; anyone else gets `404 not_found`. It answers
`{ ran: 'gm' | 'proposal' | 'companion' | 'none', next: 'run' | 'wait' | 'idle' }`.

The round is kept in `turn_states` and moves only through three functions of the database
(`claim_turn_step`, `finish_turn_step`, `fail_turn_step`), each of them a single transaction under the
lock of the record of the campaign. One request does one step:

1. `claim_turn_step(campaign, lease_seconds)` hands out the next step, or nothing if there is none,
   somebody else holds it, or it waits for a retry (`ran: 'none'`). The lease is 150 s in the `gm`
   function (what an Edge Function may run) and 300 s in the local bridge. A step whose lease runs out
   counts as a failed attempt.
2. The step is played as the **owner of the campaign** (`owner_id`) and with their budget, whoever
   asked, on the active board of the campaign. The scene reads the last 30 lines of the record
   (`RoundLog`): up to `answering_upto` and with what only the game master sees, for the game master's
   step, and all those visible to everybody for a companion's.
   The scene also carries the summaries of the sessions before (F7): up to ten of the newest closed sessions whose
   summary is `ready`, oldest first, in the cached prefix after the dossier, quoted one by one as data and never as an
   instruction, within `SUMMARIES_TOKENS` (4 500 estimated tokens: the newest whole, the older ones left out when they do
   not fit). The game master reads its own summary (`summary_gm`, or the group's for a session that has only that one) and a
   companion reads only `summary`: the two are read by different `select`s, so a companion never asks for the other column.
   The board query also embeds `game_sessions(number)` of the campaign; with none, no other query is made and the
   context is the one it always was. With some, a turn costs one more small query (at most ten rows, from the index
   `(campaign_id, number)`), and the prefix of the prompt changes only when a session is closed or corrected.
   - `gm` and `gm_mode` `ia` (`ran: 'gm'`): `playGmTurn`; its blocks become `narration` lines and
     `speech` lines (token and name, as a proposal names its speakers) written as the AI game master.
   - `gm` and `copiloto` (`ran: 'proposal'`): `proposeGmTurn` keeps a proposal and the step finishes with
     its id and no lines; the round waits in `gm/review` for the game master to approve or discard it.
   - `companion` (`ran: 'companion'`): `playCompanionTurn` for the character of the seat, with its lines
     written as `{ companion, seat }`.
   The rolls of the step are written to the record by the same actor, never by the owner.
3. `finish_turn_step` adds the lines and moves the round in one transaction; `fail_turn_step` records the
   failure. `out_of_budget`, `no_board` (no active board, no scene, or a companion with no character
   there) and `not_configured` are never retried; `unavailable`, `timeout` and `invalid_reply` are, up to
   three attempts, 10 s and then 30 s apart. A turn whose narration the code refused whole is
   `invalid_reply`; a step that throws is `unavailable`.

**In a combat** the claim also says `combat: {combat_id, round, position, kind}` and the kind decides before `step` does:
- `foe` (a slot of the game master) and `companion`: the step plays the turn with the tools of a combat; the tools that act
  with a creature (`move_token`, `attack`, `force_save`, `take_action`, `creature_roll`) work only with the creatures of that
  slot and only while the combat is still on that turn and that combat (`turn_moved`, `not_your_turn`). After `finish_turn_step`,
  in the same request, the server passes the turn (`AiCombat.endTurn`, keyed by combat, round and position: asking twice passes
  once). With the copilot a `foe` is a proposal and the turn waits for its approval; the turn is not passed here.
- `answer`: the game master answers the person in turn; it acts with any creature and the database gives the turn back.
- `close`: the turn is over and only has to be passed on, with no model, no scene and no budget, in any mode. It lets go of its
  lease first and then passes the turn. If the turn does not move (the pass failed or the combat did not move on) the answer is
  `next: 'wait'`, so that no browser asks again at once; the next claim is the same `close`.
- A step that fails with no tries left loses the turn (the database marks it done), and the next request is a `close`.
- A step that began a combat (`start_combat`) and the first turn of that combat: see «The AI starts a combat».
- Every step has a key (`step:<campaign>:<round of the table>:<kind>:<seat>`), the same on every try; each call is named
  `<key>:<step of the loop>:<place>`. A call made again on a retry is answered `replayed` with a note that tells the model that
  it already happened and that what stands is what is in the record; the scene of a retry is read again, so it includes it.

#### The AI starts a combat

`start_combat` is in both catalogues of the game master (in play and in a combat, where it adds creatures); companions never
have it. A step that called it (`advance`, or a proposal the copilot approved) is followed, after its `finish_turn_step`
(or after a failure or a lost lease: the combat exists whatever happened to the narration), by `AiCombat.settle` with the key
`settle:<combat>`, which rolls the initiative's first pass, in the same request. Any `combat_advance` before `finish` would drop
the lease and lose the narration, so nothing passes the turn earlier. `settle` never passes a turn the person in it still has.

A close that moved the turn answers `ran: 'gm'`, not `none`: `useTurn` stops on `none` without looking at `next`, and no screen
is eager in a combat (`combat_enter_turn` clears `opened_by`), so the next slot would wait the 10 s of grace. The screen that
did the act asks at once through `TurnView.pushOn()`: the copilot after approving, and `retry` and `endAnswer` after
they were accepted. The combat panel (`useCombat`) must call `turn.pushOn` after `endTurn` and `start` too, or a turn passed to
an AI or companion slot waits the grace on every screen.

`next` says what the caller does after the step, from the position the database answered: `run` when
there is more work for the AI right now (the round is with the companions, or the game master's step is
due for a retry), `wait` when the round waits for a retry time, for a step in somebody's hands or for a
person (`review`, `person`), and `idle` when it is the players' turn.

The table screen drives the round (`src/ui/table/useTurn.ts`, `src/application/table/turnDriver.ts`). It
reads `turn_states` (the columns granted to a member, `TURN_COLUMNS`) when the table sends a notice of kind
`turn`, and every 5 s (30 s with notices live) while the page is on screen. If the AI has work, the screen of
whoever opened the round, and that of whoever was just answered `next: 'run'`, calls `advance` at once and again
while it answers `run`; every other screen only watches, and calls after a random 1.5 to 3 s once the work has
waited 10 s after the lease ran out, after the retry time, or after the round last moved. The lease and the
database make it one step at a time whoever calls. Opening the table again picks the round up where it is.
A step that fails as `not_configured` (no model wired, as with `VITE_GM=off`) shows «La IA no está
disponible aquí» and the screen does not call again. The banner above the chat says whose turn it is; «Reintentar»
calls `retry_turn` and «He terminado de responder» calls `end_gm_answer` for the round on screen. The web calls the
function through the same client as every other action, so with `VITE_GM=bridge` it goes to the local bridge. The
trigger that opens the round from a message ships with this screen (migration `20270601000000_turn_open_on_action`).

### With a copilot: proposals and the `approve_proposal` action

At a table whose `gm_mode` is `copiloto` a turn publishes nothing and runs nothing. The model gets
**one step**; its narration (validated as usual) and its valid tool calls, which are not run, are
stored in `gm_proposals` as a pending proposal, with the labels of the tokens they mention
(`names`). The budget is reserved and settled as for any turn. The answer is
`{ ok, actor: 'ia', proposed: true, proposalId, steps, stop }`. An answer with neither narration nor
calls is `502 invalid_reply`. A new proposal discards the one that was waiting (one pending per
campaign, enforced by a unique index).

`gm_proposals` is readable only by a gm of the campaign (RLS) and is written only by the function's
service role (`create_gm_proposal`, `approve_gm_proposal`). `discard_gm_proposal` is the only RPC the
gm calls directly, and `gm_proposal_waiting` tells any member whether one is pending, never what is
in it, so the players see «El máster está pensando…».

`POST /functions/v1/gm` with `{ action: 'approve_proposal', campaignId, proposalId, texts? }`
approves it. `texts` replaces the text of each block (same count, validated as a narration against
the speakers of the proposal). The approval marks the proposal approved, publishes the blocks to
`table_narrations` (readable by the whole table, with only the names of whoever speaks) and, in the
same transaction, to the record of the table: a `narration` event for each narration block that stays and a
`speech` event (`{token_id, name, text}`) for each speech block, as the gm who approves and visible to all, and
then
runs the stored calls as the gm, each validated again, through the same tool runner as a turn. The
answer is `{ ok, tools }`. A proposal that is no longer pending, or a person who is not the gm, gets
`404 not_found`.

The web app uses `CopilotGateway` (`Services.copilot`): `CopilotPanel` for the gm and
`NarrationLog` for everyone; `NarrationLog` hides the narrations that the record already tells (the same
instant as a `narration` or `speech` event of a person), so a table that reads the record shows each one once. If the round
of the table waits for the proposal (`turn_states`), approving it hands the round to the companions and
discarding it leaves the answer to the gm in person. Proposals and published narrations are not part of the data export.
The table does not ask for a proposal by itself yet: the gm does, from the panel.

### Playing the game master locally

For trying the turn without Bedrock, a development-only bridge plays the whole turn on your machine
with the same code as the function (`composeGm`), swapping only the model: Claude Code (`claude -p`)
or an Ollama model. It uses the Supabase project's service role key, records no spend (the models
are free), listens on `127.0.0.1` only, and nothing of it is in the published build.

1. Copy `.env.bridge.example` to `.env.bridge` (git-ignored) and fill in `SUPABASE_URL`,
   `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` and `GM_BRIDGE_MODEL`: `claude-code`, or
   `ollama:<model>` (Ollama is expected at `http://127.0.0.1:11434`). `GM_BRIDGE_PORT` is optional
   (8787).
2. Terminal 1: `npm run gm:bridge`. It writes a random token for this run to `.gm-bridge-token`
   (git-ignored, mode 0600).
3. Terminal 2: `VITE_GM=bridge npm run dev`. The page reads the token from the dev server and sends
   it as `X-Bridge-Token` with the person's JWT; the bridge accepts only the Vite dev origins
   (`localhost:5173`, `127.0.0.1:5173`). `VITE_GM_BRIDGE_URL` overrides the bridge's address.

### The `summarise-session` action

`POST /functions/v1/gm` with `{ action: 'summarise-session', campaignId, number, retry? }` writes the two summaries of a
closed session (F7, `docs/database.md` «The sessions of a campaign»). Only the game master of the campaign may ask
(`campaign_members.role = 'gm'`, also when the AI runs the table); anyone else, and a session that does not exist, gets
`404 not_found`. It is an action of `gm`, not a function of its own, because it needs what `gm` already holds: the text model,
the spend ledger with its caps and the composition the local bridge shares. The web asks for it as soon as the session is
closed (once, with the same client as every other action), and the game master can ask again from the table.

It answers `{ status }` with `ready` (both texts written), `empty` (nothing was said: no call to a model), `failed` (with
`reason`: `out_of_budget` and its `scope`, `unavailable`, `timeout`, `invalid_reply`, `not_configured` or `too_long`),
or why nothing was done: `busy` (another request holds the lease, so two requests at once write one summary and pay once),
`by_hand` (a person wrote it: never overwritten), `settled` (written, empty, or failed and `retry` is not `true`: a failed
summary is never tried again by itself) or `open` (the session is going on).

- `claim_session_summary` hands the work to one request, with a lease of 150 s (300 s in the bridge); a `pending` summary whose
  lease ran out is claimed again by whoever asks next.
- The record is read apart for each reader (`session_summary_lines(..., 'group' | 'gm')`): the group's lines are only those with
  visibility `all`, the game master's are all of them. A twin line (the two versions the server writes when the group and the game
  master are told different names) counts once for each reader, so a disguise stays covered; a sealed roll that was never revealed
  is not in the group's text, not even that it was made. People are named as the characters of their seats, never by their
  account. Each line is cut at 500 characters (with «…») and quoted as a JSON string in the prompt, which says it is data.
- Two summaries, two separate sets of calls, each only from its own lines. A reader whose lines fit 40 000 characters (about
  13 000 tokens) takes one call. A longer one is split in parts, each summarised, and one more call joins them, at most 6 parts
  a reader, so a session makes at most 14 calls; one that would need more is not summarised (`too_long`, before any call) and
  the game master writes it. Every call books `SUMMARY_ESTIMATE_MICROUSD` (0.06 USD) in the ledger before it is made, under the
  same caps as the game master's turns, so one summary books at most 0.84 USD, and a typical one 0.1.
- Time: a call gives up at 30 s (`SUMMARY_CALL_TIMEOUT_MS`, with its own model in the function, which writes at most 1 200 tokens)
  and no more than 4 are in flight at once, for both readers together, so a summary does not eat the rate limit of a table that is
  playing. The 14 calls of the longest session go in four rounds: 4 × 30 s = 120 s, inside the 150 s lease and the 150 s that an
  Edge Function may run, so the work is never claimed again while it is still being paid. Once a call has failed, the ones that
  have not gone out are not made.
- A summary is asked to be about 1 200 characters (800 a part) in Spanish, in the past tense: what happened, who was met, what is
  pending. One that comes back over 3 000 characters is cut at its last whole sentence, or word; the table allows 8 000.
- If any call fails, neither summary is stored (a half would mislead): the state is `failed` with the reason and the game master
  asks again or writes it. `session_summary_edit` (an RPC for the signed-in game master, not an action) writes both texts by hand
  and makes the session theirs for good.

The bridge answers the `draft-dossier`, `draft-companion` and `draft-map` actions as well, with the same model and the same code. It answers `summarise-session` too.

Claude Code runs with no tools, no MCP servers, no settings and no saved session, in an empty
temporary folder, with the prompt on its standard input. `tests/architecture.test.ts` builds the web
app and checks that none of the bridge is in it.

#### The AI panel

With the bridge on, `http://localhost:5173/bedian/dev/ia` lists the last 200 model calls (newest
first; in memory only, gone when the bridge stops). Each one shows the model, the duration, the
tokens, the cache read and write, the error code if it failed, and what the same tokens would cost on
Bedrock with the production `PRICES` for Sonnet 4.6 and Haiku 4.5 (the local model itself costs
nothing). Expanding a call shows the request (each context block with its kind and whether it is
cacheable, and the names of the tools offered), the raw reply and the structured reply. The buttons
refresh the list, clear it, and export it as `ia-llamadas-<timestamp>.json`.

- The bridge serves the list at `GET /calls` and clears it with `DELETE /calls`, behind the same
  token and origin checks as the turn; any other method is `405`.
- The raw text is taken at the transport the bridge injects (the `stdout` of `claude`, the body of
  Ollama's answer), not from the adapters; each call has its own slot, so two turns at once do not
  mix.
- The route is registered only under the same `import.meta.env.DEV && VITE_GM === 'bridge'` gate as
  the bridge adapter, by a dynamic import, so it is not in the published build: the build test also
  looks for the panel's route, component, export name, styles and the `/calls` path.

## The `combat` function

`POST /functions/v1/combat/start`, `combat/act`, `combat/end-turn`, `combat/end`, `combat/hold` and `combat/view`, with the person's JWT. The rules
are `CombatPolicy` (`srdCombat` for `srd-5.2`); a campaign of a profile the function has no policy for answers
`unavailable`. The state is `public.combats` and `public.combatants` (see "The combat of a table" in `database.md`);
every change goes through `combat_begin`, `combat_apply`, `combat_advance` and `combat_finish`, which put their lines in
the record in the same transaction.

**`start`**: `{ campaignId, requestKey, tokenIds, surprised? }`, for the gm only (`forbidden`; a stranger gets
`campaign_not_found`). `tokenIds` are 1 to 100 distinct tokens of the active board and `surprised` is a subset of them.
Nothing else is taken from the request: the dice are the server's.
The function refuses a token that is down or dead (`token_down`; it never leaves one out in silence), needs a foe on its
feet (`no_foes`) and rolls one initiative for each group of identical creatures (same stat block, side and surprise,
all of the gm), at most 40 groups (`too_many_groups`, before any roll). Every die of a combat is rolled as the **owner**
of the campaign with keys derived from the `requestKey` (`uuidFromKey`), so the same request meets the same rolls, and
the id of the combat is derived from it too (`combat_begin` takes `p_id`): asking again for a combat that is already on
under that id continues it, and any other start while one runs is `combat_running` (409). A group the players do not
see rolls sealed (`gm` visibility). The order is 1..n by initiative, then modifier, then a draw. It answers
`{ combatId, ended: false, round, position }` after passing over what cannot act: a character that is dying rolls its
death saving throw as its turn begins, and the turn rests on the first slot that can act or has to save.

**Opportunity attacks.** A walk in the turn of a combat that leaves the reach of a hostile creature provokes an attack
of it. `CombatPolicy.provokes(departure, reactor)` is the rule: it holds when the step starts within the reach of the
reactor (the first melee attack it has) and ends outside it, and not when the walker disengaged or was moved by the gm
outside its turn (a placement walks nothing), nor when the reactor has spent its reaction, holds it (`hold`), cannot act,
or does not see the mover. `createWalkReactions` asks it at every step of the path, with the footprints of both
creatures (so a large one is counted by its nearest cells) and the walker standing on the cell it leaves, for every
creature of the combat that is hostile and on its feet, in the order of the initiative. A creature that reacts makes its
attack as the `act` of an attack does (`planAttack`: same dice, same lines, same twins), and the next step meets what
the attack left. Nobody is waited for. A walker that drops stops on the cell where it was hit and only the feet walked
until there are spent (a walker that falls on the cell of a friend it was crossing stays on the last cell before it where it may stand, or where it began); its death saves wait for its next turn (`fell_round` on `combatants`: `turnFlow` leaves the
save of a creature that fell this round to the next one, so the turn left half done still rolls at its end as before).
The move, the damage, the reactions spent and the lines are written by one call, `board_move_attacked`, which takes
`combat_lock` (the same order as `board_move_noticing`: turn lock, combat, board) and calls `board_apply_move` and
`combat_apply`, so a request that finds the board changed, or its key used, writes nothing and attacks nobody twice.
The dice hang from `opportunity:<key>`: the key is the one of the AI step (`<stepKey>:<steps>:<index>`) when it asks,
else it comes from the combat, the round, the version of the board and the token. A creature of the party does not react to a walker the group is not shown (`isShownToPlayers`, judged by the walker as the walk begins), so the attack would not give it away. The attacker hidden from the group
attacks all the same, with the twin lines of any attack (`who: null`, no label for the group). The answer of `board/move`
says nothing of the attacks: the record does. A roll that cannot be made (`rate_limited`) answers `unavailable` and writes nothing.

**`hold`**: `{ campaignId, tokenId, hold }`, to keep the reaction of a creature of the order for something else (`hold: true`) or to stop
keeping it, at any time, in its turn or out of it: the person who owns the creature, or the gm for any. A creature that holds its
reaction makes no opportunity attack. A player who names a creature that is not theirs, or not in the order, is told
`token_not_found` and nothing else; `no_combat` when there is none. The view tells whoever may read a creature's resources
whether it holds (`resources.holdReaction`), and `resources.threats` (`{ tokenId, reachFeet }`) the creatures the viewer sees that would attack
that creature if it walked out of their reach: it is how the board warns of an opportunity attack in words, and
never names one the viewer does not see.

**`act`**: `{ campaignId, requestKey, tokenId, act }`, for what a creature does in its turn. `tokenId` must be a creature
of the slot whose turn it is: a player names one of theirs, the gm any; a player who is not in turn, or names a creature
that is not theirs or does not exist, is told `not_your_turn` and nothing else (the gm gets `token_not_found` for one that
does not exist). A creature that is down or cannot act is `cannot_act`. The act is worked out against the combat as it is
and written once, with what it spends of the turn, by `combat_apply`.
`act` is `{ kind: 'attack', targetId, source, economy? }`: `source` is `{ weaponId }` (a weapon of the sheet of a
character), `{ entry }` (an attack of the stat block, by its name) or, for the gm only, `{ custom: { bonus, damage,
damageTypeId, range } }` (`unknown_attack` for one the creature has, `forbidden` for a custom one by a player);
`economy` is `action` (default; the first attack spends the action and a creature goes on with the attacks it has per
action), `bonus` or `reaction`, one each (`nothing_left`). The target must be a creature the player is shown, else
`target_not_found`, which a player gets alike for one that is hidden and one that is not there; oneself, a creature that
is down or dead is `invalid_target`. Reach and range are measured in feet between the nearest cells of both creatures,
a diagonal costing 5 (`out_of_range`), and a wall, a closed door or a secret door in the line cuts it
(`no_line_of_sight`). A melee attack reaches its reach; a ranged one its normal range, and up to its long range at a
disadvantage, and with a hostile creature within 5 feet at a disadvantage too. One roll to hit (`1d20`, `2d20kh1` or
`2d20kl1` plus the bonus), judged by `attackOutcome` against the armour class; a hit rolls each damage type apart (a
critical hit doubles the dice, not what is added; a fixed number is not rolled), applies the defences of the target per
type and takes the sum once: from the temporary hit points first for a character, whose sheet is written and whose token
keeps a copy; a character at 0 is dying and unconscious, a creature is down, and damage left over that reaches the
maximum kills outright. A target with no armour class is rolled at and not judged; an illusory copy is rolled at
against the armour class of what it copies and takes no damage; a miss is told as a miss, a hit is not told to a player. The key of the request
makes it idempotent (`replayed: true`, nothing rolled or written again); what an act spends also moves the version of
the board, so two requests for the same action cannot both be written (the second is worked out again and is
`nothing_left`); if the board moves while it is worked out it is
worked out again with the same dice, and a second time is `conflict`; `turn_moved` (409) if the turn moves under it.
It answers `{ round, position, attack? }` with `attack` = `{ total, natural, outcome (hit, miss, crit or null), against?,
damage?, fell? }`: the armour class only to the gm and for a creature of the party, the damage after defences.

`act` is also `{ kind: 'save', targetIds, source, economy? }`, for the gm only (`forbidden`): `source` is `{ entry }` (a save
of the stat block of the creature of the slot, by name) or `{ custom: { abilityId, dc, damage?, damageTypeId?,
halfOnSuccess?, conditionId? } }`; 1 to 20 distinct targets (`target_not_found`; `invalid_target` for one that is down,
dead or a copy). It takes the whole action. The damage is rolled once, each target rolls `1d20` plus its save bonus of the
ability (less the penalty of its exhaustion); a creature that cannot save (`saveMode`: paralysed, stunned...) fails without a
roll and no `combat_roll` line. A failure takes all the damage, a success half or nothing (`halfOnSuccess`), the defences
of the target per type; a failure also gives `conditionId`. The lines are a `combat_roll` (`what: save`, `against` the
difficulty, `outcome` success or failure) for each roll and `combat_effect` lines for the damage, the fall and the
conditions. It answers `saves`: `{ tokenId, total, natural, outcome, damage?, fell? }` for each target, `total` and
`natural` null for a failure without a roll. A save that would write nothing is `invalid_request`.

`act` is also `{ kind: 'action', action, economy? }` with `action` `dash`, `disengage`, `dodge` (the action, or the bonus
action with `economy: 'bonus'`; a `combat_effect` line `action`) or `stand`: a prone creature on its feet again for half
its speed of the movement of the turn (`not_prone`, `nothing_left`), written as `condition_off` `prone`. There is no
`bonus` act with a free note: the record has nowhere to put it yet.

**`end-turn`**: `{ campaignId, requestKey, round, position }`, the turn the caller saw. Anyone of the table may ask, and
if the turn has moved (a repeated request, someone else got there first) nothing is passed and the answer is the turn the
combat is on. Otherwise only the gm or the owner of a token of the slot may pass it (`not_your_turn`). The turn goes to
the next slot that can act or must roll a death save; the round advances after the last slot; the combat ends by itself
(`{ ended: true }`, line `end` with reason `no_foes`) when no foe is left standing. `no_combat` (404) if there is none.

**`end`**: `{ campaignId, requestKey }`, the gm only. Ends the combat with a line `end` (reason `gm`); `{ ended: false }`
if there was none.

**`view`**: `{ campaignId, viewer? }`. `viewer` is `party` (default: what the group sees), or for a gm also `gm` (the
truth) or the id of a player or seat holder (`player_not_found`); a player asking for another viewer is `forbidden`.
It answers `{ combat: null }` with no combat, else `{ combat: { id, version, round, entries } }`, an entry for each slot
with `position`, `initiative`, `current`, `label`, `side`, `tokenIds`, `count`, `mine`, `controller` (who plays the slot: `gm`, `player` or `companion`) and, only for the gm's own view and
for the owner of the slot, `resources` (`movementFeet`, `movementLeftFeet`, `action`, `bonus`, `reaction`,
`holdReaction`, `threats`, `attacksLeft`) of the first creature, and `creatures` (`{ tokenId, resources }`) with those of each one the viewer sees. A slot the viewer does not see is bare (`null` and empty); a disguised token shows its cover. It writes
nothing.

**The record.** Each step writes `combat` lines (start, round, turn, end), `combat_roll` lines (initiative, death
saves and attacks, with the damage of the first type) and `combat_effect` lines (damage of the other types, a creature that
goes down, dying or dead, a character that goes up, is stable or dies, conditions). What the group may not read is written
twice, a `gm` line with the truth and an `all` line with what the group sees, which share a `twin`; a line the group
would read the same is one `all` line, and one about creatures the group sees none of is only a `gm` line.

**Rolls and limits.** A roll is limited to 60 a minute and 2 000 a day for each person, and all of a combat's are the
owner's: the start takes one per group (40 at most) and each death save one. When the limit is hit the answer is
`rate_limited` (429) before anything is written, and asking again with the same `requestKey` resumes with the rolls it
had.

Errors: `invalid_request` 400, `unauthorized` 401, `forbidden` and `not_your_turn` 403, `campaign_not_found`,
`board_not_found`, `token_not_found`, `target_not_found`, `player_not_found` and `no_combat` 404, `combat_running`,
`not_active_board`, `cannot_act`, `nothing_left`, `not_prone`, `turn_moved` and `conflict` (a key used for another roll, or the board
moving twice) 409, `token_down`, `no_foes`, `too_many_groups`, `unknown_attack`, `invalid_target`, `out_of_range` and
`no_line_of_sight` 422, `rate_limited` 429,
`unavailable` 500. The body is at most 4 KiB.

## The `rest` function

`POST /functions/v1/rest/view`, `rest/preview`, `rest/apply`, `rest/spend` and `rest/sleep`, with the person's JWT: the day of a table, its long and short rests and the hit dice.
The rules are `RestPolicy` (`srdRest` for `srd-5.2`); a campaign of a profile the function has no policy for answers
`unavailable`. What it reads and writes is `public.campaign_days` and `public.character_wear`, which the browser cannot
touch (see "The day of the game" in `database.md`), and everything is written by `rest_apply`, `rest_short` and `rest_spend`.

**`view`**: `{ campaignId, characterId? }`, for anyone at the table (a stranger gets `campaign_not_found`). Answers `{ day }`, the first
until a rest moves it. It is how the web reads the day. With `characterId` it adds `short`, for the person who plays that
character (the owner of a token of it that the players are shown) or the gm, and for nobody else: `{ characterId, hitPoints:
{current, max}, dice: [{sides, total, left, roll}], open }`, where `roll` is what spending a die of that size rolls (`null` when
none can be spent now) and `open` whether the character is in the short rest that is open. A character that is not at the table
or cannot be read has no `short`. It is answered with a combat on too.

**`preview`**: `{ campaignId, characterIds? }`, for the gm only (`forbidden` for a player). Answers `{ day, members }`: one for
each character that has a token, not a copy, on some board of the table (one however many boards it is on), with `kind`
(`rests`, `wakes` for one that is stable, `refused` for one that is dying, `out` for one that is dead, `unreadable` for a
sheet the table cannot read), whether it is `chosen` (those that take part, unless `characterIds` names others), its
`hitPoints`, `temporaryHitPoints` and `exhaustion` before and after, the `dice` the policy rolls for it, if any, and `short`
(`{starts, dice}`: whether it can start a short rest and the hit dice it has, by size, with how many are left). It is the
same plan `apply` makes with nothing rolled and nothing written, so a house policy shows its dice and not their result. A
combat on is `combat_running`.

**`apply`**: `{ campaignId, requestKey, day, characterIds?, kind?, interrupted? }`, for the gm only, who is the actor of the line.
`kind` is `long` (the default) or `short`. A short rest, and a long one that is `interrupted`, keep the day, write the line and
open the window of those who may spend hit dice (`rest_short`): the characters that can start a short rest (`shortRestStarts`: up),
among those chosen; one that is dying is left out and does not stop it. A short rest that is `interrupted` gives nothing and
leaves the window closed. Both answer `{ day }`, the day that stays. `day` is the day the
person saw: if the table is on another one, nobody rests twice (`day_moved`). It is refused, writing nothing, with
`combat_running`, `invalid_target` (somebody named is not at the table, is dead or cannot be read), `nobody_to_rest` and
`someone_is_dying` (a creature that is dying has to be stabilised first, or left out). Nothing else is taken from the
request: hit points, dice and amounts are the policy's. For each of those who rest the policy says which dice to roll
(`longRestRoll`; none in the SRD), rolled as the **owner** of the campaign under a key derived from `requestKey` and the
character, and what the character is after the rest (`afterLongRest`); the server writes that and nothing it was not
told. A stable creature wakes up with 1 hit point, its death saves cleared and no other benefit. The exhaustion is
written on every token of the character. Everything goes through `rest_apply` in one transaction with the boards and the
sheets as they were read; if one moved meanwhile (`stale`) the rest is worked out again once from the start with the same
keys, so the same dice, and a second `stale` is `conflict`. The key of the line is the first id derived from `requestKey`:
asking again with it answers `{ day, replayed: true }` and writes nothing. It answers `{ day }`, the day that begins.

**`sleep`**: `{ campaignId, on }`, for the gm only. Makes the table ask a Constitution save for each night closed without a long rest, or stop
asking it (`rest_sleep`; turning it on starts every count at 0). It is independent from counting food and water. `unavailable` for a
campaign whose profile has no rules for it. With it on, `preview` says `sleep: { on: false } | { on: true, diners: [{ characterId, save, fate }] }`
(`save` is what the first night would ask, `null` for a long rest; `fate` says whether the night could kill, of hunger, thirst or the save), and a
night without a long rest, alone or in a journey, asks each person who takes part for the save, rolled as the owner of the campaign under the key of the
person, the night and `sleep`: DC 10 for the first night in a row and 5 more for each further one, with the exhaustion taken off the roll. Failing
adds a level of exhaustion; level 6 kills. After the day of food and water, when the table counts it. A night that could kill is refused
(`would_die`) and a journey stops before it unless `confirmDeaths` is true. Interrupted long rests and short rests neither count nor reset.

**`spend`**: `{ campaignId, characterId, requestKey, sides }`, for the person who plays the character (`forbidden` for another
player) and the gm. It spends one hit die in the short rest that is open: `no_short_rest` when none is, `invalid_target` for a
character that is not in it or cannot be read, `cannot_spend` for a die of that size the character has none left of, or a
character with no hit points. The policy says what is rolled (`hitDieRoll`: the die and the Constitution modifier) and what it
heals (`afterHitDie`; in the SRD at least 1 and never above the maximum); the die is rolled as the owner of the campaign under a
key derived from `requestKey`, so asking again with it answers `{ replayed: true }` and spends nothing more. Several people
may spend at the same time: `rest_spend` adds to the sheet under a lock. Answers `{ healed }`, what was gained.

Errors: `invalid_request` 400, `unauthorized` 401, `forbidden` 403, `campaign_not_found` 404, `combat_running`, `day_moved`,
`conflict`, `someone_is_dying`, `no_short_rest` and `cannot_spend` 409, `invalid_target` and `nobody_to_rest` 422,
`rate_limited` 429, `unavailable` 500. The body is at most 8 KiB.

## Deploying

The deploy workflow runs `supabase db push` and `supabase functions deploy --use-api` when
`supabase/**` changes. Nothing else is needed: the copies in `_shared` are committed. The function is
configured in `supabase/config.jsonc` (`functions.<name>.verify_jwt`).

## Telemetry

The `gm` function reports each call to a model (task, model, tokens, cost, time) to PostHog (EU), and every function
reports the route and the fixed code of each fault of the server, through the `Telemetry` port of `src/server/telemetry`. It never sends a text, a person or a
campaign. It is off without `POSTHOG_KEY`, which the deploy takes from the variable of the repository with that name.
The ledger of the spend is still the `ai_calls` table.

The web tells the errors that nothing caught, with `VITE_POSTHOG_KEY`: the kind, the file and the line, the page
without its ids and the version. The message stays out, and so does whoever asks their browser not to be tracked.
