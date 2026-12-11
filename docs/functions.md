# Edge Functions

Server-side code runs as Supabase Edge Functions (Deno). The first one is `roll`.

## Layout

- `supabase/functions/<name>/index.ts` only starts the function: it reads the environment, builds
  the real clients and calls `Deno.serve`. There is no logic in it.
- The logic lives in `src/server/<area>` as plain TypeScript with its ports injected (store,
  membership, random source), and is tested with Vitest and fakes like the rest of the code.
- `src/infrastructure/supabase/serverRollStore.ts` is the adapter that talks to the database with the
  service role. It is imported only by `supabase/functions/roll/index.ts`; a test in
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

`POST /functions/v1/roll` with the person's JWT and `{ campaignId, spec, purpose, requestKey }`;
anything else in the body (a `seed`, a result) is ignored. The body is at most 4 KiB (`413
payload_too_large`, checked on `Content-Length` and again while reading).

`actorTokenId` is refused for now (`invalid_request` if it is not null) and the column stays null.
When tokens exist (C11) the function must accept it only if it is a real token (foreign key), of the
same campaign, and controlled by the person who rolls.

1. The gateway checks the JWT (`verify_jwt` is on); the function asks Auth for the user of that token
   with an anon client and the caller's `Authorization` header (`src/server/auth.ts`). A 4xx from Auth
   is `401`; if Auth cannot answer it is `500 unavailable`.
2. It checks the body, then that the person is a member of the campaign, then the notation (C1).
3. If the `requestKey` was already used in that campaign it returns that roll and rolls nothing.
4. Otherwise it rolls with `crypto.getRandomValues`, draws the 32 bit `animSeed` separately (so the
   seed says nothing about the result) and inserts the row with the service role.
5. It answers with the row (`public.rolls`), which the client reads strictly (`rollMessageFromRow`).
   Every error is `{ "error": "<code>" }` with a short code and a status; nothing else leaves it.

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

## Deploying

The deploy workflow runs `supabase db push` and `supabase functions deploy --use-api` when
`supabase/**` changes. Nothing else is needed: the copies in `_shared` are committed. The function is
configured in `supabase/config.jsonc` (`functions.roll.verify_jwt`).
