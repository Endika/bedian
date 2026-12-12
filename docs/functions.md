# Edge Functions

Server-side code runs as Supabase Edge Functions (Deno). They are `roll` and `board`.

## Layout

- `supabase/functions/<name>/index.ts` only starts the function: it reads the environment, builds
  the real clients and calls `Deno.serve`. There is no logic in it.
- The logic lives in `src/server/<area>` as plain TypeScript with its ports injected (store,
  membership, random source), and is tested with Vitest and fakes like the rest of the code.
- `src/infrastructure/supabase/serverRollStore.ts` and `serverBoardStore.ts` are the adapters that talk to the database with the
  service role. Each is imported only by its `supabase/functions/<name>/index.ts`; a test in
  `tests/architecture.test.ts` checks that nothing in `src` imports it, that `ui`, `application` and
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

## The `board` function

`POST /functions/v1/board/move` and `POST /functions/v1/board/door`, with the person's JWT. The body is at
most 8 KiB. The server is the authority: it loads the whole map (`board_secrets`, real secret doors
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
   movement left, and the sides of every token. Each of its reasons (`out_of_bounds`, `not_adjacent`,
   `blocked_by_wall`, `corner_cut`, `impassable_terrain`, `blocked_by_creature`, `occupied`, `too_far`)
   is answered as `422 move_refused` with `reason` and `step`, never a text.
5. The answer is `{ version, cost, tokens }`, the tokens cut down to what the person may see
   (`tokensFor`, the one place to change when sight and fog decide `visible_to_party`).

`door { boardId, edge: { axis, index }, action: 'open' | 'close' }`: a player needs a token of their own
beside the edge (`403 too_far_from_door`, checked before looking at what is there, so asking from afar
tells nothing). A secret door answers `422 not_a_door`, as a wall does; a locked door `422 door_locked`,
for everyone. A door already as asked is not written. A change saves the whole map and the projection for
players (`projectMapForPlayers`) in one call, `board_apply_door`, and answers `{ version, edge, state }`.

Errors carry a short code and nothing else: no message, table or provider name. Failures are logged
nowhere with data in them. Rate limits are the platform's; a board has at most 300 tokens and a campaign
20 boards. Tokens that are hidden still block a cell, so a player who probes cells could learn that
something is there: the fog and sight work of C13 is where that closes.

## Deploying

The deploy workflow runs `supabase db push` and `supabase functions deploy --use-api` when
`supabase/**` changes. Nothing else is needed: the copies in `_shared` are committed. The function is
configured in `supabase/config.jsonc` (`functions.<name>.verify_jwt`).
