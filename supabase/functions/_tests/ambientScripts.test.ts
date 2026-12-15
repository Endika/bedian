import { loadAmbientScripts } from '../_shared/src/content/ambient/index.ts';

// The board function checks the slug of a character against this library, so it must load under Deno.
Deno.test('the ambient library loads under Deno too', async () => {
  const scripts = await loadAmbientScripts();
  if (!scripts.some((script) => script.id === 'guardia-de-ronda')) {
    throw new Error('the ambient library loaded without its guards');
  }
});
