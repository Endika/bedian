import { createSrdProfileSource } from '../_shared/src/infrastructure/character/srdProfileSource.ts';

// Deno refuses a JSON import without its `type: 'json'` attribute only when it runs it, so
// `deno check` cannot catch a missing one and Vitest, through Vite, never needs them.
Deno.test('the gm function loads the SRD rule profile', async () => {
  const profile = await createSrdProfileSource().load();
  if (profile.classes.length === 0 || profile.species.length === 0) {
    throw new Error('the SRD profile loaded without classes or species');
  }
});
