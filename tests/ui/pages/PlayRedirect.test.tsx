import { cleanup, screen, waitFor } from '@testing-library/preact';
import { afterEach, expect, test } from 'vitest';
import { createFakeAuth } from '../../fakes/fakeAuth';
import { createFakeCampaignStore } from '../../fakes/fakeCampaigns';
import { renderApp } from '../renderApp';

afterEach(cleanup);

test('the old page for playing leads to the table of the same campaign, in place of itself', async () => {
  const auth = createFakeAuth({ 'ana@example.com': 'secret123' });
  await auth.signIn('ana@example.com', 'secret123');
  const store = createFakeCampaignStore();
  const id = store.seedCampaign('user-ana@example.com', 'La mina');
  const before = history.length;
  renderApp(`/bedian/campanas/${id}/jugar`, { auth, campaigns: store.as('user-ana@example.com') });
  await waitFor(() => expect(location.pathname).toBe(`/bedian/campanas/${id}/mesa`));
  expect(await screen.findByRole('heading', { level: 1, name: 'La mina' })).toBeTruthy();
  expect(history.length).toBe(before);
});
