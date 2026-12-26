import { NO_BARS } from '../../src/domain/board/tokenBars';
import type { StoredTokenRow } from '../../src/infrastructure/supabase/tokenRow';

/** The row of a plain creature of the party, with nothing that ails it. */
export const storedToken = (over: Partial<StoredTokenRow> = {}): StoredTokenRow => ({
  id: 't1',
  side: 'party',
  owner_id: null,
  character_id: null,
  x: 1,
  y: 2,
  size: 1,
  category: 'medium',
  label: 'Aldara',
  ambient_script: null,
  monster_id: null,
  portrait: null,
  speed_feet: 30,
  darkvision_feet: 0,
  light: null,
  visible_to_party: true,
  hidden: false,
  hp_current: null,
  hp_max: null,
  bars: NO_BARS,
  border_color: null,
  notice_dc: null,
  conditions: [],
  exhaustion: 0,
  death_successes: 0,
  death_failures: 0,
  stable: false,
  ...over,
});
