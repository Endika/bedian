import { describe, expect, test } from 'vitest';
import { createServerBestiary } from '../../../src/infrastructure/supabase/serverBestiary';
import { full } from '../../application/ai/contextFixtures';

const bestiary = createServerBestiary({ load: async (id) => (id === 'srd-5.2' ? full : null) });

describe('the bestiary of the server', () => {
  test('tells the average hit points of a creature', async () => {
    const first = full.monsters[0];
    expect(await bestiary.averageHitPoints('srd-5.2', first?.id as string)).toBe(
      first?.hitPoints.average,
    );
  });

  test('tells nothing of a creature it does not have, or of a profile it does not know', async () => {
    expect(await bestiary.averageHitPoints('srd-5.2', 'no-such-creature')).toBeNull();
    expect(await bestiary.averageHitPoints('house', full.monsters[0]?.id as string)).toBeNull();
  });
});
