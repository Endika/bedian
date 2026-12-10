# Database

Postgres with versioned migrations in `supabase/migrations` and pgTAP tests in `supabase/tests`.
The web app talks to it only through the ports in `src/application` (`AuthGateway`,
`AccountGateway`); the Supabase adapters live in `src/infrastructure/supabase`.

## What depends on Supabase

- `auth.users`: the identity table. `public.profiles.id` references it with `on delete cascade`,
  and the trigger `on_auth_user_created` creates the profile when a row is inserted.
- `auth.uid()`: returns the id of the caller from the request JWT. Every row level security
  policy and `public.delete_own_account()` use it.
- Roles `anon` and `authenticated`: the grants and the policies are written against them. Anonymous
  visitors have no access to `profiles` and cannot run `delete_own_account()`.
- Supabase Auth (GoTrue) for sign-up, sign-in, email confirmation and Google OAuth, and PostgREST
  for the table and function calls made from the browser.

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
