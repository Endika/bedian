import { act, cleanup, render, screen } from '@testing-library/preact';
import { afterEach, expect, test } from 'vitest';
import type { Services } from '../../../../src/application/services';
import { useMapGeneration } from '../../../../src/ui/campaign/dossier/useMapGeneration';
import { ServicesProvider } from '../../../../src/ui/services/ServicesProvider';

afterEach(cleanup);

test('asks the writer once while a map is still being drawn', async () => {
  const requests: unknown[] = [];
  const writer = {
    draftMap: (request: unknown) => {
      requests.push(request);
      return new Promise(() => {});
    },
  };

  function Probe() {
    const maps = useMapGeneration('campaign', 'user');
    return (
      <button
        type="button"
        onClick={() => {
          void maps.ask('place', 'El pozo');
          void maps.ask('other', 'La torre');
        }}
      >
        {maps.working ?? 'idle'}
      </button>
    );
  }

  render(
    <ServicesProvider services={{ writer } as unknown as Services}>
      <Probe />
    </ServicesProvider>,
  );
  await act(async () => {
    screen.getByRole('button').click();
  });
  expect(requests).toStrictEqual([{ campaignId: 'campaign', request: 'El pozo' }]);
  expect(screen.getByRole('button').textContent).toBe('place');
});
