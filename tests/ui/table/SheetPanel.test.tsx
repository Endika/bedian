import { cleanup, render, screen } from '@testing-library/preact';
import { afterEach, describe, expect, test, vi } from 'vitest';
import type { Services } from '../../../src/application/services';
import { ServicesProvider } from '../../../src/ui/services/ServicesProvider';
import { SheetPanel } from '../../../src/ui/table/SheetPanel';
import { createFakeRest } from '../../fakes/fakeRest';
import { createFakeTableEvents } from '../../fakes/fakeTableEvents';

vi.mock('../../../src/ui/pages/characters/sheet/LoadedCharacter', () => ({
  LoadedCharacter: () => <p>La hoja</p>,
}));

afterEach(cleanup);

describe('the sheet of a character at the quick game', () => {
  test('asks for no hit dice, for it has no days to rest in', () => {
    const rest = createFakeRest();
    render(
      <ServicesProvider
        services={{ rest, tableEvents: createFakeTableEvents() } as unknown as Services}
      >
        <SheetPanel
          target={{ kind: 'character', characterId: 'c1', label: 'Ana', own: true }}
          back={null}
          campaignId="t1"
          rests={false}
        />
      </ServicesProvider>,
    );
    expect(screen.getByText('La hoja')).toBeTruthy();
    expect(rest.hitDiceAsked).toStrictEqual([]);
  });
});
